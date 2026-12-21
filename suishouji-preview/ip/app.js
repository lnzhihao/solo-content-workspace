const $ = s => document.querySelector(s);
if (!globalThis.workspaceId) globalThis.workspaceId = 'a0000000-0000-4000-8000-000000000001';
if (typeof globalThis.fetch === 'function' && !globalThis.__paWorkspaceFetchPatched) {
  const rawFetch = globalThis.fetch.bind(globalThis);
  globalThis.__paWorkspaceFetchPatched = true;
  globalThis.fetch = (input, init) => {
    try {
      const rawUrl = typeof input === 'string' ? input : (input && typeof input.url === 'string' ? input.url : '');
      const origin = typeof globalThis.location?.origin === 'string' ? globalThis.location.origin : '';
      const isSameOriginApi = rawUrl.startsWith('/api/') || (origin && rawUrl.startsWith(origin + '/api/'));
      if (isSameOriginApi) {
        const headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
        if (!headers.has('x-workspace-id')) {
          headers.set('x-workspace-id', globalThis.workspaceId || 'a0000000-0000-4000-8000-000000000001');
        }
        return rawFetch(input, { ...(init || {}), headers });
      }
    } catch {
      /* fallback to original fetch */
    }
    return rawFetch(input, init);
  };
}
if(new URLSearchParams(location.search).get('shell')==='1')document.body.classList.add('light-workspace');
const key = 'cantonese-ip-prototype-v1';
let state;
try { state = JSON.parse(localStorage.getItem(key)) || {}; } catch { state = {}; }
state.accounts = Array.isArray(state.accounts) ? state.accounts : [];
state.drafts = Array.isArray(state.drafts) ? state.drafts : [];
state.jobs = Array.isArray(state.jobs) ? state.jobs : [];
state.notes = Array.isArray(state.notes) ? state.notes : [];
for(const name of ['projects','projectItems','handoffs','referencePosts']) state[name]=Array.isArray(state[name])?state[name]:[];
let workspaceRevision=null,serverEnabled=false,dirty=false,saving=false;
const unsyncedKey=key+'-unsynced';
const save = () => {try{localStorage.setItem(key,JSON.stringify(state));localStorage.setItem(unsyncedKey,'1');}catch{toast('浏览器存储失败，请尽快导出备份');}if(serverEnabled){dirty=true;void flushWorkspace();}};
async function flushWorkspace(){if(saving||!serverEnabled)return;saving=true;while(dirty&&serverEnabled){dirty=false;try{const response=await fetch('/api/workspace',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:workspaceRevision,state})});const data=await response.json();if(!response.ok)throw new Error(data.message||'数据库保存失败');workspaceRevision=data.revision;if(!dirty)localStorage.removeItem(unsyncedKey);}catch(error){serverEnabled=false;toast(`${error.message||'数据库保存失败'}，当前内容保留在浏览器，请导出备份`);}}saving=false;}
const esc = value => String(value ?? '').replace(/[&<>"']/g, x => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const id = () => crypto.randomUUID();
function toast(message) { const el = $('#toast'); el.textContent = message; el.style.display = 'block'; clearTimeout(toast.timer); toast.timer = setTimeout(() => el.style.display = 'none', 2500); }
const titles = {studio:['剪辑｜分步合成工作台',''],topics:['选题排期与飞书联动',''],'processing-backlog':['待加工库',''],'script-factory':['剧本加工厂',''],'processing-center':['视频加工厂',''],'video-preview':['样片审核',''],'sample-review':['成片待发布',''],'publish-schedule':['排期发布',''],workbench:['内容工作台',''],overview:['账号与 AI 算力',''],materials:['手机操控',''],products:['我的产品',''],apis:['API 接口',''],consumption:['消费看板 · 资源与单集成本',''],updates:['系统日志',''],skills:['Skill 仓库',''],profile:['我的画像',''],preview:['批量预览',''],distribution:['平台分发',''],data:['爆款素材榜',''],generate:['创作｜编导分镜脚本',''],notes:['随手记录',''],projects:['代码仓库',''],handoffs:['对话记录',''],portfolio:['林志豪 · 履历与作品集','']};
document.querySelectorAll('.nav').forEach(btn => btn.addEventListener('click', () => { document.querySelectorAll('.nav').forEach(n => n.classList.toggle('active', n === btn)); document.querySelectorAll('.view').forEach(v => v.hidden = v.id !== btn.dataset.view); document.querySelectorAll('.pa-rail-drawer').forEach(d => { d.open = false; }); [$('#page-title').textContent,$('#page-subtitle').textContent] = titles[btn.dataset.view]; render(); window.scrollTo({top:0,behavior:'instant'}); }));
document.addEventListener('pointerdown', e => { if (!e.target.closest('.pa-rail-drawer')) document.querySelectorAll('.pa-rail-drawer').forEach(d => { d.open = false; }); });
function render() {
 $('#account-count').textContent = state.accounts.length; $('#draft-count').textContent = state.drafts.length; $('#job-count').textContent = state.jobs.length;
 $('#accounts').innerHTML = state.accounts.length ? state.accounts.map(a => `<div class="row"><div><div class="row-title">${esc(a.name)} <span class="muted">· ${esc(a.platform)}</span></div><small>${esc(a.persona || '暂无角色设定')}</small></div><div class="row-actions"><span class="badge">未授权</span><button class="secondary" data-edit-account="${esc(a.id)}">编辑</button><button class="secondary" data-remove-account="${esc(a.id)}">删除</button></div></div>`).join('') : '<div class="empty">还没有账号 <small>添加账号后可生成剧情并安排内容</small></div>';
 const select = $('#gen-account'); const previous = select.value; select.innerHTML = state.accounts.length ? state.accounts.map(a => `<option value="${esc(a.id)}">${esc(a.name)} · ${esc(a.platform)}</option>`).join('') : '<option value="">请先添加账号</option>'; if (state.accounts.some(a => a.id === previous)) select.value = previous;
 $('#drafts').innerHTML = state.drafts.length ? state.drafts.map(d => `<div class="row"><div><div class="row-title">${esc(d.topic)}</div><small>${esc(state.accounts.find(a=>a.id===d.accountId)?.name || '账号已删除')} · ${esc(d.scene)}</small></div><div class="row-actions"><button class="secondary" data-open-draft="${esc(d.id)}">查看</button><button class="secondary" data-schedule="${esc(d.id)}">安排排期</button><button class="secondary" data-delete-draft="${esc(d.id)}">删除草稿</button></div></div>`).join('') : '<div class="empty">还没有剧情草稿 <small>生成并保存后显示在这里</small></div>';
 $('#jobs').innerHTML = state.jobs.length ? state.jobs.map(j => `<div class="row"><div><div class="row-title">${esc(j.topic)}</div><small>${esc(j.account)} · ${esc(j.time.replace('T',' '))}</small></div><div class="row-actions"><span class="badge">待授权 · 不会自动发布</span><button class="secondary" data-remove-job="${esc(j.id)}">移除</button></div></div>`).join('') : '<div class="empty">暂无排期任务 <small>从生成页面的草稿库安排内容</small></div>';
}
let editingAccount = null;
$('#add-account').onclick = () => { editingAccount=null;$('#account-form').reset();$('#account-dialog h2').textContent='添加账号';$('#account-dialog').showModal(); };
$('#account-form').addEventListener('submit', e => { if (e.submitter.value !== 'save') return; e.preventDefault(); const name=$('#account-name').value.trim(); if(!name) return; const existing=state.accounts.find(a=>a.id===editingAccount);const data={name,platform:$('#account-platform').value,persona:$('#account-persona').value.trim()};if(existing)Object.assign(existing,data);else state.accounts.push({id:id(),...data}); save(); e.target.reset(); $('#account-dialog').close(); render(); toast('账号已保存'); });
let currentDraft = null;
$('#generate-form').addEventListener('submit', e => {e.preventDefault(); const account=state.accounts.find(a=>a.id===$('#gen-account').value),topic=$('#topic').value.trim(); if(!account || !topic){toast('请先添加账号并输入事件');return;} const persona=$('#persona').value.trim() || account.persona || '嘴硬心软的街坊猫'; const scene=$('#scene').value; const content=`【事件】${topic}\n【场景】${scene}\n【主角】${persona}\n\n【开场钩子】\n主角遇到「${topic}」，对方第一句话让气氛突然变得尴尬。\n\n【剧情推进】\n主角先忍住，试着讲道理；对方反而提出更离谱的要求。主角忍无可忍，决定用自己的方式解决。\n\n【粤语对白草稿】\n主角：唔係呀嘛？你讲多次我听下。\n对方：我都係照规矩做啫。\n主角：规矩係咁定，定係你自己话事？\n\n【结尾反转】\n对方拿出一件关键物品，主角发现自己漏看了事实。主角嘴上不认输，转身小声补救。\n\n【画面建议】\n冲突近景 → 对方回应 → 主角表情特写 → 关键物品 → 反转收尾。\n\n【发布标题】\n当街坊猫遇到「${topic}」……\n\n注：本地模板草稿，非对标作品分析；粤语需人工校对。`; currentDraft={id:id(),accountId:account.id,topic,scene,content}; showDraft(currentDraft); });
function showDraft(d){$('#output').classList.remove('empty');$('#output').textContent=d.content;$('#output-actions').hidden=false;currentDraft=d;}
$('#save-draft').onclick=()=>{if(!currentDraft)return;if(!state.drafts.some(d=>d.id===currentDraft.id))state.drafts.unshift(currentDraft);save();render();toast('草稿已保存');};
$('#copy-draft').onclick=async()=>{try{await navigator.clipboard.writeText(currentDraft.content);toast('已复制');}catch{toast('复制失败，请手动选择文字');}};
document.addEventListener('click', e => { const t=e.target; if(t.dataset.editAccount){const a=state.accounts.find(x=>x.id===t.dataset.editAccount);if(a){editingAccount=a.id;$('#account-name').value=a.name;$('#account-platform').value=a.platform;$('#account-persona').value=a.persona;$('#account-dialog h2').textContent='编辑账号';$('#account-dialog').showModal();}} if(t.dataset.removeAccount){const a=state.accounts.find(x=>x.id===t.dataset.removeAccount);if(a&&state.jobs.some(j=>j.accountId===a.id)){toast('该账号仍有排期，请先移除排期');return;}if(a&&confirm(`删除账号「${a.name}」？已有草稿会保留。`)){state.accounts=state.accounts.filter(x=>x.id!==a.id);save();render();}} if(t.dataset.openDraft){const d=state.drafts.find(x=>x.id===t.dataset.openDraft);if(d)showDraft(d);} if(t.dataset.removeJob){state.jobs=state.jobs.filter(x=>x.id!==t.dataset.removeJob);save();render();} if(t.dataset.schedule){const d=state.drafts.find(x=>x.id===t.dataset.schedule),a=state.accounts.find(x=>x.id===d?.accountId);if(!a){toast('对应账号不存在');return;}const time=prompt('请输入计划发布时间（例如 2026-12-01 19:00）');if(!time)return;const date=new Date(time.replace(' ','T'));if(Number.isNaN(date.getTime())){toast('时间格式不正确');return;}state.jobs.push({id:id(),draftId:d.id,accountId:a.id,topic:d.topic,account:a.name,time:time.trim()});save();render();toast('已加入本地排期，等待平台授权');}});
document.addEventListener('click',e=>{const draftId=e.target.dataset.deleteDraft;if(!draftId)return;if(state.jobs.some(j=>j.draftId===draftId)){toast('该草稿已有排期，请先移除排期');return;}if(confirm('确定删除这条草稿？')){state.drafts=state.drafts.filter(d=>d.id!==draftId);if(currentDraft?.id===draftId){currentDraft=null;$('#output').textContent='输入事件主题，生成一条初稿';$('#output').classList.add('empty');$('#output-actions').hidden=true;}save();render();toast('草稿已删除');}});
render();
const params = new URLSearchParams(location.search);
if (params.get('embed') === '1') document.querySelector('aside').style.display = 'none';
const targetView = params.get('view')==='data' && params.get('dataTab')==='scys' ? 'skills' : params.get('view') === 'agents' ? 'skills' : params.get('view') === 'phone-control' ? 'materials' : params.get('view');
if (Object.hasOwn(titles,targetView)) document.querySelector(`.nav[data-view="${targetView}"]`).click();

state.resources = Array.isArray(state.resources) ? state.resources : [];
const resourcePanel = document.createElement('div');
resourcePanel.className = 'panel';
resourcePanel.innerHTML = `<div class="panel-head"><div><h2>平台资源与续费</h2><p>管理 Token、API、域名、网站与订阅服务。只记录元信息，不填写密钥。</p></div><div class="row-actions"><button class="secondary" id="resource-import">导入插件记录</button><button class="primary" id="resource-add">＋ 添加记录</button></div></div><input id="resource-file" type="file" accept="application/json,.json" hidden><div class="notice">雏形只保存在本浏览器，不会发送到服务器；到期提示需打开页面查看，尚未接通自动提醒或自动续费。</div><div id="resource-list" class="list"></div><div class="actions"><button class="secondary" id="backup-export">导出工作台备份</button><button class="secondary" id="backup-import">合并工作台备份</button><input id="backup-file" type="file" accept="application/json,.json" hidden></div>`;
$('#data').append(resourcePanel);
const resourceDialog = document.createElement('dialog');
resourceDialog.innerHTML = `<form id="resource-form"><div class="dialog-head"><h2>添加资源记录</h2><button type="button" class="close" id="resource-close" aria-label="关闭">×</button></div><label>分类<select id="resource-type"><option>Token</option><option>API 接口</option><option>域名</option><option>网站</option><option>订阅服务</option></select></label><label>平台或服务名称<input id="resource-name" required maxlength="70" placeholder="例如：万有引擎 / 视频号"></label><label>用途<input id="resource-purpose" maxlength="100" placeholder="例如：采集抖音数据（不要输入密钥）"></label><label>状态<select id="resource-status"><option>待接入</option><option>使用中</option><option>待续费</option><option>停用</option></select></label><label>到期或下次续费日期<input id="resource-date" type="date"></label><label>续费周期<select id="resource-cycle"><option>未设置</option><option>按月</option><option>按年</option><option>其他</option></select></label><label>费用（可选）<input id="resource-cost" maxlength="40" placeholder="例如：100 元 / 年"></label><button class="primary wide" type="submit">保存记录</button></form>`;
document.body.append(resourceDialog);
function renderResources(){
 const list=$('#resource-list');
 const hiddenTypes = new Set(['对标账号','API 核账','分步合成项目','内容选题排期','AI会员','AI 会员','作品集项目','工作台配置标记','作品集配置标记','手机设备','手机发布任务']);
 const resources=state.resources.filter(r=>!hiddenTypes.has(r.type));
 list.innerHTML=resources.length?resources.map(r=>{let warning='';if(r.date){const days=Math.ceil((new Date(r.date+'T00:00:00')-new Date(new Date().toDateString()))/86400000);warning=days<0?`已过期 ${Math.abs(days)} 天`:days<=30?`${days} 天后到期`:'';}return `<div class="row"><div><div class="row-title">${esc(r.name)} <span class="muted">· ${esc(r.type)}</span></div><small>${esc([r.purpose,r.cycle!=='未设置'?r.cycle:'',r.cost,r.date?'到期 '+r.date:''].filter(Boolean).join(' · ') || '暂无补充信息')}</small></div><div class="row-actions"><span class="badge">${esc(warning || r.status)}</span><button class="secondary" data-edit-resource="${esc(r.id)}">编辑</button><button class="secondary" data-delete-resource="${esc(r.id)}">删除</button></div></div>`;}).join(''):'<div class="empty">暂无资源记录 <small>添加需要跟踪的平台、Token、接口或续费服务</small></div>';
}
let editingResource = null;
$('#resource-add').onclick=()=>{editingResource=null;$('#resource-form').reset();resourceDialog.querySelector('h2').textContent='添加资源记录';resourceDialog.showModal();};
$('#resource-import').onclick=()=>$('#resource-file').click();
$('#backup-export').onclick=()=>{const data={format:'cantonese-ip-workspace-v1',exportedAt:new Date().toISOString(),accounts:state.accounts,drafts:state.drafts,jobs:state.jobs,resources:state.resources,notes:state.notes,projects:state.projects,projectItems:state.projectItems,handoffs:state.handoffs,referencePosts:state.referencePosts};const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='内容工作台备份.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('工作台备份已导出');};
$('#backup-import').onclick=()=>$('#backup-file').click();
$('#backup-file').addEventListener('change',async e=>{try{const file=e.target.files[0];if(!file)return;if(file.size>5000000)throw Error();const data=JSON.parse(await file.text());if(data.notes===undefined)data.notes=[];for(const k of ['projects','projectItems','handoffs','referencePosts'])if(data[k]===undefined)data[k]=[];const names=['accounts','drafts','jobs','resources','notes','projects','projectItems','handoffs','referencePosts'];if(data.format!=='cantonese-ip-workspace-v1'||names.some(k=>!Array.isArray(data[k])||data[k].length>5000))throw Error();const valid=(item,k)=>item&&typeof item.id==='string'&&item.id.length>0&&item.id.length<=100&&typeof item[k]==='string'&&item[k].length<=10000;const needed={accounts:'name',drafts:'content',jobs:'topic',resources:'name',notes:'text',projects:'name',projectItems:'label',handoffs:'title',referencePosts:'title'};for(const k of names)if(data[k].some(x=>!valid(x,needed[k])))throw Error();const projects=new Set([...state.projects,...data.projects].map(x=>x.id));if(data.projectItems.some(x=>!projects.has(x.projectId)||typeof x.value!=='string')||data.handoffs.some(x=>!projects.has(x.projectId))||data.referencePosts.some(x=>typeof x.sourceUrl!=='string'||!/^https?:\/\//i.test(x.sourceUrl)||['likes','comments','shares'].some(k=>x[k]!==null&&(!Number.isSafeInteger(x[k])||x[k]<0))))throw Error();let added=0;for(const k of names){const ids=new Set(state[k].map(x=>x.id));for(const item of data[k])if(!ids.has(item.id)){state[k].push(item);ids.add(item.id);added++;}}save();render();renderResources();if(typeof renderNotes==='function')renderNotes();if(typeof renderKnowledge==='function')renderKnowledge();if(typeof renderReferences==='function')renderReferences();toast(`已合并 ${added} 条记录`);}catch{toast('备份格式无效或文件过大');}finally{e.target.value='';}});
$('#resource-file').addEventListener('change',async e=>{try{const file=e.target.files[0];if(!file)return;if(file.size>1000000)throw Error();const data=JSON.parse(await file.text());if(data.format!=='cantonese-ip-resources-v1'||!Array.isArray(data.resources)||data.resources.length>1000)throw Error();let added=0;for(const r of data.resources){if(typeof r.name!=='string'||typeof r.purpose!=='string')continue;let domain;try{const u=new URL(r.purpose);if(!['http:','https:'].includes(u.protocol))continue;domain=u.origin;}catch{continue}if(state.resources.some(x=>x.type==='网站'&&x.purpose===domain))continue;const date=typeof r.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(r.date)?r.date:'';state.resources.push({id:id(),type:'网站',name:r.name.slice(0,100),purpose:domain,status:'待接入',date,cycle:'未设置',cost:typeof r.cost==='string'?r.cost.slice(0,40):''});added++;}save();renderResources();toast(`已导入 ${added} 条记录`);}catch{toast('导入失败，请选择插件导出的记录文件');}finally{e.target.value='';}});
$('#resource-close').onclick=()=>resourceDialog.close();
$('#resource-form').addEventListener('submit',e=>{e.preventDefault();const name=$('#resource-name').value.trim();if(!name)return;const data={type:$('#resource-type').value,name,purpose:$('#resource-purpose').value.trim(),status:$('#resource-status').value,date:$('#resource-date').value,cycle:$('#resource-cycle').value,cost:$('#resource-cost').value.trim()};const existing=state.resources.find(r=>r.id===editingResource);if(existing)Object.assign(existing,data);else state.resources.push({id:id(),...data});save();renderResources();e.target.reset();resourceDialog.close();toast('资源记录已保存');});
resourcePanel.addEventListener('click',e=>{const editId=e.target.dataset.editResource,resourceId=e.target.dataset.deleteResource;if(editId){const r=state.resources.find(x=>x.id===editId);if(r){editingResource=r.id;for(const key of ['type','name','purpose','status','date','cycle','cost'])$(`#resource-${key}`).value=r[key]||'';resourceDialog.querySelector('h2').textContent='编辑资源记录';resourceDialog.showModal();}}if(resourceId&&confirm('确定删除这条资源记录？')){state.resources=state.resources.filter(r=>r.id!==resourceId);save();renderResources();toast('记录已删除');}});
renderResources();

const modelPanel = document.createElement('div');
modelPanel.className = 'panel';
modelPanel.innerHTML = `<div class="panel-head"><div><h2>生成模型与接入</h2><p>先按剧情、图像、粤语配音和视频分开选择；费用以服务商结算为准。</p></div><span class="badge">尚未接入</span></div><div class="list"><div class="row"><div><div class="row-title">千问 · 剧情与内容分析</div><small>百炼文本模型可用于剧情梗概、对白初稿和内容结构化；支持 OpenAI 兼容接口。</small></div><a class="secondary" href="https://help.aliyun.com/zh/model-studio/qwen-api-reference/" target="_blank" rel="noopener noreferrer">官方接口</a></div><div class="row"><div><div class="row-title">千问 / 万相 · 图像生成</div><small>用于角色参考图、场景图和封面；角色一致性需要实际样片验证。</small></div><a class="secondary" href="https://help.aliyun.com/zh/model-studio/models" target="_blank" rel="noopener noreferrer">模型列表</a></div><div class="row"><div><div class="row-title">百炼 · 粤语语音</div><small>官方列表包含千问3-TTS-Flash-Realtime 和部分 CosyVoice 粤语音色；需试听并校对。</small></div><a class="secondary" href="https://help.aliyun.com/zh/model-studio/multimodal-timbre-list" target="_blank" rel="noopener noreferrer">音色列表</a></div><div class="row"><div><div class="row-title">百炼 / 火山方舟 · 视频</div><small>候选视频模型支持文本或图像输入；镜头一致性、音画同步与费用待实测。</small></div><a class="secondary" href="https://www.volcengine.com/docs/82379/1520757" target="_blank" rel="noopener noreferrer">视频接口</a></div></div><div class="notice">百炼 qwen3.7-plus 官方价格示例：输入 2 元 / 百万 Token，输出 8 元 / 百万 Token（原价，输入不超过 256K）；优惠、地域和阶梯以 <a href="https://help.aliyun.com/zh/model-studio/model-pricing" target="_blank" rel="noopener noreferrer">官方计费表</a> 为准。图片、音频与视频按对应模型另计。</div>`;
$('#generate').prepend(modelPanel);

const collectionPanel=document.createElement('div');
collectionPanel.className='panel';
collectionPanel.innerHTML=`<div class="panel-head"><div><h2>采集对标作品</h2><p>填写抖音主页链接或 secUid，采集单页作品。每次调用可能计费。</p></div><span class="badge">服务待接入</span></div><form id="collect-form"><label>抖音主页链接 / secUid<input id="collect-user" maxlength="500" required placeholder="https://www.douyin.com/user/MS4w... 或 MS4w..."></label><button class="primary" type="submit">采集一页</button></form><div id="collect-result" aria-live="polite" class="empty">尚未采集。昵称不足以确认账号，请先提供主页链接。</div>`;
$('#data').prepend(collectionPanel);
$('#collect-form').addEventListener('submit',async e=>{e.preventDefault();const target=$('#collect-user').value.trim(),out=$('#collect-result'),btn=e.submitter;if(!target)return;btn.disabled=true;out.className='output';out.textContent='正在请求采集服务…';try{const response=await fetch('/api/collect/user-posts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({userId:target})});let data;try{data=await response.json();}catch{throw new Error('采集服务尚未接入，请先完成服务端部署和授权。');}if(!response.ok)throw new Error(data.message||'采集服务暂不可用');if(!Array.isArray(data.results))throw new Error('采集服务返回格式不符合预期');out.innerHTML=data.results.length?data.results.slice(0,50).map(r=>`<div class="row"><div class="row-title">${esc(r.title||r.text||'无标题')}</div><small>点赞 ${esc(r.like_count??'—')} · 评论 ${esc(r.comment_count??'—')} · 分享 ${esc(r.share_count??'—')}</small></div>`).join(''):'本页没有作品。';}catch(error){out.textContent=error.message||'采集服务暂不可用';}finally{btn.disabled=false;}});

const aiBtn=document.createElement('button');aiBtn.type='button';aiBtn.className='secondary wide';aiBtn.textContent='调用千问生成（服务待接入）';$('#generate-form').append(aiBtn);
aiBtn.addEventListener('click',async()=>{const account=state.accounts.find(a=>a.id===$('#gen-account').value),topic=$('#topic').value.trim();if(!account||!topic){toast('请先添加账号并填写事件主题');return;}const output=$('#output');output.classList.remove('empty');output.textContent='正在请求生成服务…';$('#output-actions').hidden=true;aiBtn.disabled=true;try{const prompt=`账号角色：${$('#persona').value.trim()||account.persona||'未设定'}\n事件主题：${topic}\n场景：${$('#scene').value}\n请生成粤语对白、分镜、反转、标题与普通话释义。`;const response=await fetch('/api/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prompt})});let data;try{data=await response.json();}catch{throw new Error('生成服务尚未接入，请先完成服务端部署和授权。');}if(!response.ok)throw new Error(data.message||'生成服务暂不可用');if(typeof data.content!=='string'||!data.content.trim())throw new Error('生成服务没有返回内容');showDraft({id:id(),accountId:account.id,topic,scene:$('#scene').value,content:data.content});}catch(error){output.textContent=error.message||'生成服务暂不可用';}finally{aiBtn.disabled=false;}});

async function loadWorkspace(){try{const response=await fetch('/api/workspace',{signal:AbortSignal.timeout(4000)});if(!response.ok)return;const data=await response.json();if(data.notes===undefined)data.notes=[];for(const k of ['projects','projectItems','handoffs','referencePosts'])if(data[k]===undefined)data[k]=[];const names=['accounts','drafts','jobs','resources','notes','projects','projectItems','handoffs','referencePosts'];if(!Number.isSafeInteger(data.revision)||!names.every(k=>Array.isArray(data[k])))return;if(localStorage.getItem(unsyncedKey)){toast('存在尚未同步的本地修改，请先导出备份');return;}workspaceRevision=data.revision;serverEnabled=true;for(const k of names)state[k]=data[k];localStorage.setItem(key,JSON.stringify(state));render();renderResources();if(typeof renderNotes==='function')renderNotes();document.querySelectorAll('.aside-bottom small').forEach(x=>x.textContent='已连接本地数据库');}catch{ /* Keep browser-local fallback. */ }}
document.body.inert=true;
window.addEventListener('DOMContentLoaded',async()=>{
  try {
    await loadWorkspace();
    if(typeof initializeKnowledge==='function')initializeKnowledge();
    if(typeof renderReferences==='function')renderReferences();
  } finally {
    document.body.inert=false;
    document.dispatchEvent(new Event('workspace-loaded'));
  }
},{once:true});

// A shorter panel can otherwise clamp scrollY to zero while its tab is under the pointer.
{
  const shell = document.querySelector('.shell');
  const tabBars = '.data-tabs,.distribution-tabs,.generate-tabs,.projects-tabs,.handoffs-tabs,.note-tabs';
  function preserveTabPosition(event) {
    if (event.type === 'keydown' && !['ArrowLeft','ArrowRight','Home','End','Enter',' '].includes(event.key)) return;
    if (scrollY > 0 && event.target.closest('button')?.closest(tabBars)) {
      shell.style.minHeight = 'calc(100dvh + ' + Math.ceil(scrollY) + 'px)';
    }
  }
  document.addEventListener('click', preserveTabPosition, true);
  document.addEventListener('keydown', preserveTabPosition, true);
  window.addEventListener('scroll', () => {
    if (scrollY === 0 && shell.style.minHeight) shell.style.removeProperty('min-height');
  }, {passive:true});
}
