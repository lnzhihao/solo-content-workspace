/* Shared with Node tests; no persistence or network side effects. */
globalThis.HandoffTools = {
  find(rows, projects, {query='', projectId=''}={}) {
    const names=new Map(projects.map(p=>[p.id,p.name]));
    const needle=query.trim().toLocaleLowerCase();
    return rows.filter(row=>(!projectId||row.projectId===projectId)&&(!needle||[names.get(row.projectId),...Object.values(row)].join(' ').toLocaleLowerCase().includes(needle)))
      .slice().sort((a,b)=>((Date.parse(b.updatedAt||b.createdAt)||0)-(Date.parse(a.updatedAt||a.createdAt)||0))||a.id.localeCompare(b.id));
  },
  markdown(row,projects) {
    const fields={goal:'目标与原问题',solution:'当前进度与方案',nextSteps:'下一步',openIssues:'未解决',principles:'决策依据',tradeoffs:'实现取舍',modules:'改动模块',version:'提交 / PR / 部署版本',tests:'测试证据',api:'接口与调用状态',minutes:'决策记录',source:'来源'};
    return `# ${row.title}\n\n项目: ${projects.find(p=>p.id===row.projectId)?.name||row.projectId}\n项目 ID: ${row.projectId}\n记录 ID: ${row.id}\n更新时间: ${row.updatedAt||row.createdAt||'未记录'}\n\n`+Object.entries(fields).map(([key,label])=>`## ${label}\n\n${row[key]||'待补充'}\n`).join('\n');
  }
};
