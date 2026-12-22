/* Cover Aspect Ratio Detection & 9:16 Cover v3.1 Guardrail (pure ESM). */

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

export function resolveCanonicalAspectRatio(project = {}, measuredCover = null) {
  const covW = Number(measuredCover?.width || project?.coverMeta?.width || project?.coverWidth || 0);
  const covH = Number(measuredCover?.height || project?.coverMeta?.height || project?.coverHeight || 0);
  const fromCover = detectAspectRatioFromDimensions(covW, covH);
  if (fromCover) return fromCover;

  const qaW = Number(project?.qa?.width || project?.width || project?.mergedClips?.[0]?.width || 0);
  const qaH = Number(project?.qa?.height || project?.height || project?.mergedClips?.[0]?.height || 0);
  const fromVideo = detectAspectRatioFromDimensions(qaW, qaH);
  if (fromVideo) return fromVideo;

  const declared = normalizeAspectRatioString(project?.aspectRatio);
  if (declared) return declared;

  const hint = `${project?.id || ''} ${project?.title || ''}`;
  if (/(?:16[:x×]9|横屏)/i.test(hint)) return '16:9';
  return '9:16';
}

export function validateCoverAgainstV31({
  declaredAspectRatio = '',
  width = 0,
  height = 0,
  mainTitle = ''
} = {}) {
  const w = Number(width) || 0;
  const h = Number(height) || 0;
  const declared = normalizeAspectRatioString(declaredAspectRatio) || '9:16';
  const detected = detectAspectRatioFromDimensions(w, h);
  const canonical = detected || declared;
  const warnings = [];

  const isLandscape = detected === '16:9';
  const isPortrait = detected === '9:16';
  const croppedByPortraitBox = Boolean(isLandscape && declared === '9:16');
  const mismatch = Boolean(detected && declared && detected !== declared);

  if (croppedByPortraitBox) {
    warnings.push(`横图(${w}x${h})误标为9:16，将被竖框裁切左右约68%`);
  } else if (mismatch) {
    warnings.push(`封面实测方向(${detected}, ${w}x${h})与声明(${declared})不符`);
  }

  const isExactV31Portrait = Boolean(w === COVER_V31_SPEC.width && h === COVER_V31_SPEC.height);
  if (isPortrait && !isExactV31Portrait) {
    const ratioDiff = Math.abs((w / h) - (9 / 16));
    if (ratioDiff > COVER_V31_SPEC.ratioTolerance) {
      warnings.push(`竖版封面比例偏离9:16 (${w}x${h})`);
    }
  }

  const cleanTitle = String(mainTitle || '').trim();
  if (cleanTitle && cleanTitle.length > COVER_V31_SPEC.maxSingleLineTitleChars) {
    warnings.push(`单行主标超过v3.1建议上限(${cleanTitle.length}>${COVER_V31_SPEC.maxSingleLineTitleChars}字)`);
  }

  return {
    ok: !mismatch && !croppedByPortraitBox,
    canonicalAspectRatio: canonical,
    declaredAspectRatio: declared,
    detectedAspectRatio: detected || null,
    width: w || null,
    height: h || null,
    mismatch,
    croppedByPortraitBox,
    isExactV31Portrait,
    warnings
  };
}

export function auditProjectsCovers(projects = [], dimensionById = {}) {
  const items = [];
  const patches = [];
  for (const proj of projects) {
    const dim = dimensionById[proj.id] || null;
    const width = Number(dim?.width || proj?.coverMeta?.width || proj?.qa?.width || 0);
    const height = Number(dim?.height || proj?.coverMeta?.height || proj?.qa?.height || 0);
    const verdict = validateCoverAgainstV31({
      declaredAspectRatio: proj.aspectRatio,
      width,
      height
    });
    const row = {
      id: proj.id,
      title: proj.title || '',
      declaredAspectRatio: verdict.declaredAspectRatio,
      canonicalAspectRatio: verdict.canonicalAspectRatio,
      width: verdict.width,
      height: verdict.height,
      mismatch: verdict.mismatch,
      croppedByPortraitBox: verdict.croppedByPortraitBox,
      isExactV31Portrait: verdict.isExactV31Portrait,
      warnings: verdict.warnings
    };
    items.push(row);
    if (verdict.mismatch) {
      patches.push({
        id: proj.id,
        title: proj.title || '',
        fromAspectRatio: verdict.declaredAspectRatio,
        toAspectRatio: verdict.canonicalAspectRatio,
        width: verdict.width,
        height: verdict.height
      });
    }
  }
  return {
    total: items.length,
    mismatchCount: patches.length,
    croppedCount: items.filter(x => x.croppedByPortraitBox).length,
    items,
    patches
  };
}
