import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { replaceUnique } from '../domain/usage-dashboard-four-groups-patch.mjs';

const read = file => readFile(new URL(file, import.meta.url), 'utf8');
const [publicApi, workspace, interactions, routes, styles, family, mark, whiteboxStyles, whitebox, shell] = await Promise.all([
  read('./lingqiao-public.mjs'), read('./lingqiao-workspace.mjs'), read('./lingqiao-interactions.mjs'), read('./lingqiao-routes.mjs'), read('./lingqiao.css'), read('./lingqiao-family.css'),
  read('./lingqiao-mark.svg'), read('./whitebox.css'), read('./browser.js'), read('./lingqiao-shell.js'),
]);
const assets = {
  '/_lingqiao/v5/main.css': { body: family + '\n' + whiteboxStyles + '\n' + styles, type: 'text/css; charset=utf-8' },
  '/_lingqiao/v5/mark.svg': { body: mark, type: 'image/svg+xml' },
  '/_lingqiao/v5/whitebox.js': { body: whitebox, type: 'text/javascript; charset=utf-8' },
  '/_lingqiao/v5/shell.js': { body: shell, type: 'text/javascript; charset=utf-8' },
};
const iconPaths = {
  chart: '<path d="M4 20V4M4 20h16M9 16v-3m4 3V9m4 7V6"/>',
  film: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 3v18m8-18v18M4 8h4m-4 8h4m8-8h4m-4 8h4"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5zm-9 9 9 5 9-5M3 16l9 5 9-5"/>',
  sparkles: '<path d="M10 3l2.2 6.8L19 12l-6.8 2.2L10 21l-2.2-6.8L1 12l6.8-2.2L10 3zm9 1v6m-3-3h6m-3 8v6m-3-3h6"/>',
  evolution: '<path d="M3 19h18M5 15l5-5 4 3 6-8M15 5h5v5"/>',
  phone: '<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M10 18h4"/>',
};
for (const [name, shape] of Object.entries(iconPaths)) assets['/_lingqiao/v5/' + name + '.svg'] = {
  type: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#4b5260" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">' + shape + '</svg>',
};
const entrypoints = {};
for (const name of ['main.css', 'whitebox.js', 'shell.js']) {
  const original = '/_lingqiao/v5/' + name;
  const asset = assets[original];
  const digest = createHash('sha256').update(asset.body).digest('hex').slice(0, 16);
  const versioned = original.replace(/\.(css|js)$/, '.' + digest + '.$1');
  assets[versioned] = { ...asset, immutable: true };
  entrypoints[name] = versioned;
}

export function patchLingqiaoPublic(source) {
  const legacy = replaceUnique(source, 'export default {async fetch(request,env,ctx){',
    'const lingqiaoLegacyWorker = {async fetch(request,env,ctx){', '灵桥公共入口');
  return legacy + '\nconst LINGQIAO_WEB_ASSETS = ' + JSON.stringify(assets) + ';\nconst LINGQIAO_WEB_ENTRYPOINTS = ' +
    JSON.stringify(entrypoints) + ';\n' + publicApi + '\n' + workspace + '\n' + interactions + '\n' + routes;
}
