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

test('resolveCanonicalAspectRatio preserves video aspect ratio independent of 9:16 cover', () => {
  const landscapeVideo = {
    id: 'anime_s01e01_halloween_16x9',
    title: '万圣节翻车魔法 16:9',
    aspectRatio: '16:9',
    coverMeta: { width: 1080, height: 1920 },
    qa: { width: 1920, height: 1080 }
  };
  assert.equal(resolveCanonicalAspectRatio(landscapeVideo), '16:9');

  const measuredVideo = {
    id: 'tonight_family03_family03_grandma_jam_16x9',
    aspectRatio: '9:16'
  };
  assert.equal(resolveCanonicalAspectRatio(measuredVideo, { width: 1920, height: 1080 }), '16:9');

  const exactPortrait = {
    id: 'anime_ep01_mikan_en_usd',
    aspectRatio: '9:16',
    qa: { width: 1080, height: 1920 }
  };
  assert.equal(resolveCanonicalAspectRatio(exactPortrait), '9:16');
});

test('validateCoverAgainstV31 enforces 9:16 vertical covers even for 16:9 videos', () => {
  const badOnLandscapeVideo = validateCoverAgainstV31({
    declaredAspectRatio: '16:9',
    width: 1920,
    height: 1080,
    mainTitle: '外婆的秘密草莓果酱'
  });
  assert.equal(badOnLandscapeVideo.ok, false);
  assert.equal(badOnLandscapeVideo.isPortraitCover, false);
  assert.equal(badOnLandscapeVideo.isLandscapeCover, true);
  assert.equal(badOnLandscapeVideo.canonicalCoverAspectRatio, '9:16');
  assert.ok(badOnLandscapeVideo.warnings.some(w => w.includes('1080×1920')));

  const goodOnLandscapeVideo = validateCoverAgainstV31({
    declaredAspectRatio: '16:9',
    width: 1080,
    height: 1920,
    mainTitle: '外婆的秘密草莓果酱',
    requireExact1080x1920: true
  });
  assert.equal(goodOnLandscapeVideo.ok, true);
  assert.equal(goodOnLandscapeVideo.isPortraitCover, true);
  assert.equal(goodOnLandscapeVideo.isExactV31Portrait, true);
  assert.equal(goodOnLandscapeVideo.videoAspectRatio, '16:9');

  const nonExactPortrait = validateCoverAgainstV31({
    declaredAspectRatio: '9:16',
    width: 800,
    height: 1422,
    requireExact1080x1920: true
  });
  assert.equal(nonExactPortrait.ok, false);
  assert.equal(nonExactPortrait.isPortraitCover, true);
  assert.equal(nonExactPortrait.isExactV31Portrait, false);

  const gdriveThumbPortrait = validateCoverAgainstV31({
    declaredAspectRatio: '16:9',
    width: 800,
    height: 1422,
    requireExact1080x1920: false
  });
  assert.equal(gdriveThumbPortrait.ok, true);
  assert.equal(COVER_V31_SPEC.safeZone.xMin, 110);
  assert.equal(COVER_V31_SPEC.safeZone.xMax, 970);
  assert.equal(COVER_V31_SPEC.maxSingleLineTitleChars, 9);
});

test('auditProjectsCovers flags any non-portrait cover regardless of video aspectRatio', () => {
  const projects = [
    { id: 'p1', title: '横图在竖片', aspectRatio: '9:16' },
    { id: 'p2', title: '竖图在竖片', aspectRatio: '9:16' },
    { id: 'p3', title: '横图在横片', aspectRatio: '16:9' },
    { id: 'p4', title: '竖图在横片', aspectRatio: '16:9' }
  ];
  const dims = {
    p1: { width: 1920, height: 1080 },
    p2: { width: 1080, height: 1920 },
    p3: { width: 1920, height: 1080 },
    p4: { width: 800, height: 1422 }
  };
  const report = auditProjectsCovers(projects, dims);
  assert.equal(report.total, 4);
  assert.equal(report.portraitCount, 2);
  assert.equal(report.nonPortraitCount, 2);
  assert.equal(report.allVertical9x16, false);
  assert.deepEqual(report.nonPortrait.map(x => x.id), ['p1', 'p3']);
});
