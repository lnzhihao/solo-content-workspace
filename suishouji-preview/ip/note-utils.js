globalThis.NoteSearch={
 parseTags(value){return [...new Set(String(value||'').split(/[\s,，、#]+/u).map(x=>x.trim()).filter(Boolean))].slice(0,20);},
 findNotes(rows,query){const term=String(query||'').trim().toLocaleLowerCase();return rows.filter(row=>[row.text,row.kind,...(Array.isArray(row.tags)?row.tags:[])].some(value=>String(value||'').toLocaleLowerCase().includes(term)));},
 selectNotes(rows,{query='',kind='',tag='',sort='newest'}={}){
  const time=row=>{const value=Date.parse((sort==='oldest'?row.createdAt||row.updatedAt:row.updatedAt||row.createdAt)||'');return Number.isFinite(value)?value:0;};
  return this.findNotes(rows,query).filter(row=>(!kind||(row.kind||'灵感')===kind)&&(!tag||(Array.isArray(row.tags)&&row.tags.includes(tag)))).sort((a,b)=>sort==='oldest'?time(a)-time(b):time(b)-time(a));
 },
 tagCounts(rows){const counts=new Map();for(const row of rows)for(const tag of new Set(Array.isArray(row.tags)?row.tags:[]))if(typeof tag==='string'&&tag)counts.set(tag,(counts.get(tag)||0)+1);return [...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'zh-CN'));}
};
