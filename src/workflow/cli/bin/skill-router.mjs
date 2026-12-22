#!/usr/bin/env node
import { createHash, randomUUID } from 'node:crypto';
import { access, readFile, realpath, rename, rm, stat, writeFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { isDeepStrictEqual } from 'node:util';
import { evaluateSkillRoute, validateRouteSchema, assertRouteGate } from '../engine.mjs';

const data = name => new URL('../data/' + name, import.meta.url);
const readJson = async path => JSON.parse(await readFile(path, 'utf8'));
const failure = (code, message) => Object.assign(new Error(message), { code });
const rulesBytes = await readFile(data('skill_routing_rules.json'));
const rules = JSON.parse(rulesBytes);
const registry = new Map((await readJson(data('real_skills_registry.json'))).map(skill => [skill.skillId, skill]));
const molds = new Map(await Promise.all(Object.keys(rules.moldCatalog).map(async id => {
  const { moldCode } = rules.moldCatalog[id];
  const mold = await readJson(data('molds/' + moldCode + '_rules.json'));
  if (mold.moldCode !== moldCode || mold.skillId !== id) throw failure('ERR_INVALID_MOLD', moldCode);
  return [id, mold];
})));

async function skillPath(id) {
  const entry = registry.get(id);
  if (entry?.verifiedExists === true && Object.hasOwn(rules.skillCatalog, id)) {
    for (const path of new Set([entry.absPath, ...Object.keys(entry.sha256ByPath ?? {})])) {
      try {
        if (!(await stat(path)).isFile()) continue;
        await access(path, constants.R_OK);
        return path;
      } catch {}
    }
  }
  throw failure('ERR_PRIMARY_SKILL_NOT_FOUND_ON_DISK', id);
}

async function resolveRoutePaths(route) {
  if (route.routeTargetType === 'mold_route') {
    if (molds.get(route.primarySkill)?.moldCode !== route.moldCode || !molds.has(route.primarySkill)) {
      throw failure('ERR_PRIMARY_SKILL_NOT_FOUND_ON_DISK', route.primarySkill);
    }
  } else {
    await skillPath(route.primarySkill);
  }
  const pathsFor = async ids => Object.fromEntries(await Promise.all(ids.map(async id => [id, await skillPath(id)])));
  return {
    ...route,
    backingSkillPaths: await pathsFor(route.backingSkills),
    companionSkillPaths: await pathsFor(route.companionSkills),
  };
}

async function withSourceAudio(diagnosis, audioPath) {
  if (!audioPath) return diagnosis;
  let profile;
  try { profile = await readJson(audioPath); }
  catch (error) {
    throw failure(error.code === 'ENOENT' ? 'ERR_MISSING_AUDIO_PROFILE' : 'ERR_INVALID_AUDIO_PROFILE', audioPath);
  }
  if (diagnosis.audioProfile != null && !isDeepStrictEqual(diagnosis.audioProfile, profile)) {
    throw failure('ERR_AUDIO_PROFILE_CONFLICT', '诊断和独立音轨文件内容不同');
  }
  return { ...diagnosis, audioProfile: profile };
}

async function writeRoute(path, text, inputPaths) {
  const outputPath = resolve(path);
  const existingPath = await realpath(path).catch(() => resolve(path));
  for (const input of inputPaths.filter(Boolean)) {
    if (existingPath === await realpath(input) || outputPath === resolve(input)) {
      throw failure('ERR_OUTPUT_IS_INPUT', '输出路径必须与输入文件分开');
    }
  }
  const temporary = resolve(dirname(path), '.skill-route-' + randomUUID());
  try {
    await writeFile(temporary, text, { flag: 'wx', mode: 0o600 });
    await rename(temporary, outputPath);
  } finally {
    await rm(temporary, { force: true });
  }
}

const usage = [
  'node bin/skill-router.mjs --in diagnosis.json --audio audio_profile.json --out skill_route.json',
  'node bin/skill-router.mjs --check skill_route.json [--audio audio_profile.json] [--evidence stage.json --stage 3|4|5|6|7]',
  'node bin/skill-router.mjs --version',
].join('\n');

try {
  const { values } = parseArgs({ options: {
    in: { type: 'string' }, out: { type: 'string' }, audio: { type: 'string' },
    check: { type: 'string' }, evidence: { type: 'string' }, stage: { type: 'string' },
    version: { type: 'boolean' }, help: { type: 'boolean' },
  } });
  if (values.help) console.log(usage);
  else if (values.version) {
    console.log(`skill-router 1.0.0 · rulesVersion=${rules.schemaVersion} · rulesSha256Short=${createHash('sha256').update(rulesBytes).digest('hex').slice(0, 8)}`);
  } else if (values.check && !values.in && !values.out) {
    let file;
    try { file = await readJson(values.check); }
    catch { throw failure('ERR_MISSING_OR_INVALID_ROUTE_FILE', values.check); }
    validateRouteSchema(file, rules);
    await resolveRoutePaths(file);
    const diagnosis = await withSourceAudio(file.diagnosis, values.audio);
    const canonical = await resolveRoutePaths(evaluateSkillRoute(diagnosis, rules));
    if (!isDeepStrictEqual(file, canonical)) throw failure('ERR_TAMPERED_ROUTE', '路由与规则重算结果不一致');
    if (values.stage || values.evidence) {
      if (!['3', '4', '5', '6', '7'].includes(values.stage) || !values.evidence) {
        throw failure('ERR_MISSING_STAGE_EVIDENCE', '制作阶段须同时提供 --stage 和 --evidence');
      }
      const evidence = await readJson(values.evidence);
      if (file.diagnosis.projectId && file.diagnosis.projectId !== evidence?.projectId) {
        throw failure('ERR_INVALID_STAGE_EVIDENCE', '制作证据片号与路由不一致');
      }
      assertRouteGate(canonical, evidence, { measured: Number(values.stage) >= 6 });
    }
    console.log(values.stage ? `第 ${values.stage} 步门禁通过` : '路由校验通过');
  } else if (values.in && !values.check && !values.stage && !values.evidence) {
    const input = await withSourceAudio(await readJson(values.in), values.audio);
    const route = await resolveRoutePaths(evaluateSkillRoute(input, rules));
    validateRouteSchema(route, rules);
    const output = JSON.stringify(route, null, 2) + '\n';
    if (values.out) await writeRoute(values.out, output, [values.in, values.audio]);
    else process.stdout.write(output);
  } else throw failure('ERR_USAGE', usage);
} catch (error) {
  console.error((error.code ?? 'ERR_INVALID_JSON') + '：' + error.message);
  process.exitCode = 1;
}
