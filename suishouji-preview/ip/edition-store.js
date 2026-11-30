(() => {
  const key='personal-assistant.editions.v1';
  let imported=[];
  let loadError=false;
  try{const value=JSON.parse(localStorage.getItem(key)||'[]');if(!Array.isArray(value))throw Error();imported=value;}catch{loadError=true;}
  const publicLink=(value,host)=>{const u=new URL(value);if(u.protocol!=='https:'||!(u.hostname===host||u.hostname.endsWith('.'+host))||u.username||u.password||u.search||u.hash)throw Error('请提供无访问参数的原文链接');return u.href;};
  const text=(v,limit)=>{if(typeof v!=='string'||!v.trim()||v.length>limit)throw Error('缺少必要字段或文字超过长度限制');return v.trim();};
  function normalize(n){
    const id=Number(n.id);if(!Number.isSafeInteger(id)||id<1)throw Error('稿件编号无效');
    const b=n.benchmark||{};
    const sourceDate=n.sourceDate==null?null:text(n.sourceDate,10);if(sourceDate!==null&&(!/^\d{4}-\d{2}-\d{2}$/.test(sourceDate)||!Number.isFinite(Date.parse(sourceDate))))throw Error('原文日期无效');
    if(!Array.isArray(n.tags)||!n.tags.length||n.tags.length>12)throw Error('请检查话题');
    if(!Number.isFinite(Date.parse(b.observedAt)))throw Error('请补充对标采样日期');
    return {id,title:text(n.title,80),body:text(n.body,7000),tags:n.tags.map(t=>text(t,40)),sourceUrl:publicLink(n.sourceUrl,new URL(n.sourceUrl).hostname.endsWith('.xiaohongshu.com')?'xiaohongshu.com':'scys.com'),sourceDate,benchmark:{title:text(b.title,220),platform:'小红书',url:publicLink(b.url,'xiaohongshu.com'),likes:Number.isSafeInteger(b.likes)&&b.likes>=0?b.likes:null,observedAt:b.observedAt,structure:text(b.structure,1600),adaptation:text(b.adaptation,1600)}};
  }
  function all(){return [...NoteEdition,...imported];}
  function ingest(data){
    if(loadError)throw Error('本机导入库读取失败，请先备份');
    if(!Array.isArray(data)||data.length>300||!data.length)throw Error('请选择含1至300篇的笔记数组');
    const known=new Map(all().map(x=>[x.id,x]));const extra=[];let skipped=0;
    for(const entry of data){const n=normalize(entry);const old=known.get(n.id);if(old){if(JSON.stringify(normalize(old))!==JSON.stringify(n))throw Error('编号 '+n.id+' 内容不同，请更换新编号');skipped++;continue;}known.set(n.id,n);extra.push(n);}
    if(extra.length){const next=[...imported,...extra];localStorage.setItem(key,JSON.stringify(next));imported=next;}
    return {added:extra.length,skipped};
  }
  globalThis.EditionStore={all,ingest};
})();
