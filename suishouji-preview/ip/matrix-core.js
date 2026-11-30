const matrixAccountKey = row => [row.platform,row.authorId || row.author || 'unknown'].join(':');
globalThis.MatrixCore={
 accountKey: matrixAccountKey,
 filter(rows,{platform='all',batch='all',query=''}={}){const term=String(query).trim().toLocaleLowerCase();return rows.filter(r=>(platform==='all'||r.platform===platform)&&(batch==='all'||r.batchId===batch)&&[r.title,r.text,r.author].some(v=>String(v||'').toLocaleLowerCase().includes(term)));},
 dedupe(rows){const byId=new Map();for(const row of rows){const key=`${row.platform}:${row.id}`,existing=byId.get(key);if(!existing){byId.set(key,{...row,batches:[row.batchId]});continue;}const batches=[...new Set([...existing.batches,row.batchId])];if((row.observedAt||'')>(existing.observedAt||''))byId.set(key,{...row,batches});else existing.batches=batches;}return [...byId.values()];},
 accounts(rows){const groups=new Map();for(const row of rows){const key=matrixAccountKey(row);if(!groups.has(key))groups.set(key,{key,name:row.author||'未知账号',platform:row.platform,authorId:row.authorId||'',count:0});groups.get(key).count++;}return [...groups.values()].sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name,'zh-CN'));},
 saveReference(rows,r){if(!r?.url||rows.some(x=>x.sourceUrl===r.url))return false;rows.push({id:crypto.randomUUID(),sourceUrl:r.url,title:r.title||r.text||'未命名作品',platform:r.platform,account:r.author||'',likes:r.likes??null,comments:r.comments??null,shares:r.shares??null,favorites:r.favorites??null,source:r.sampleSource||'万有引擎样本',observedAt:r.observedAt,updatedAt:new Date().toISOString()});return true;}
};
