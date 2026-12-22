/* Cover Aspect Ratio Detection & 9:16 Vertical Douyin Cover v3.1 Guardrail (pure ESM). */

export const COVER_V31_SPEC = Object.freeze({
  width: 1080,
  height: 1920,
  aspectRatio: '9:16',
  ratioTolerance: 0.03,
  landscapeThreshold: 1.08,
  safeZone: Object.freeze({ xMin: 110, xMax: 970, yMin: 240, yMax: 1680 }),
  maxSingleLineTitleChars: 9
});

export function normalizeAspectRatioString(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^16\s*[:x×]\s*9$/i.test(s) || /^landscape$/i.test(s)) return '16:9';
  if (/^9\s*[:x×]\s*16$/i.test(s) || /^portrait$/i.test(s)) return '9:16';
  if (/^3\s*[:x×]\s*4$/i.test(s)) return '3:4';
  if (/^4\s*[:x×]\s*3$/i.test(s)) return '4:3';
  if (/^1\s*[:x×]\s*1$/i.test(s) || /^square$/i.test(s)) return '1:1';
  return s;
}

export function detectAspectRatioFromDimensions(width, height) {
  const w = Number(width) || 0;
  const h = Number(height) || 0;
  if (w <= 0 || h <= 0) return '';
  const ratio = w / h;
  if (ratio > COVER_V31_SPEC.landscapeThreshold) return '16:9';
  if (h / w > COVER_V31_SPEC.landscapeThreshold) return '9:16';
  return '1:1';
}

/**
 * Resolve the canonical VIDEO aspect ratio (16:9 vs 9:16) for badges/player modal.
 * Covers are ALWAYS 9:16 vertical Douyin covers, so video aspect ratio is determined
 * by video dimensions / declared video aspectRatio / title hint (never overridden by 9:16 cover).
 */
export function resolveCanonicalAspectRatio(project = {}, measuredVideo = null) {
  const vidW = Number(measuredVideo?.width || project?.qa?.width || project?.width || project?.mergedClips?.[0]?.width || 0);
  const vidH = Number(measuredVideo?.height || project?.qa?.height || project?.height || project?.mergedClips?.[0]?.height || 0);
  const fromVideo = detectAspectRatioFromDimensions(vidW, vidH);
  if (fromVideo) return fromVideo;

  const declared = normalizeAspectRatioString(project?.aspectRatio);
  if (declared) return declared;

  const hint = `${project?.id || ''} ${project?.title || ''}`;
  if (/(?:16[:x×]9|横屏)/i.test(hint)) return '16:9';
  return '9:16';
}

/**
 * Validate a cover image against the universal 9:16 vertical Douyin cover v3.1 iron rule.
 * Every Studio V2 cover MUST be vertical 9:16 (height > width) regardless of video aspectRatio.
 * When requireExact1080x1920 is true (default for new uploads/ingest), exact 1080×1920 is enforced.
 */
export function validateCoverAgainstV31({
  declaredAspectRatio = '',
  width = 0,
  height = 0,
  mainTitle = '',
  requireExact1080x1920 = false
} = {}) {
  const w = Number(width) || 0;
  const h = Number(height) || 0;
  const videoAspectRatio = normalizeAspectRatioString(declaredAspectRatio) || '9:16';
  const detected = detectAspectRatioFromDimensions(w, h);
  const warnings = [];

  const hasDims = w > 0 && h > 0;
  const isPortraitCover = Boolean(hasDims && h > w);
  const isLandscapeCover = Boolean(hasDims && w >= h);
  const isExactV31Portrait = Boolean(w === COVER_V31_SPEC.width && h === COVER_V31_SPEC.height);

  if (!hasDims) {
    warnings.push('无法获取封面尺寸，封面必须为 1080×1920 (9:16) 竖屏抖音封面');
  } else if (isLandscapeCover) {
    warnings.push(`封面(${w}x${h})非 9:16 竖屏，全站所有封面必须为 1080×1920 竖屏正常抖音封面（禁止横图留白或硬裁切）`);
  } else {
    const ratioDiff = Math.abs((w / h) - (9 / 16));
    if (ratioDiff > COVER_V31_SPEC.ratioTolerance) {
      warnings.push(`竖版封面比例偏离 9:16 (${w}x${h})`);
    }
    if (requireExact1080x1920 && !isExactV31Portrait) {
      warnings.push(`新入库封面必须为精确 1080×1920 竖屏（当前 ${w}x${h}）`);
    }
  }

  const cleanTitle = String(mainTitle || '').trim();
  if (cleanTitle && cleanTitle.length > COVER_V31_SPEC.maxSingleLineTitleChars) {
    warnings.push(`单行主标超过 v3.1 建议上限 (${cleanTitle.length}>${COVER_V31_SPEC.maxSingleLineTitleChars}字)`);
  }

  const ok = Boolean(
    isPortraitCover &&
    (!requireExact1080x1920 || isExactV31Portrait) &&
    Math.abs((w / h) - (9 / 16)) <= COVER_V31_SPEC.ratioTolerance
  );

  return {
    ok,
    canonicalCoverAspectRatio: '9:16',
    videoAspectRatio,
    declaredAspectRatio: videoAspectRatio,
    detectedAspectRatio: detected || null,
    width: w || null,
    height: h || null,
    isPortraitCover,
    isLandscapeCover,
    croppedByPortraitBox: isLandscapeCover,
    mismatch: isLandscapeCover,
    isExactV31Portrait,
    warnings
  };
}

export function auditProjectsCovers(projects = [], dimensionById = {}) {
  const items = [];
  const nonPortrait = [];
  for (const proj of projects) {
    const dim = dimensionById[proj.id] || null;
    const width = Number(dim?.width || proj?.coverMeta?.width || 0);
    const height = Number(dim?.height || proj?.coverMeta?.height || 0);
    const verdict = validateCoverAgainstV31({
      declaredAspectRatio: proj.aspectRatio,
      width,
      height
    });
    const row = {
      id: proj.id,
      title: proj.title || '',
      videoAspectRatio: verdict.videoAspectRatio,
      declaredAspectRatio: verdict.declaredAspectRatio,
      detectedCoverAspectRatio: verdict.detectedAspectRatio,
      width: verdict.width,
      height: verdict.height,
      ok: verdict.ok,
      isPortraitCover: verdict.isPortraitCover,
      isLandscapeCover: verdict.isLandscapeCover,
      isExactV31Portrait: verdict.isExactV31Portrait,
      warnings: verdict.warnings
    };
    items.push(row);
    if (!verdict.ok) {
      nonPortrait.push({
        id: proj.id,
        title: proj.title || '',
        videoAspectRatio: verdict.videoAspectRatio,
        width: verdict.width,
        height: verdict.height,
        warnings: verdict.warnings
      });
    }
  }
  const portraitCount = items.filter(x => x.isPortraitCover).length;
  return {
    total: items.length,
    portraitCount,
    nonPortraitCount: nonPortrait.length,
    mismatchCount: nonPortrait.length,
    croppedCount: items.filter(x => x.isLandscapeCover).length,
    exact1080x1920Count: items.filter(x => x.isExactV31Portrait).length,
    allVertical9x16: items.length > 0 && nonPortrait.length === 0,
    nonPortrait,
    patches: nonPortrait,
    items
  };
}
