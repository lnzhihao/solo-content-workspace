let editingNote = null;
const noteSection = document.querySelector('#notes');
const noteKinds = ['灵感', '待办', '工作', '生活'];
let noteFilter = '', noteTag = '', noteLimit = 30;
const noteDraftKey = key + '-note-draft-v1';
const noteStyle = document.createElement('style');
noteStyle.textContent = `
#notes{--panel:#fff;--text:#163322;--muted:#64766b;--line:#dfe8e1;--accent:#218447;color:#163322;background:#f5f8f5;padding:24px;border-radius:16px;color-scheme:light}
#notes h2{font-size:23px}#notes .notes-layout{display:grid;grid-template-columns:minmax(280px,.8fr) minmax(0,1.6fr);gap:22px;align-items:start}
#notes .panel{min-width:0}#notes label{color:#4a6052;font-size:14px}#notes input,#notes textarea,#notes select{background:#fff;color:#163322;border-color:#cedbd1;font-size:15px}#notes textarea{min-height:190px;line-height:1.8}
#notes .primary{color:#fff}#notes .secondary{background:white;color:#345d43;border-color:#cfddd2}#notes .note-tabs{display:flex;gap:24px;overflow:auto;border-bottom:1px solid var(--line);margin:0 0 24px}
#notes .note-tabs button{flex:none;position:relative;border:0;background:transparent;padding:14px 2px;color:#5c7063;font:inherit;font-size:18px;cursor:pointer}#notes .note-tabs button[aria-pressed=true]{color:#176334;font-weight:700;border-bottom:3px solid #218447}
#notes .note-controls{display:grid;grid-template-columns:minmax(0,1fr) 135px;gap:14px}#notes .note-tags{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0 18px}#notes .note-tags button{font:inherit;border:1px solid #d9e5dc;border-radius:18px;padding:5px 10px;background:white;color:#345d43;cursor:pointer}#notes .note-tags button[aria-pressed=true]{background:#e0f0e4;border-color:#218447}
#notes .note-body{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.8;font-size:16px;font-weight:400}#notes .row{align-items:flex-start;display:block}#notes .row-actions{margin-top:12px;justify-content:flex-end}#notes .note-meta{display:block;margin-bottom:10px;color:#64766b;font-size:12px}#notes .empty{color:#526a5a}#notes .empty small{color:#64766b}#notes .note-status{font-size:12px;color:#64766b;margin:12px 0}#notes .note-link{font-size:13px;color:#345d43;text-decoration:underline;white-space:normal}#notes .note-actions{display:flex;gap:12px;align-items:center;flex-wrap:wrap}#notes button:focus-visible,#notes a:focus-visible{outline:3px solid #8ebd9a;outline-offset:3px}
@media(max-width:1000px){#notes .notes-layout{grid-template-columns:1fr}}@media(max-width:600px){#notes{padding:14px}#notes .note-tabs{gap:18px}#notes .note-tabs button{font-size:16px}#notes .note-controls{grid-template-columns:1fr}#notes .row-actions{justify-content:flex-start;flex-wrap:wrap}}
`;
document.head.append(noteStyle);
noteSection.innerHTML = `
<div class="note-tabs" role="group" aria-label="记录类别">${['全部',...noteKinds].map((name,index)=>`<button type="button" data-note-kind="${index ? name : ''}" aria-pressed="${!index}">${name}<small></small></button>`).join('')}</div>
<div class="notes-layout"><div class="panel"><div class="panel-head"><div><h2 id="note-editor-title">记下一件事</h2><p>先记录，再用类别和标签整理。</p></div></div>
<form id="note-form"><label>记录内容<textarea id="note-text" rows="6" maxlength="10000" required placeholder="有什么值得记下来的？"></textarea></label><label>类别<select id="note-kind">${noteKinds.map(name=>`<option>${name}</option>`).join('')}</select></label><label>标签（空格或逗号分隔）<input id="note-tags" maxlength="300" placeholder="例如：选题 粤语"></label><div class="note-actions"><button class="primary" type="submit">保存记录</button><button class="secondary" type="button" id="note-cancel" hidden>取消编辑</button></div><p class="note-status" id="note-draft-status" role="status">草稿仅保留在当前浏览器，保存后进入工作台记录。</p></form>
<a class="note-link" href="https://suishouji.wang/" target="_blank" rel="noopener noreferrer">打开原随手记（独立数据）↗</a> · <a href="https://github.com/lnzhihao/solo-content-workspace/blob/codex/ip-workbench-prototype/docs/看板维护指南.md" target="_blank" rel="noopener noreferrer">看板维护指南 ↗</a></div>
<div class="panel"><div class="panel-head"><div><h2>记录回看</h2><p>按类别、标签或关键词找回记录。</p></div></div><div class="note-controls"><label>搜索记录<input id="note-search" type="search" placeholder="搜索内容、类别或标签"></label><label>时间排序<select id="note-sort"><option value="newest">最近更新</option><option value="oldest">最早记录</option></select></label></div><div id="note-tag-filters" class="note-tags" role="group" aria-label="标签筛选"></div><div class="note-actions"><p id="note-result-count" class="note-status" role="status"></p><button id="note-clear" type="button" class="secondary" hidden>清除筛选</button></div><div id="note-list" class="list"></div><button class="secondary" type="button" id="note-more" hidden>再看 30 条</button><p class="note-status">此处为独立工作台记录；备份可用工作台的“导出工作台备份”导出，新旧随手记数据不会自动合并。</p></div></div>`;
const noteForm = document.querySelector('#note-form');
const noteField = name => document.querySelector('#note-' + name);
function noteDraft(){return {editingNote,text:noteField('text').value,kind:noteField('kind').value,tags:noteField('tags').value};}
function keepNoteDraft(){noteField('cancel').hidden=!(noteField('text').value||noteField('tags').value||editingNote);noteField('cancel').textContent=editingNote?'取消编辑':'清除输入';try{const draft=noteDraft();if(draft.text||draft.tags||draft.editingNote){localStorage.setItem(noteDraftKey,JSON.stringify(draft));noteField('draft-status').textContent='输入已暂存到当前浏览器，尚未保存为记录。';}else localStorage.removeItem(noteDraftKey);}catch{noteField('draft-status').textContent='草稿暂存失败，请复制保留后再离开。';}}
function resetNoteEditor(){editingNote=null;noteForm.reset();noteForm.querySelector('[type=submit]').textContent='保存记录';noteField('editor-title').textContent='记下一件事';noteField('cancel').hidden=true;try{localStorage.removeItem(noteDraftKey);}catch{}noteField('draft-status').textContent='草稿仅保留在当前浏览器，保存后进入工作台记录。';}
function noteDate(note){const value=new Date(note.updatedAt||note.createdAt||'');return Number.isNaN(value.getTime())?'未记录时间':value.toLocaleString('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});}
function renderNotes(){
 const rows=NoteSearch.selectNotes(state.notes,{query:noteField('search').value,kind:noteFilter,tag:noteTag,sort:noteField('sort').value});
 noteSection.querySelectorAll('[data-note-kind]').forEach(button=>{const kind=button.dataset.noteKind;button.setAttribute('aria-pressed',String(kind===noteFilter));button.querySelector('small').textContent=' '+state.notes.filter(n=>!kind||(n.kind||'灵感')===kind).length;});
 const tags=NoteSearch.tagCounts(NoteSearch.selectNotes(state.notes,{kind:noteFilter,query:noteField('search').value}));
 if(noteTag&&!tags.some(([tag])=>tag===noteTag))tags.unshift([noteTag,0]);
 noteField('tag-filters').innerHTML=tags.map(([tag,count])=>`<button type="button" data-note-tag="${esc(tag)}" aria-pressed="${tag===noteTag}">#${esc(tag)} · ${count}</button>`).join('');
 noteField('result-count').textContent=`共 ${rows.length} 条${rows.length>noteLimit?' · 已显示 '+noteLimit+' 条':''}`;
 noteField('clear').hidden=!(noteFilter||noteTag||noteField('search').value);
 noteField('list').innerHTML=rows.length?rows.slice(0,noteLimit).map(n=>`<article class="row"><span class="note-meta">${esc(n.kind||'灵感')} · ${esc(noteDate(n))}${Array.isArray(n.tags)&&n.tags.length?' · '+esc(n.tags.map(x=>'#'+x).join(' ')):''}</span><div class="note-body">${esc(n.text)}</div><div class="row-actions"><button type="button" class="secondary" data-edit-note="${esc(n.id)}">编辑记录</button><button type="button" class="secondary" data-delete-note="${esc(n.id)}">删除记录</button></div></article>`).join(''):`<div class="empty">${state.notes.length?'没有符合条件的记录':'还没有记录'}<small>${state.notes.length?'试试清除筛选，或更换关键词。':'在左侧写下第一条灵感、待办、工作或生活记录。'}</small></div>`;
 noteField('more').hidden=rows.length<=noteLimit;
}
noteForm.addEventListener('input',keepNoteDraft);
noteForm.addEventListener('change',keepNoteDraft);
noteForm.addEventListener('submit',event=>{
 event.preventDefault();const text=noteField('text').value.trim();if(!text){noteField('text').setCustomValidity('请写下记录内容');noteField('text').reportValidity();noteField('text').setCustomValidity('');return;}
 const found=state.notes.find(n=>n.id===editingNote);if(editingNote&&!found){toast('原记录已不存在，请复制内容后取消编辑，再另存记录');return;}
 const now=new Date().toISOString(),data={text,kind:noteField('kind').value,tags:NoteSearch.parseTags(noteField('tags').value),updatedAt:now};
 if(found)Object.assign(found,data);else state.notes.unshift({id:id(),...data,createdAt:now});
 save();resetNoteEditor();noteFilter=data.kind;noteTag='';noteField('search').value='';noteField('sort').value='newest';noteLimit=30;renderNotes();toast('记录已保存到工作台；云端状态请以连接提示为准');
});
noteField('cancel').onclick=()=>{if(confirm('清除当前未保存的输入？已保存记录不受影响。'))resetNoteEditor();};
for(const name of ['search','sort'])noteField(name).addEventListener(name==='search'?'input':'change',()=>{noteLimit=30;renderNotes();});
noteField('clear').onclick=()=>{noteFilter='';noteTag='';noteField('search').value='';noteLimit=30;renderNotes();};
noteField('more').onclick=()=>{noteLimit+=30;renderNotes();};
noteSection.addEventListener('click',event=>{
 const button=event.target.closest('button');if(!button)return;
 if(button.hasAttribute('data-note-kind')){noteFilter=button.dataset.noteKind;noteTag='';noteLimit=30;renderNotes();}
 if(button.hasAttribute('data-note-tag')){noteTag=noteTag===button.dataset.noteTag?'':button.dataset.noteTag;noteLimit=30;renderNotes();}
 if(button.dataset.editNote){const note=state.notes.find(n=>n.id===button.dataset.editNote);if(!note)return;if((noteField('text').value||noteField('tags').value)&&!confirm('替换当前尚未保存的输入草稿？'))return;editingNote=note.id;noteField('text').value=note.text;const kind=note.kind||'灵感';if(![...noteField('kind').options].some(x=>x.value===kind))noteField('kind').add(new Option(kind,kind));noteField('kind').value=kind;noteField('tags').value=Array.isArray(note.tags)?note.tags.join(' '):'';noteField('cancel').hidden=false;noteField('editor-title').textContent='编辑记录';noteForm.querySelector('[type=submit]').textContent='保存修改';keepNoteDraft();noteField('text').focus();}
 if(button.dataset.deleteNote&&confirm('确定删除这条记录？删除后可从之前导出的备份恢复。')){const removed=button.dataset.deleteNote;state.notes=state.notes.filter(n=>n.id!==removed);if(editingNote===removed)resetNoteEditor();save();renderNotes();toast('记录已删除');}
});
try{const draft=JSON.parse(localStorage.getItem(noteDraftKey)||'null');if(draft&&typeof draft.text==='string'&&draft.text.length<=10000){editingNote=typeof draft.editingNote==='string'?draft.editingNote:null;noteField('text').value=draft.text;const kind=typeof draft.kind==='string'?draft.kind:'灵感';if(![...noteField('kind').options].some(x=>x.value===kind))noteField('kind').add(new Option(kind,kind));noteField('kind').value=kind;noteField('tags').value=typeof draft.tags==='string'?draft.tags.slice(0,300):'';noteField('cancel').hidden=false;noteField('cancel').textContent=editingNote?'取消编辑':'清除输入';noteField('editor-title').textContent=editingNote?'编辑记录':'恢复的输入草稿';noteForm.querySelector('[type=submit]').textContent=editingNote?'保存修改':'保存记录';noteField('draft-status').textContent='已恢复上次未保存的输入，请检查后保存。';}}catch{noteField('draft-status').textContent='上次草稿无法读取，请重新录入。';}
renderNotes();
if(new URLSearchParams(location.search).get('view')==='notes')document.querySelector('.nav[data-view="notes"]')?.click();
