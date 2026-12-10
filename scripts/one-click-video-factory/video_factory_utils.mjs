/**
 * Pure utility functions for One-Click Video Factory:
 * - TTS oral normalization vs clean on-screen caption separation
 * - Semantic caption chunking (never splits English words or leaves 1-3 char orphan tails)
 * - Clean 9:16 cover copy builder (strips trailing punctuation & prevents broken lines)
 * - Dirty/text-heavy background URL filter
 * - Honest QA score computation
 */

export const DIRTY_BG_URL_RE = /(?:rednotecdn\.com|xhscdn\.com|xhscdn\.net|\/ip\/frames\/|feishu[a-z0-9_-]*\.webp|gdrive-thumb|drive\.google\.com\/thumbnail|douyinpic\.com|byteimg\.com|p\d+-sign)/i;

const TOKEN_RE = /[A-Za-z0-9]+(?:[._+-][A-Za-z0-9]+)*|[\u4e00-\u9fff]|[^\s]/g;
const BREAK_BEFORE_ZH_RE = /^(?:并且|而且|但是|不过|然后|直接|自动|实现|可以|以及|用来|或者|而是|就是|才能|才准|让你|让|把|用|和|与|并|从|到|在|为|对|向|再|就|也|都|会)/;
const PROTECTED_ZH_TERMS = /(?:达人|建联|板块|回传|样片|爆款|直链|成片|质检|盲审|响度|帧率|混音|配音|剪辑|分钟|海外|工作台|自动化|全链路|短视频|可视化|工作流|提示词|工具)/;
const zhSegmenter = typeof Intl !== 'undefined' && Intl.Segmenter
  ? new Intl.Segmenter('zh-CN', { granularity: 'word' })
  : null;

export function cleanDisplayCaption(raw) {
  let s = String(raw || '')
    .replace(/<#[\d.]+#>/g, ' ')
    .replace(/\bA\s+I\b/gi, 'AI')
    .replace(/\bR\s+O\s+I\b/gi, 'ROI')
    .replace(/\bM\s+C\s+P\b/gi, 'MCP')
    .replace(/\bB\s+D\b/gi, 'BD')
    .replace(/\bT\s+K\b/gi, 'TK')
    .replace(/\bhi\s*creator\b/gi, 'Hi Creator')
    .replace(/\s+/g, ' ')
    .trim();
  s = s.replace(/^[，,、：:；;。.！!？?\-—\s]+/, '').replace(/[，,、：:；;。.！!？?\-—\s]+$/, '');
  return s;
}

export function normalizeOralText(raw) {
  return String(raw || '')
    .replace(/hi\s*creator/gi, ' Hi Creator ')
    .replace(/(?<![A-Za-z])AI(?![A-Za-z])/g, ' A I ')
    .replace(/(?<![A-Za-z])ROI(?![A-Za-z])/g, ' R O I ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function tokenizeVisualUnits(text) {
  const s = cleanDisplayCaption(text);
  if (!s) return [];
  let rawTokens;
  if (zhSegmenter) {
    const segs = Array.from(zhSegmenter.segment(s), seg => seg.segment).filter(Boolean);
    // Merge adjacent CJK singletons when they form a known 2-3 char domain compound or number+unit (e.g. "3" + "分钟")
    rawTokens = [];
    for (let i = 0; i < segs.length; i++) {
      const cur = segs[i];
      if (/^\s+$/.test(cur)) continue;
      if (i + 1 < segs.length) {
        const pair = cur + segs[i + 1];
        if (PROTECTED_ZH_TERMS.test(pair) && pair.length <= 4) {
          rawTokens.push(pair);
          i++;
          continue;
        }
        if (/^\d+(?:\.\d+)?$/.test(cur) && /^(?:分钟|秒|步|倍|条|帧|万|%|FPS|LUFS)$/i.test(segs[i + 1])) {
          rawTokens.push(pair);
          i++;
          continue;
        }
      }
      rawTokens.push(cur);
    }
  } else {
    rawTokens = s.match(TOKEN_RE) || [];
  }
  return rawTokens.map(tok => {
    const isAscii = /^[A-Za-z0-9]/.test(tok);
    const cjkCount = (tok.match(/[\u4e00-\u9fff]/g) || []).length;
    const asciiPart = tok.replace(/[\u4e00-\u9fff]/g, '');
    const units = isAscii && cjkCount === 0
      ? Math.max(1.1, Math.min(4.8, tok.length * 0.56))
      : Math.max(1, cjkCount + (asciiPart ? Math.max(0.8, asciiPart.length * 0.56) : 0));
    const isCjk = cjkCount > 0;
    return { tok, isAscii: isAscii && cjkCount === 0, isCjk, units };
  });
}

export function visualUnitLength(text) {
  return tokenizeVisualUnits(text).reduce((sum, item) => sum + item.units, 0);
}

function joinTokens(tokens) {
  let out = '';
  for (let i = 0; i < tokens.length; i++) {
    const cur = tokens[i];
    const prev = i > 0 ? tokens[i - 1] : null;
    if (prev && cur.isAscii && prev.isAscii) {
      out += ' ';
    } else if (prev && ((prev.isAscii && cur.isCjk) || (prev.isCjk && cur.isAscii))) {
      // Keep compact spacing between English words and CJK only when multi-char English word
      if (prev.tok.length >= 2 || cur.tok.length >= 2) out += ' ';
    }
    out += cur.tok;
  }
  return cleanDisplayCaption(out);
}

function splitLongClauseBalanced(clause, maxUnits = 13) {
  const toks = tokenizeVisualUnits(clause);
  if (!toks.length) return [];
  const totalUnits = toks.reduce((s, t) => s + t.units, 0);
  if (totalUnits <= maxUnits) {
    return [joinTokens(toks)];
  }

  // Recursive balanced split so we never produce a 13 + 2 orphan tail
  const targetPieces = Math.max(2, Math.ceil(totalUnits / maxUnits));
  const targetEach = totalUnits / targetPieces;
  const pieces = [];
  let startIdx = 0;

  for (let p = 0; p < targetPieces - 1 && startIdx < toks.length; p++) {
    const remainingUnits = toks.slice(startIdx).reduce((s, t) => s + t.units, 0);
    if (remainingUnits <= maxUnits) break;
    const idealCum = remainingUnits / (targetPieces - p);

    let bestIdx = -1;
    let bestScore = Infinity;
    let cum = 0;
    for (let i = startIdx + 1; i < toks.length - 1; i++) {
      cum += toks[i - 1].units;
      const rightUnits = remainingUnits - cum;
      // Avoid tiny tails or heads (< 3.2 units) unless impossible
      if (cum < 3.2 || rightUnits < 3.2) continue;
      if (cum > maxUnits + 1.2) break;

      let penalty = Math.abs(cum - idealCum);
      // Prefer breaking right before connectors/verbs
      const nextStr = toks.slice(i, i + 3).map(t => t.tok).join('');
      if (BREAK_BEFORE_ZH_RE.test(nextStr)) penalty -= 1.8;
      // Slight preference for breaking between CJK and ASCII boundary
      if (toks[i - 1].isAscii !== toks[i].isAscii) penalty -= 0.4;
      // Never break right between "Hi" and "Creator"
      if (/^hi$/i.test(toks[i - 1].tok) && /^creator$/i.test(toks[i].tok)) penalty += 100;

      if (penalty < bestScore) {
        bestScore = penalty;
        bestIdx = i;
      }
    }

    if (bestIdx <= startIdx) {
      // Fallback: pick midpoint without breaking ASCII tokens (tokens are already whole words)
      let acc = 0;
      bestIdx = startIdx + 1;
      for (let i = startIdx + 1; i < toks.length; i++) {
        acc += toks[i - 1].units;
        bestIdx = i;
        if (acc >= idealCum) break;
      }
    }

    pieces.push(joinTokens(toks.slice(startIdx, bestIdx)));
    startIdx = bestIdx;
  }

  if (startIdx < toks.length) {
    pieces.push(joinTokens(toks.slice(startIdx)));
  }

  // Re-check any accidental tiny orphan tail (<= 3 CJK chars and no ASCII word >= 3 chars)
  const merged = [];
  for (const piece of pieces) {
    if (!piece) continue;
    const isTiny = visualUnitLength(piece) <= 3.2 && !/[A-Za-z0-9]{3,}/.test(piece);
    if (isTiny && merged.length > 0) {
      const prev = merged.pop();
      const combined = `${prev}${/[A-Za-z0-9]$/.test(prev) || /^[A-Za-z0-9]/.test(piece) ? ' ' : ''}${piece}`;
      if (visualUnitLength(combined) <= maxUnits + 3) {
        merged.push(combined);
      } else {
        // Rebalance the last two chunks evenly
        const rebalanced = splitBalancedTwo(combined, maxUnits + 1);
        merged.push(...rebalanced);
      }
    } else {
      merged.push(piece);
    }
  }
  return merged.filter(Boolean);
}

function splitBalancedTwo(text, maxUnits = 14) {
  const toks = tokenizeVisualUnits(text);
  const total = toks.reduce((s, t) => s + t.units, 0);
  if (total <= maxUnits) return [joinTokens(toks)];
  let bestIdx = Math.max(1, Math.floor(toks.length / 2));
  let bestDiff = Infinity;
  let cum = 0;
  for (let i = 1; i < toks.length; i++) {
    cum += toks[i - 1].units;
    if (/^hi$/i.test(toks[i - 1].tok) && /^creator$/i.test(toks[i].tok)) continue;
    const diff = Math.abs(cum - total / 2);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestIdx = i;
    }
  }
  return [joinTokens(toks.slice(0, bestIdx)), joinTokens(toks.slice(bestIdx))].filter(Boolean);
}

export function splitCaptionChunks(text, segStart, segEnd, maxUnits = 13) {
  const cleaned = cleanDisplayCaption(text);
  if (!cleaned) return [];

  const rawParts = cleaned
    .split(/[。！？!?；;，,、\n]+/)
    .map(s => cleanDisplayCaption(s))
    .filter(Boolean);

  let chunks = [];
  for (const part of rawParts) {
    chunks.push(...splitLongClauseBalanced(part, maxUnits));
  }

  // Merge tiny standalone clauses (e.g. "然后呢" / "对吧") with neighbor when reasonable
  const consolidated = [];
  for (let i = 0; i < chunks.length; i++) {
    const cur = chunks[i];
    const isTiny = visualUnitLength(cur) <= 3.2 && !/[A-Za-z0-9]{2,}/.test(cur);
    if (isTiny && consolidated.length > 0 && visualUnitLength(consolidated[consolidated.length - 1]) + visualUnitLength(cur) <= maxUnits + 2) {
      consolidated[consolidated.length - 1] = `${consolidated[consolidated.length - 1]}，${cur}`;
    } else if (isTiny && i + 1 < chunks.length && visualUnitLength(cur) + visualUnitLength(chunks[i + 1]) <= maxUnits + 2) {
      chunks[i + 1] = `${cur}，${chunks[i + 1]}`;
    } else {
      consolidated.push(cur);
    }
  }

  if (!consolidated.length) return [];
  const totalWeight = consolidated.reduce((s, c) => s + Math.max(2, visualUnitLength(c)), 0);
  const dur = Math.max(0.25, segEnd - segStart);
  let cursor = segStart;
  return consolidated.map((txt, idx) => {
    const share = idx === consolidated.length - 1
      ? (segEnd - cursor)
      : dur * (Math.max(2, visualUnitLength(txt)) / totalWeight);
    const st = Number(cursor.toFixed(3));
    const ed = Number(Math.min(segEnd, Math.max(st + 0.18, cursor + share)).toFixed(3));
    cursor = ed;
    return { start: st, end: ed, text: txt };
  });
}

export function buildCleanHeadline(rawTitle, maxUnits = 11) {
  const cleaned = String(rawTitle || '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/^@[^·]+·\s*/, '')
    .replace(/#[^\s#]+/g, '')
    .trim();
  const clauses = cleaned
    .split(/[，,｜|:：—\-]+/)
    .map(c => cleanDisplayCaption(c))
    .filter(Boolean);
  if (clauses.length && visualUnitLength(clauses[0]) <= maxUnits + 1.5) {
    return clauses[0];
  }
  const toks = tokenizeVisualUnits(clauses[0] || cleaned);
  const picked = [];
  let acc = 0;
  for (const tk of toks) {
    if (picked.length && acc + tk.units > maxUnits) break;
    picked.push(tk);
    acc += tk.units;
  }
  // Strip dangling Chinese prepositions/particles at end
  while (picked.length > 3 && /^[的了着过在把被让给和与及]$/.test(picked[picked.length - 1].tok)) {
    picked.pop();
  }
  return joinTokens(picked) || cleanDisplayCaption(cleaned).slice(0, 12);
}

export function buildCleanCoverCopy(rawTitle, { embedHiCreator = true, eyebrow = '', visualCard = null } = {}) {
  const cleaned = String(rawTitle || '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/^@[^·]+·\s*/, '')
    .replace(/#[^\s#]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Prefer breaking at primary clause boundary (comma, colon, pipe, dash) if present
  const clauses = cleaned
    .split(/[，,｜|:：—\-]+/)
    .map(c => cleanDisplayCaption(c))
    .filter(Boolean);

  let line1 = '';
  let line2 = '';

  const pickConciseClause = (clauseText, limit = 10.5) => {
    const toks = tokenizeVisualUnits(clauseText);
    if (toks.reduce((s, t) => s + t.units, 0) <= limit) return joinTokens(toks);
    const picked = [];
    let acc = 0;
    for (const tk of toks) {
      if (picked.length && acc + tk.units > limit) break;
      picked.push(tk);
      acc += tk.units;
    }
    while (picked.length > 3 && /^[的了着过在把被让给和与及出做用]$/.test(picked[picked.length - 1].tok)) {
      picked.pop();
    }
    return joinTokens(picked);
  };

  if (clauses.length >= 2 && visualUnitLength(clauses[0]) >= 3 && visualUnitLength(clauses[0]) <= 10.8) {
    line1 = clauses[0];
    // Trim common redundant time-filler phrase like "3分钟" when second clause is over 10.5 units so line2 remains a complete punchy phrase
    let c2 = clauses.slice(1).join('，');
    if (visualUnitLength(c2) > 11.2) {
      c2 = c2.replace(/\d+分钟/g, '').replace(/\s+/g, ' ').trim();
    }
    line2 = pickConciseClause(c2, 11.5);
  } else {
    const toks = tokenizeVisualUnits(clauses.join(' ') || cleaned);
    if (!toks.length) {
      line1 = 'AI 爆款拆解';
      line2 = '确定性出片';
    } else {
      const total = toks.reduce((s, t) => s + t.units, 0);
      if (total <= 8.5) {
        line1 = joinTokens(toks);
        line2 = embedHiCreator ? '确定性交付' : '实战全拆解';
      } else {
        const target = Math.min(8.0, Math.max(4.5, total * 0.48));
        let splitAt = 1;
        let acc = 0;
        for (let i = 0; i < toks.length; i++) {
          acc += toks[i].units;
          splitAt = i + 1;
          if (acc >= target) break;
        }
        line1 = joinTokens(toks.slice(0, splitAt));
        line2 = pickConciseClause(joinTokens(toks.slice(splitAt)), 10.2) || (embedHiCreator ? '实战闭环' : '核心拆解');
      }
    }
  }

  line1 = cleanDisplayCaption(line1) || 'AI 实战引擎';
  line2 = cleanDisplayCaption(line2) || '60FPS 自动出片';

  return {
    eyebrow: cleanDisplayCaption(eyebrow) || (embedHiCreator ? 'AI 自动化实战' : '1:1 爆款拆解'),
    line1,
    line2,
    visualCard: visualCard || {
      badge: embedHiCreator ? '60FPS · HI CREATOR' : '60FPS · 1:1 复刻',
      metric: '3 步',
      metricLabel: '剧本拆解 → 混音对齐 → 动效直出',
      nodes: [
        { code: '01', title: '6 板块逐秒拆解', tag: '语义对齐' },
        { code: '02', title: '演播室 -14.8 LUFS', tag: '鼓点卡点' },
        { code: '03', title: embedHiCreator ? 'Hi Creator 达人闭环' : '无字纯净曜石画布', tag: '零黑屏' }
      ]
    }
  };
}

export function isDirtyBackgroundUrl(url) {
  return DIRTY_BG_URL_RE.test(String(url || '').trim());
}

export function computeHonestSampleScore(item, planObj, timingsObj) {
  const p0 = Array.isArray(item?.p0_flags) ? item.p0_flags : [];
  const warns = Array.isArray(item?.warnings) ? item.warnings : [];

  const w = Number(item?.width || 0);
  const h = Number(item?.height || 0);
  const fpsVal = Number(item?.fps || 0);
  const techDim = (w === 1080 && h === 1920 ? 10 : 4) + (fpsVal >= 58 ? 10 : 4);

  const lufs = Number(item?.audio_lufs ?? -99);
  const tp = Number(item?.audio_true_peak_db ?? 0);
  const lufsErr = Math.abs(lufs - (-14.8));
  const silMax = Number(item?.max_silence_sec || 0);
  const audioDim = Math.max(6, Math.round(
    (lufs >= -17 && lufs <= -12.5 ? Math.max(6, 12 - lufsErr * 2.5) : 5) +
    (tp <= -0.3 ? 4 : 1) +
    (silMax <= 0.9 ? 4 : 1)
  ));

  const segs = Array.isArray(timingsObj?.segments) ? timingsObj.segments.length : 0;
  const subCount = Array.isArray(timingsObj?.captions) ? timingsObj.captions.length : 0;
  const hasVisualVariety = Boolean(timingsObj?.visualEngine === 'kinetic_stage_v2');
  const paceDim = Math.min(20, (segs >= 6 ? 8 : segs) + (subCount >= 8 ? 6 : 2) + (hasVisualVariety ? 6 : 2));

  const contentAudit = item?.content_audit || {};
  const brokenCaps = Number(contentAudit.broken_caption_count || 0);
  const orphanCaps = Number(contentAudit.orphan_caption_count || 0);
  const cleanBg = contentAudit.dirty_background_count ? 0 : 1;
  const coverOk = contentAudit.cover_punct_ok !== false && Boolean(timingsObj?.cover?.visualCard);
  const contentDim = Math.max(0,
    (brokenCaps === 0 ? 10 : Math.max(0, 10 - brokenCaps * 4)) +
    (orphanCaps === 0 ? 5 : Math.max(0, 5 - orphanCaps * 2)) +
    (cleanBg ? 5 : 0) +
    (coverOk ? 5 : 2)
  );

  const hc = item?.script_hicreator_audit || {};
  const hcDim = planObj?.embedHiCreator === false
    ? (segs >= 6 ? 15 : 10)
    : ((hc.has_brand ? 8 : 0) + (hc.has_feature_points ? 7 : 0));

  let total = techDim + audioDim + paceDim + contentDim + hcDim;
  if (p0.length > 0) total = Math.min(total, 59);
  else if (warns.length > 0) total = Math.min(total, 84);
  total = Math.max(0, Math.min(100, Math.round(total)));

  return {
    total,
    breakdown: `规格${techDim}/20 · 音混${audioDim}/20 · 动效节奏${paceDim}/20 · 字幕画面洁净${contentDim}/25 · ${planObj?.embedHiCreator === false ? '1:1结构' : 'hiCreator'}${hcDim}/15`
  };
}
