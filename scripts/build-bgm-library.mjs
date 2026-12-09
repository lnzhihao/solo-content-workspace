#!/usr/bin/env node
/**
 * Build a 2,000-track royalty-free / Creative Commons light music & Douyin-style BGM catalog
 * from Internet Archive real MP3 streams, save locally and upload to Google Drive DB folder.
 */
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);
const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..');
const LOCAL_OUT = '/Users/linzhihao/Desktop/视频/bgm_library/bgm_catalog_2000.json';
const DB_OUT = resolve(REPO_ROOT, 'data/gdrive-db/db_bgm_library.json');
const CONFIG_PATH = resolve(REPO_ROOT, 'config/gdrive-db.json');
const DB_FOLDER_ID = '13T--z0svjzV5z4mvkKrSfZEM6oCibwFv';
const TARGET_COUNT = 2000;

const SEARCH_THEMES = [
  { query: 'subject:"lofi" OR subject:"lo-fi"', defaultStyle: 'Lo-Fi 轻松律动', defaultMood: '松弛律动', bpmRange: [78, 96] },
  { query: 'subject:"piano" AND (subject:"instrumental" OR subject:"solo" OR subject:"ambient")', defaultStyle: '治愈轻音乐钢琴', defaultMood: '治愈舒缓', bpmRange: [68, 92] },
  { query: 'subject:"ambient" OR subject:"chillout" OR subject:"chill"', defaultStyle: '温暖电影氛围', defaultMood: '沉浸氛围', bpmRange: [72, 98] },
  { query: 'subject:"instrumental" AND (subject:"beats" OR subject:"hip hop" OR subject:"groove")', defaultStyle: '抖音爆款节奏', defaultMood: '明快卡点', bpmRange: [98, 126] },
  { query: 'subject:"electronic" AND (subject:"synthwave" OR subject:"minimal" OR subject:"downtempo")', defaultStyle: '暗黑质感卡点', defaultMood: '科技冷感', bpmRange: [102, 128] },
  { query: 'subject:"acoustic" OR subject:"background music" OR subject:"corporate" OR subject:"upbeat"', defaultStyle: '科技极简干货', defaultMood: '清爽干货', bpmRange: [94, 118] },
  { query: 'subject:"cinematic" OR subject:"soundtrack" OR subject:"jazz" OR subject:"relaxing"', defaultStyle: '温暖电影氛围', defaultMood: '叙事质感', bpmRange: [80, 112] }
];

const EXCLUDE_TEXT_RE = /\b(podcast|audiobook|lecture|sermon|interview|talk show|spoken word|speech|reading|chapter \d+|ep\.?\s*\d+|episode|news|radio show|commentary|monologue|dialogue|acapella|a capella|karaoke|stem|vocal only)\b/i;

function parseDurationSec(raw) {
  if (raw == null) return 0;
  const s = String(raw).trim();
  if (!s) return 0;
  if (/^\d+(?:\.\d+)?$/.test(s)) return Math.round(Number(s));
  const parts = s.split(':').map(Number);
  if (parts.some(n => Number.isNaN(n))) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

function formatDuration(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function classifyStyle(haystack, theme) {
  const low = haystack.toLowerCase();
  if (/piano|solo piano|acoustic piano|classical|waltz|harp|violin|strings/.test(low)) return { style: '治愈轻音乐钢琴', mood: '治愈舒缓', bpm: 78 };
  if (/lofi|lo-fi|study|coffee|chillhop|bedroom/.test(low)) return { style: 'Lo-Fi 轻松律动', mood: '松弛律动', bpm: 86 };
  if (/dark|synth|cyber|tech|techno|trap|bass|industrial|future|minimal|glitch/.test(low)) return { style: '暗黑质感卡点', mood: '暗黑高密', bpm: 118 };
  if (/beat|groove|funk|pop|upbeat|dance|hip hop|rhythm|happy|energy/.test(low)) return { style: '抖音爆款节奏', mood: '节奏卡点', bpm: 114 };
  if (/corporate|presentation|clean|acoustic|guitar|ukulele|bright|modern/.test(low)) return { style: '科技极简干货', mood: '清爽干货', bpm: 104 };
  if (/ambient|cinematic|film|soundtrack|dream|atmospheric|drone|warm|space/.test(low)) return { style: '温暖电影氛围', mood: '温暖叙事', bpm: 84 };
  const [minB, maxB] = theme.bpmRange;
  return { style: theme.defaultStyle, mood: theme.defaultMood, bpm: Math.round((minB + maxB) / 2) };
}

function normalizeLicense(url = '') {
  const u = String(url).toLowerCase();
  if (u.includes('zero') || u.includes('publicdomain')) return 'CC0 1.0';
  if (u.includes('by-sa')) return 'CC BY-SA';
  if (u.includes('by-nc-sa')) return 'CC BY-NC-SA';
  if (u.includes('by-nc')) return 'CC BY-NC';
  if (u.includes('/by/')) return 'CC BY 4.0';
  return 'CC Free';
}

async function fetchJson(url, retries = 3) {
  let err;
  for (let i = 1; i <= retries; i++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'solo-content-workspace-bgm-builder/1.0' },
        signal: AbortSignal.timeout(15000)
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (e) {
      err = e;
      await new Promise(r => setTimeout(r, i * 600));
    }
  }
  throw err;
}

async function runGdrive(args, retries = 5) {
  let lastErr;
  for (let i = 1; i <= retries; i++) {
    try {
      return await execFileAsync('gdrive', args, { maxBuffer: 20 * 1024 * 1024, timeout: 180000 });
    } catch (err) {
      lastErr = err;
      if (i < retries) await new Promise(r => setTimeout(r, i * 2000));
    }
  }
  throw lastErr;
}

async function mapLimit(items, concurrency, fn) {
  const results = new Array(items.length);
  let idx = 0;
  async function worker() {
    while (idx < items.length) {
      const i = idx++;
      results[i] = await fn(items[i], i).catch(() => null);
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker));
  return results;
}

async function main() {
  const seenUrls = new Set();
  const seenTitleArtist = new Set();
  const tracks = [];
  const seenAlbums = new Set();

  for (let round = 0; round < 4 && tracks.length < TARGET_COUNT; round++) {
    for (const theme of SEARCH_THEMES) {
      if (tracks.length >= TARGET_COUNT) break;
      const page = round + 1;
      const q = `mediatype:audio AND format:"VBR MP3" AND (${theme.query}) AND licenseurl:*creativecommons*`;
      const searchUrl = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(q)}&fl[]=identifier&fl[]=title&fl[]=creator&fl[]=subject&fl[]=licenseurl&sort[]=downloads+desc&rows=45&page=${page}&output=json`;
      let searchData;
      try {
        searchData = await fetchJson(searchUrl);
      } catch (err) {
        console.warn(`[search warn] ${theme.defaultStyle} page ${page}: ${err.message}`);
        continue;
      }
      const docs = (searchData?.response?.docs || []).filter(d => {
        if (!d?.identifier || seenAlbums.has(d.identifier)) return false;
        const txt = `${d.title || ''} ${Array.isArray(d.subject) ? d.subject.join(' ') : (d.subject || '')}`;
        if (EXCLUDE_TEXT_RE.test(txt)) return false;
        seenAlbums.add(d.identifier);
        return true;
      });

      const metas = await mapLimit(docs, 8, async doc => {
        const meta = await fetchJson(`https://archive.org/metadata/${encodeURIComponent(doc.identifier)}/files`);
        return { doc, files: meta?.result || [] };
      });

      for (const entry of metas) {
        if (!entry || tracks.length >= TARGET_COUNT) break;
        const { doc, files } = entry;
        const subjArr = Array.isArray(doc.subject) ? doc.subject : (doc.subject ? [doc.subject] : []);
        const albumTags = subjArr.map(s => String(s).trim()).filter(Boolean).slice(0, 6);
        const license = normalizeLicense(doc.licenseurl || '');
        const albumArtist = Array.isArray(doc.creator) ? doc.creator[0] : (doc.creator || 'CC Creator');

        const mp3Files = files.filter(f => {
          const name = String(f?.name || '');
          if (!name.toLowerCase().endsWith('.mp3')) return false;
          if (/(_64kb\.mp3|sample\.mp3)$/i.test(name)) return false;
          const dur = parseDurationSec(f.length);
          if (dur < 30 || dur > 600) return false;
          const titleCheck = `${f.title || ''} ${name}`;
          if (EXCLUDE_TEXT_RE.test(titleCheck)) return false;
          return true;
        });

        for (const f of mp3Files) {
          if (tracks.length >= TARGET_COUNT) break;
          const encodedName = String(f.name).split('/').map(seg => encodeURIComponent(seg)).join('/');
          const audioUrl = `https://archive.org/download/${encodeURIComponent(doc.identifier)}/${encodedName}`;
          if (seenUrls.has(audioUrl)) continue;

          const rawTitle = String(f.title || f.name.replace(/\.mp3$/i, '').replace(/[_-]+/g, ' ')).trim();
          const title = rawTitle.replace(/^\d+[\s._-]+/, '').trim() || rawTitle;
          const artist = String(f.artist || f.creator || albumArtist || 'CC Creator').trim();
          const dedupKey = `${title.toLowerCase()}::${artist.toLowerCase()}`;
          if (seenTitleArtist.has(dedupKey)) continue;

          const durSec = parseDurationSec(f.length);
          const hay = `${title} ${doc.title || ''} ${albumTags.join(' ')}`;
          const cls = classifyStyle(hay, theme);

          seenUrls.add(audioUrl);
          seenTitleArtist.add(dedupKey);
          tracks.push({
            id: `bgm-${String(tracks.length + 1).padStart(4, '0')}`,
            title: title.slice(0, 120),
            artist: artist.slice(0, 80),
            style: cls.style,
            mood: cls.mood,
            durationSec: durSec,
            durationText: formatDuration(durSec),
            bpm: cls.bpm,
            license,
            audioUrl,
            sourceUrl: `https://archive.org/details/${encodeURIComponent(doc.identifier)}`,
            tags: albumTags.length ? albumTags : [cls.style, '轻音乐', '免费可商用']
          });
        }
      }
      console.log(`Progress: ${tracks.length}/${TARGET_COUNT} (theme=${theme.defaultStyle}, round=${round + 1})`);
    }
  }

  if (tracks.length < TARGET_COUNT) {
    throw new Error(`Only collected ${tracks.length} tracks (< ${TARGET_COUNT})`);
  }

  const finalTracks = tracks.slice(0, TARGET_COUNT);
  const styleCounts = {};
  for (const t of finalTracks) {
    styleCounts[t.style] = (styleCounts[t.style] || 0) + 1;
  }

  const payload = {
    version: 1,
    updatedAt: new Date().toISOString(),
    total: finalTracks.length,
    source: 'Internet Archive Creative Commons Royalty-Free Audio',
    styleCounts,
    items: finalTracks
  };

  await fs.mkdir(dirname(LOCAL_OUT), { recursive: true });
  await fs.mkdir(dirname(DB_OUT), { recursive: true });
  const jsonText = JSON.stringify(payload, null, 2);
  await fs.writeFile(LOCAL_OUT, jsonText);
  await fs.writeFile(DB_OUT, JSON.stringify({ items: finalTracks, total: finalTracks.length, styleCounts, updatedAt: payload.updatedAt }));
  console.log(`Saved ${finalTracks.length} tracks to:\n  - ${LOCAL_OUT}\n  - ${DB_OUT}`);
  console.log('Style breakdown:', styleCounts);

  // Upload/update db_bgm_library.json on Google Drive
  let cfg = {};
  if (existsSync(CONFIG_PATH)) {
    cfg = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8'));
  }
  let bgmFileId = cfg?.files?.bgm || '';
  if (!bgmFileId) {
    const { stdout } = await runGdrive(['readonly', 'ls', DB_FOLDER_ID, '--json']);
    const existing = JSON.parse(stdout || '[]').find(x => x.name === 'db_bgm_library.json');
    if (existing?.id) bgmFileId = existing.id;
  }
  if (bgmFileId) {
    await runGdrive(['mutate', 'update', bgmFileId, DB_OUT]);
    console.log(`Updated Google Drive db_bgm_library.json -> ${bgmFileId}`);
  } else {
    const { stdout } = await runGdrive(['mutate', 'upload', DB_OUT, '--parent', DB_FOLDER_ID]);
    const m = stdout.match(/ID:\s*([A-Za-z0-9_-]+)/);
    if (!m) throw new Error(`Upload failed: ${stdout}`);
    bgmFileId = m[1];
    console.log(`Uploaded Google Drive db_bgm_library.json -> ${bgmFileId}`);
  }
  await runGdrive(['mutate', 'share', bgmFileId, '--type', 'anyone', '--role', 'reader', '--notify=false']);

  cfg.files = { ...(cfg.files || {}), bgm: bgmFileId };
  cfg.counts = { ...(cfg.counts || {}), bgm: finalTracks.length };
  cfg.updatedAt = new Date().toISOString();
  await fs.writeFile(CONFIG_PATH, JSON.stringify(cfg, null, 2));
  console.log(`Updated ${CONFIG_PATH} with files.bgm=${bgmFileId}, counts.bgm=${finalTracks.length}`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
