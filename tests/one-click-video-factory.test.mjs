import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

test('one-click-video-factory scripts and dark obsidian scene engine satisfy redlines', () => {
  const makePath = path.resolve('scripts/one-click-video-factory/make_video.mjs');
  const scenePath = path.resolve('scripts/one-click-video-factory/scene_engine.html');
  assert.equal(fs.existsSync(makePath), true);
  assert.equal(fs.existsSync(scenePath), true);

  const makeSrc = fs.readFileSync(makePath, 'utf8');
  const sceneSrc = fs.readFileSync(scenePath, 'utf8');

  // Voice & BGM redlines
  assert.ok(makeSrc.includes('male-qn-jingying-jingpin'));
  assert.ok(makeSrc.includes('pickedVoiceId'));
  assert.ok(makeSrc.includes('isFemaleVoice'));
  assert.ok(makeSrc.includes('1.14'));
  assert.ok(makeSrc.includes('tech_clean_bgm'));
  assert.ok(makeSrc.includes('bgm_bencky1'));
  assert.ok(makeSrc.includes('-14.8'));
  assert.ok(makeSrc.includes('Hi Creator'));
  assert.ok(makeSrc.includes("status', '待审片'") || makeSrc.includes("'待审片'"));
  assert.ok(makeSrc.includes('--require-hicreator'));
  assert.ok(makeSrc.includes('snapBeatTime'));
  assert.ok(makeSrc.includes('jianying_multi_track_v2'));

  // Dark obsidian 9:16 engine redlines (no digital human, safe zones, deterministic renderAt)
  assert.ok(sceneSrc.includes('#06080F'));
  assert.ok(sceneSrc.includes('#E5C67E'));
  assert.ok(sceneSrc.includes('1080px'));
  assert.ok(sceneSrc.includes('1920px'));
  assert.ok(sceneSrc.includes('window.renderAt'));
  assert.ok(sceneSrc.includes('hicreator_hub'));
  assert.ok(sceneSrc.includes('right: 206px'));

  // Context-matched BGM, beat-synced canvas motion, and optional embedHiCreator=false support
  assert.ok(makeSrc.includes('resolveEmbedHiCreator'));
  assert.ok(makeSrc.includes('inferContextMusicProfile'));
  assert.ok(makeSrc.includes('BGM_CACHE_DIR'));
  assert.ok(sceneSrc.includes('getBeatEnvelope'));
  assert.ok(sceneSrc.includes('quote_spotlight'));
  assert.ok(sceneSrc.includes('sweep-fx'));
});
