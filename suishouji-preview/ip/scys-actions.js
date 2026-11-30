/* Pure source-to-action contract shared by UI and regression tests. */
globalThis.ScysActions = {
  brief(record) {
    return ['生财方法实施任务：'+(record.method||record.title),'来源：'+record.title,record.url,
      '原文日期：'+record.publishedAt+'；实际检索：'+record.retrievedAt,'批次：'+record.batch,
      '目标模块：'+record.targetModule,'Skill：'+record.skill,'证据状态：'+record.evidenceState,
      '方法：'+record.evidence,'改进与验收：'+record.action,'当前验证：'+record.validation].join('\n');
  },
  todo(notes,record,now) {
    const noteId='scys-todo-'+record.id;
    if(notes.some(note=>note.id===noteId))return notes;
    return [{id:noteId,text:this.brief(record),kind:'待办',tags:['生财蒸馏',record.batch],createdAt:now,updatedAt:now},...notes];
  }
};
