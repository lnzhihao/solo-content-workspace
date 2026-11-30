import {createHash} from 'node:crypto';

const groups=['accounts','drafts','jobs','resources','notes','projects','projectItems','handoffs','referencePosts'];
const fail=()=>{throw new Error('INVALID_SNAPSHOT');};
const text=(x,max=12000)=>typeof x==='string' && x.length<=max;
export function inspectSnapshot(raw) {
  if(typeof raw!=='string'||Buffer.byteLength(raw,'utf8')>2000000)fail();
  let data;try{data=JSON.parse(raw);}catch{fail();}
  if(!data || typeof data!=='object'||Array.isArray(data))fail();
  if(data.notes===undefined)data.notes=[];
  for(const name of ['projects','projectItems','handoffs','referencePosts'])if(data[name]===undefined)data[name]=[];
  const keys=Object.keys(data);if(keys.some(k=>!groups.includes(k)))fail();
  if(groups.some(g=>!Array.isArray(data[g])||data[g].length>5000))fail();
  for(const group of groups){const ids=new Set();for(const row of data[group]){if(!row||typeof row!=='object'||Array.isArray(row)||!text(row.id,100)||!row.id||ids.has(row.id))fail();ids.add(row.id);}}
  if(data.accounts.some(a=>!text(a.name,200)||!a.name.trim()||!text(a.platform,80)||!a.platform.trim()))fail();
  if(data.drafts.some(d=>!text(d.content)||!text(d.topic,500)||!d.topic.trim()||!(d.accountId==null||text(d.accountId,100))))fail();
  if(data.resources.some(r=>!text(r.name,200)||!r.name.trim())||data.notes.some(n=>!text(n.text,10000)||!n.text.trim()))fail();
  const accounts=new Set(data.accounts.map(a=>a.id)),drafts=new Map(data.drafts.map(d=>[d.id,d]));
  if(data.drafts.some(d=>d.accountId!=null&&!accounts.has(d.accountId)))fail();
  if(data.jobs.some(j=>!text(j.accountId,100)||!text(j.draftId,100)||!text(j.time,100)||!accounts.has(j.accountId)||!drafts.has(j.draftId)||drafts.get(j.draftId).accountId!==j.accountId||(j.status!=null&&j.status!=='blocked')||j.remoteId||j.remotePostId||j.remoteUrl||j.externalId))fail();
  const projects=new Set(data.projects.map(x=>x.id));
  if(data.projects.some(x=>!text(x.name,200)||!x.name.trim())||data.projectItems.some(x=>!projects.has(x.projectId)||!text(x.label,200)||!text(x.value,10000))||data.handoffs.some(x=>!projects.has(x.projectId)||!text(x.title,200)))fail();
  if(data.referencePosts.some(x=>!text(x.title,200)||!x.title.trim()||!text(x.sourceUrl,1000)||!/^https?:\/\//i.test(x.sourceUrl)||['likes','comments','shares'].some(k=>x[k]!==null&&(!Number.isSafeInteger(x[k])||x[k]<0))))fail();
  return {data,digest:createHash('sha256').update(raw,'utf8').digest('hex'),counts:Object.fromEntries(groups.map(g=>[g,data[g].length]))};
}
export function hashSource(sourceId){return createHash('sha256').update(sourceId,'utf8').digest('hex');}
