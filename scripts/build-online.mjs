import {runInNewContext} from 'node:vm';
import {readFile,writeFile,rename,mkdir,readdir} from 'node:fs/promises';
const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
const html=(await read('suishouji-preview/ip/index.html')).replaceAll('粤语 IP','一人公司').replaceAll('粤语剧情 IP','内容工作台').replaceAll('数据保存在此浏览器','云端体验版 · 按浏览器隔离').replaceAll('仅本地记录','云端保存，待接入发布').replaceAll('排期仅保存在本机','排期保存在云端体验工作区').replaceAll('内容只保存在当前浏览器','内容保存在此浏览器对应的云端工作区');
const script=(await read('suishouji-preview/ip/app.js')).replaceAll('雏形只保存在本浏览器，不会发送到服务器；到期提示需打开页面查看，尚未接通自动提醒或自动续费。','体验版按浏览器隔离保存在云端；更换浏览器前请导出备份。到期提示需打开页面查看，尚未接通自动提醒或自动续费。').replaceAll('已连接本地数据库','已连接云端体验数据库').replaceAll('已加入本地排期，等待平台授权','已加入排期，等待平台授权');
const files={'/index.html':{body:await read('online/index.html'),type:'text/html; charset=utf-8'},'/ip/index.html':{body:html.replace('<script src="app.js"></script>','<script src="session.js"></script><script src="app.js"></script>'),type:'text/html; charset=utf-8'},'/ip/style.css':{body:await read('suishouji-preview/ip/style.css'),type:'text/css; charset=utf-8'},'/ip/app.js':{body:script,type:'text/javascript; charset=utf-8'},'/ip/note-utils.js':{body:await read('suishouji-preview/ip/note-utils.js'),type:'text/javascript; charset=utf-8'},'/ip/notes.js':{body:await read('suishouji-preview/ip/notes.js'),type:'text/javascript; charset=utf-8'},'/ip/knowledge.js':{body:await read('suishouji-preview/ip/knowledge.js'),type:'text/javascript; charset=utf-8'},'/workspace-shell.js':{body:await read('online/workspace-shell.js'),type:'text/javascript; charset=utf-8'},'/ip/references.js':{body:await read('suishouji-preview/ip/references.js'),type:'text/javascript; charset=utf-8'},'/ip/session.js':{body:await read('online/session.js'),type:'text/javascript; charset=utf-8'}};
// Bundle every local asset referenced by the entry page, in its declared order.
for (const [,name] of html.matchAll(/(?:src|href)="([a-z0-9-]+\.(?:css|js))"/g)) {
  const path = '/ip/' + name;
  if (!files[path]) {
    let body = await read('suishouji-preview/ip/' + name);
    if (name.endsWith('.css')) {
      body = body.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s*\r?\n\s*/g, ' ').replace(/\s*([{};,])\s*/g, '$1').trim();
    }
    files[path] = {body, type:(name.endsWith('.css') ? 'text/css' : 'text/javascript') + '; charset=utf-8'};
  }
}
files['/ip/route-host.js']={body:await read('suishouji-preview/ip/route-host.js'),type:'text/javascript; charset=utf-8'};
files['/workspace-shell.js'].body=files['/ip/route-host.js'].body+'\n'+files['/workspace-shell.js'].body;
const frameDir=new URL('../assets/material-frames/',import.meta.url);
const frameNames=(await readdir(frameDir)).filter(name=>/^[a-z0-9]+\.webp$/.test(name)).sort();
files['/ip/frame-index.js']={body:'globalThis.MaterialFrameIds = new Set('+JSON.stringify(frameNames.map(name=>name.split('.')[0]))+');',type:'text/javascript; charset=utf-8'};
for(const name of frameNames) files['/ip/frames/'+name]={body:(await readFile(new URL(name,frameDir))).toString('base64'),encoding:'base64',type:'image/webp'};
files['/ip/note-edition.js']={body:await read('suishouji-preview/ip/note-edition.js'),type:'text/javascript; charset=utf-8'};
const noteDir = new URL('../assets/note-edition/',import.meta.url);
files['/ip/notes-batch.json']={body:await read('assets/note-edition/notes.json'),type:'application/json; charset=utf-8'};
for(const name of (await readdir(noteDir)).filter(name=>/^\d+\.webp$/.test(name))) files['/ip/note-covers/'+name]={body:(await readFile(new URL(name,noteDir))).toString('base64'),encoding:'base64',type:'image/webp'};
files['/ip/pilot.mp4'] = {body:(await readFile(new URL('../assets/pilot/aji-sample.mp4',import.meta.url))).toString('base64'),encoding:'base64',type:'video/mp4'};
files['/ip/pilot.srt'] = {body:await read('assets/pilot/aji-sample.srt'),type:'application/x-subrip; charset=utf-8'};
const catalogue = {};
runInNewContext(await read('suishouji-preview/ip/installed-skills.js'), catalogue);
const protocol = await read('src/server/assistant-mcp.mjs') + '\nconst respondAssistant = assistantProtocol(' +
  JSON.stringify(catalogue.AssistantSkills) + ',' + JSON.stringify(catalogue.AssistantAgents) + ');\n';
const portable = protocol + await read('scripts/assistant-stdio.mjs');
files['/personal-assistant.mjs'] = {body:portable,type:'text/javascript; charset=utf-8'};
const handoffBundle = JSON.parse(await read('docs/handoff-bundle.json'));
const handoffProtocolCode = await read('src/server/handoff-mcp.mjs') + '\nconst HANDOFF_BUNDLE = ' +
  JSON.stringify(handoffBundle) + ';\nconst respondHandoff = handoffProtocol(HANDOFF_BUNDLE);\n';
const handoffPortable = handoffProtocolCode + await read('scripts/handoff-stdio.mjs');
files['/computer-handoff-mcp.mjs'] = {body:handoffPortable,type:'text/javascript; charset=utf-8'};
const handoffGuideDoc = await read('docs/computer-handoff-mcp.md');
files['/docs/computer-handoff-mcp.md'] = {body:handoffGuideDoc,type:'text/markdown; charset=utf-8'};
files['/skills/computer-handoff/SKILL.md'] = {body:handoffGuideDoc,type:'text/markdown; charset=utf-8'};
files['/connect'] = {body:await read('online/connect.html'),type:'text/html; charset=utf-8'};
files['/console.html'] = {body:await read('online/console.html'),type:'text/html; charset=utf-8'};
files['/product.html'] = {body:await read('online/product.html'),type:'text/html; charset=utf-8'};
files['/login.html'] = {body:await read('online/login.html'),type:'text/html; charset=utf-8'};
files['/pricing.html'] = {body:await read('online/pricing.html'),type:'text/html; charset=utf-8'};
files['/docs.html'] = {body:await read('online/docs.html'),type:'text/html; charset=utf-8'};
files['/status.html'] = {body:await read('online/status.html'),type:'text/html; charset=utf-8'};
files['/legal.html'] = {body:await read('online/legal.html'),type:'text/html; charset=utf-8'};
files['/robots.txt'] = {body:await read('online/robots.txt'),type:'text/plain; charset=utf-8'};
files['/sitemap.xml'] = {body:await read('online/sitemap.xml'),type:'application/xml; charset=utf-8'};
files['/llms.txt'] = {body:await read('online/llms.txt'),type:'text/plain; charset=utf-8'};
files['/ip/commercial-console.css'] = {body:await read('suishouji-preview/ip/commercial-console.css'),type:'text/css; charset=utf-8'};
files['/ip/commercial-console.js'] = {body:await read('suishouji-preview/ip/commercial-console.js'),type:'text/javascript; charset=utf-8'};
const consensusDoc = await read('docs/three-mac-consensus-skill.md');
files['/skills/three-mac-cluster/SKILL.md'] = {body:consensusDoc,type:'text/markdown; charset=utf-8'};
files['/docs/three-mac-consensus.md'] = {body:consensusDoc,type:'text/markdown; charset=utf-8'};
const coverSkillDoc = await read('docs/xhs-viral-cover-lab-skill.md');
files['/skills/xhs-viral-cover-lab/SKILL.md'] = {body:coverSkillDoc,type:'text/markdown; charset=utf-8'};
files['/docs/xhs-viral-cover-lab.md'] = {body:coverSkillDoc,type:'text/markdown; charset=utf-8'};
files['/runner/install.sh'] = {body:await read('scripts/mac-runner/bootstrap-online.sh'),type:'text/x-shellscript; charset=utf-8'};
files['/runner/mac-runner.mjs'] = {body:await read('scripts/mac-runner/mac-runner.mjs'),type:'text/javascript; charset=utf-8'};
files['/runner/upload-drive.mjs'] = {body:await read('scripts/upload-drive.mjs'),type:'text/javascript; charset=utf-8'};
files['/runner/tts-proxy.mjs'] = {body:await read('scripts/tts-proxy.mjs'),type:'text/javascript; charset=utf-8'};
files['/runner/com.suishouji.mac-runner.plist.template'] = {body:await read('scripts/mac-runner/com.suishouji.mac-runner.plist.template'),type:'application/xml; charset=utf-8'};
files['/runner/slot3.md'] = {body:await read('docs/slot3-agent-connect.md'),type:'text/markdown; charset=utf-8'};
let gdriveDbConfig = {};
try {
  gdriveDbConfig = JSON.parse(await read('config/gdrive-db.json'));
} catch {
  gdriveDbConfig = {};
}
const commercialBillingCode = await read('src/server/commercial-billing.mjs');
const worker = protocol + handoffProtocolCode + commercialBillingCode + (await read('src/server/worker-template.mjs'))
  .replace('__ASSET_MAP__', () => JSON.stringify(files))
  .replace('/*__GDRIVE_DB_CONFIG__*/{}', () => JSON.stringify(gdriveDbConfig));
await mkdir(new URL('../build/',import.meta.url),{recursive:true});
const tmpSuffix = `.${process.pid}.${Date.now()}.tmp`;
const workerTarget = new URL('../build/online-worker.mjs',import.meta.url);
const workerTmp = new URL(`../build/online-worker.mjs${tmpSuffix}`,import.meta.url);
const portableTarget = new URL('../build/personal-assistant.mjs',import.meta.url);
const portableTmp = new URL(`../build/personal-assistant.mjs${tmpSuffix}`,import.meta.url);
const handoffTarget = new URL('../build/computer-handoff-mcp.mjs',import.meta.url);
const handoffTmp = new URL(`../build/computer-handoff-mcp.mjs${tmpSuffix}`,import.meta.url);
await writeFile(workerTmp,worker);
await rename(workerTmp,workerTarget);
await writeFile(portableTmp,portable);
await rename(portableTmp,portableTarget);
await writeFile(handoffTmp,handoffPortable);
await rename(handoffTmp,handoffTarget);
console.log('已构建工作台、个人助理 MCP 与电脑交接 MCP');
