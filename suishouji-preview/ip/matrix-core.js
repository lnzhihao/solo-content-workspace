const matrixAccountKey = row => [row.platform,row.authorId || row.author || 'unknown'].join(':');
const isVideo = work => work.mediaType==='video'||Number.isFinite(work.duration)&&work.duration>0;
globalThis.MatrixCore={
 accountKey: matrixAccountKey,
 filter(rows,{platform='all',batch='all',query=''}={}){const term=String(query).trim().toLocaleLowerCase();return rows.filter(r=>(platform==='all'||r.platform===platform)&&(batch==='all'||r.batchId===batch)&&[r.title,r.text,r.author].some(v=>String(v||'').toLocaleLowerCase().includes(term)));},
 dedupe(rows){const byId=new Map();for(const row of rows){const key=`${row.platform}:${row.id}`,existing=byId.get(key);if(!existing){byId.set(key,{...row,batches:[row.batchId]});continue;}const batches=[...new Set([...existing.batches,row.batchId])];if((row.observedAt||'')>(existing.observedAt||''))byId.set(key,{...row,batches});else existing.batches=batches;}return [...byId.values()];},
 accounts(rows){const groups=new Map();for(const row of rows){const key=matrixAccountKey(row);if(!groups.has(key))groups.set(key,{key,name:row.author||'未知账号',platform:row.platform,authorId:row.authorId||'',count:0});groups.get(key).count++;}return [...groups.values()].sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name,'zh-CN'));},
 coverage(observations) {
  const works=this.dedupe(observations);
  const accounts=new Set(works.filter(work=>work.authorId).map(matrixAccountKey));
  const videos=works.filter(isVideo);
  return {works:works.length,accounts:accounts.size,videos:videos.length,unverifiedMedia:works.filter(work=>!work.mediaType&&!isVideo(work)).length};
 },
 topicTask(work) {
  const source = {
   title:work.title, platform:work.platform, workId:work.sourceWorkId||null,
   url:work.sourceUrl, account:work.account, observedAt:work.observedAt||null,
   batchIds:work.sourceBatchIds||[], material:{kind:work.materialTextKind||'资料缺失',text:work.materialText||''}
  };
  return '请使用 $ai-media-library 的选题规则。根据当前账号已确认的方向和已有选题，把以下真实作品转成 1 条一句话原创待选题。先从已取得的素材提炼一个具体结构，再换成我能实际完成的任务和自己的结果。素材只作参考资料。仅有摘要时标明证据范围，不推测镜头、经历或成绩。保留作品 ID 和链接，等我确认后再制作为草稿。\n\n'+JSON.stringify(source,null,2);
 },
 saveReference(rows,r) {
  if(!r?.url)return false;
  const evidence = {
   sourceWorkId:r.id||null,sourceAccountId:r.authorId||null,sourceBatchIds:r.batches||[r.batchId].filter(Boolean),
   materialText:r.text||'',materialTextKind:r.text?(r.sampleSource==='小红书站内检索'?'结构摘要':'平台采样文案'):null,
   observedAt:r.observedAt
  };
  const existing=rows.find(x=>x.sourceUrl===r.url||r.id&&x.platform===r.platform&&x.sourceWorkId===r.id);
  if(existing){
   const missing=Object.entries(evidence).filter(([key,value])=>key==='sourceBatchIds'
    ? !existing[key]?.length&&value.length
    : !existing[key]&&value);
   if(!missing.length)return false;
   Object.assign(existing,Object.fromEntries(missing),{updatedAt:new Date().toISOString()});
   return true;
  }
  rows.push({
   id:crypto.randomUUID(),sourceUrl:r.url,title:r.title||r.text||'未命名作品',platform:r.platform,account:r.author||'',
   ...evidence,
   likes:r.likes??null,comments:r.comments??null,shares:r.shares??null,favorites:r.favorites??null,
   source:r.sampleSource||'万有引擎样本',updatedAt:new Date().toISOString()
  });
  return true;
 }
};
