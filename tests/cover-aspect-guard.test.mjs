import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COVER_V31_SPEC,
  detectAspectRatioFromDimensions,
  resolveCanonicalAspectRatio,
  validateCoverAgainstV31,
  auditProjectsCovers
} from '../src/domain/cover-aspect-guard.mjs';

test('detectAspectRatioFromDimensions classifies 1920x1080 as 16:9 and 1080x1920 as 9:16', () => {
  assert.equal(detectAspectRatioFromDimensions(1920, 1080), '16:9');
  assert.equal(detectAspectRatioFromDimensions(1080, 1920), '9:16');
  assert.equal(detectAspectRatioFromDimensions(800, 1422), '9:16');
  assert.equal(detectAspectRatioFromDimensions(1000, 1000), '1:1');
  assert.equal(detectAspectRatioFromDimensions(0, 0), '');
});

test('resolveCanonicalAspectRatio prioritizes real pixel dimensions over mislabeled aspectRatio string', () => {
  const mislabeled = {
    id: 'anime_s01e01_halloween_16x9',
    title: '万圣节翻车魔法 16:9',
    aspectRatio: '9:16',
    qa: { width: 1920, height: 1080 }
  };
  assert.equal(resolveCanonicalAspectRatio(mislabeled), '16:9');

  const measuredOverride = {
    id: 'tonight_family03_family03_grandma_jam_16x9',
    aspectRatio: '9:16'
  };
  assert.equal(resolveCanonicalAspectRatio(measuredOverride, { width: 1920, height: 1080 }), '16:9');

  const exactPortrait = {
    id: 'anime_ep01_mikan_en_usd',
    aspectRatio: '9:16',
    qa: { width: 1080, height: 1920 }
  };
  assert.equal(resolveCanonicalAspectRatio(exactPortrait), '9:16');
});

test('validateCoverAgainstV31 catches horizontal covers placed in 9:16 slots and checks v3.1 rules', () => {
  const bad = validateCoverAgainstV31({
    declaredAspectRatio: '9:16',
    width: 1920,
    height: 1080,
    mainTitle: '外婆的秘密草莓果酱'
  });
  assert.equal(bad.ok, false);
  assert.equal(bad.mismatch, true);
  assert.equal(bad.croppedByPortraitBox, true);
  assert.equal(bad.canonicalAspectRatio, '16:9');
  assert.ok(bad.warnings.some(w => w.includes('68%')));

  const good = validateCoverAgainstV31({
    declaredAspectRatio: '9:16',
    width: 1080,
    height: 1920,
    mainTitle: '小猫骑士送信'
  });
  assert.equal(good.ok, true);
  assert.equal(good.mismatch, false);
  assert.equal(good.croppedByPortraitBox, false);
  assert.equal(good.isExactV31Portrait, true);
  assert.equal(COVER_V31_SPEC.safeZone.xMin, 110);
  assert.equal(COVER_V31_SPEC.safeZone.xMax, 970);
  assert.equal(COVER_V31_SPEC.maxSingleLineTitleChars, 9);
});

test('auditProjectsCovers produces exact idempotent patch list', () => {
  const projects = [
    { id: 'p1', title: '横图误标', aspectRatio: '9:16' },
    { id: 'p2', title: '竖图正常', aspectRatio: '9:16' },
    { id: 'p3', title: '横图正常', aspectRatio: '16:9' }
  ];
  const dims = {
    p1: { width: 1920, height: 1080 },
    p2: { width: 1080, height: 1920 },
    p3: { width: 1920, height: 1080 }
  };
  const report = auditProjectsCovers(projects, dims);
  assert.equal(report.total, 3);
  assert.equal(report.mismatchCount, 1);
  assert.equal(report.croppedCount, 1);
  assert.deepEqual(report.patches, [
    { id: 'p1', title: '横图误标', fromAspectRatio: '9:16', toAspectRatio: '16:9', width: 1920, height: 1080 }
  ]);
});
