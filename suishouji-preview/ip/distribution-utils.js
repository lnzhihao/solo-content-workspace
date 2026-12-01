/* Shared pure validation; times in the distribution workflow use Asia/Shanghai. */
globalThis.DistributionUtils = {
 validateSchedule(input,state,now=Date.now()) {
  const previous=state.jobs.find(j=>j.id===input.id);
  if(previous?.receipt?.status==='published')throw Error('已确认发布的排期不能修改，请先核对并将人工回传改为待发布');
  const draft=state.drafts.find(d=>d.id===input.draftId),account=state.accounts.find(a=>a.id===input.accountId);
  if(!draft||!account)throw Error('请选择有效的草稿和发布账号');
  const match=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(input.time||'');
  const timestamp=Date.parse(input.time+':00+08:00');
  if(!match||!Number.isFinite(timestamp)||new Date(timestamp+8*3600000).toISOString().slice(0,16)!==input.time)throw Error('请输入有效的北京时间');
  if(timestamp<=now)throw Error('计划发布时间必须晚于现在');
  if(state.jobs.some(j=>j.id!==input.id&&j.draftId===draft.id&&j.accountId===account.id&&!['published','cancelled'].includes(j.receipt?.status)))throw Error('这份草稿已安排给该账号，请编辑已有排期');
  return {draftId:draft.id,accountId:account.id,topic:draft.topic,account:account.name,platform:account.platform,time:input.time,scheduledAt:input.time+':00+08:00'};
 },
 publishedWorks(jobs) {
  const byUrl = new Map();
  for (const job of jobs) {
    const receipt = job.receipt;
    if (receipt?.status !== 'published' || !receipt.url) continue;
    let link;
    try {link = new URL(receipt.url); link.hash = '';} catch {continue;}
    const previous = byUrl.get(link.href);
    if (!previous || (receipt.updatedAt || '') >= (previous.updatedAt || '')) byUrl.set(link.href,receipt);
  }
  return [...byUrl.values()];
 },
 validateReceipt(input) {
  if(!['pending','published','failed','cancelled'].includes(input.status))throw Error('请选择有效状态');
  const url=(input.url||'').trim();
  if(url){let parsed;try{parsed=new URL(url);}catch{throw Error('请输入完整作品链接');}if(!['http:','https:'].includes(parsed.protocol)||parsed.username||parsed.password)throw Error('作品链接仅支持 HTTP / HTTPS');}
  if(input.status==='published'&&!url)throw Error('记录已发布时请填写作品链接');
  const kind = input.kind || '';
  if (kind && !['video','note'].includes(kind)) throw Error('请选择有效的作品类型');
  const raw = String(input.reads ?? '').trim();
  const reads = raw === '' ? null : Number(raw);
  if (reads !== null && (!/^\d+$/.test(raw) || !Number.isSafeInteger(reads))) throw Error('阅读数须为非负整数');
  return {status:input.status,url,kind,reads,note:(input.note||'').trim().slice(0,1000),source:'manual',updatedAt:new Date().toISOString()};
 }
};
