globalThis.NoteSearch={
 parseTags(value){return [...new Set(String(value||'').split(/[\s,，、#]+/u).map(x=>x.trim()).filter(Boolean))].slice(0,20);},
 findNotes(rows,query){const term=String(query||'').trim().toLocaleLowerCase();return rows.filter(row=>[row.text,row.kind,...(Array.isArray(row.tags)?row.tags:[])].some(value=>String(value||'').toLocaleLowerCase().includes(term)));}
};
