globalThis.DraftEditing={
 clone(draft){return {...draft};},
 save(rows,draft){if(typeof draft?.content!=='string'||!draft.content.trim())throw Error('EMPTY_DRAFT');const current=rows.find(row=>row.id===draft.id);if(current)Object.assign(current,draft);else rows.unshift({...draft});}
};
