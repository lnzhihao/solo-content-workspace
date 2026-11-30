/* Public, original research plan. No member articles have been retrieved. */
window.ScysResearch = {
  openInitially: new URL(location.href).searchParams.get('dataTab') === 'scys',
  batch: 'SCYS-20261201-01', checkedAt: '2026-12-01',
  window: '2026-11-01 至 2026-12-01；补查近 90 天，按原文日期排序',
  authorization: '本机 Codex 已完成 OAuth，已验证只读检索。此预览提供批次整理与方法验证，完整四主题研究以已发布的来源条目为准。',
  loops: [
    {topic:'assistant',module:'抓取看板',skill:'dashboard-distillation / v1',improvement:'把生财原文链接作为方法来源，再给方法挂接一个真实对标账号和至少五条作品；未知指标不填零。',acceptance:'同一作品重复录入不增加数量；可从方法找到账号、作品及原文；对缺失指标保持未知；导出后能核对样本和来源。',validation:'未执行：尚无已授权的生财原文。以上为本地产品验收设计。'},
    {topic:'workflow',module:'内容生成 · 个人 IP 草稿',skill:'dashboard-distillation / v1',improvement:'从已读方法记录来源卡，补入个人经历、表达习惯与原创冲突，保存可编辑草稿并关联原方法。',acceptance:'选择一个已读来源→生成可编辑草稿→人工改一段→保存并重读；来源链接保留，个人差异可见，不复制会员正文；尚未接通的模型清楚标注。',validation:'未执行：须先获得真实来源，再由生成模块跑一条完整草稿。'}
  ],
  topics: [
    {id:'assistant',name:'整体个人助手看板',queries:['个人助手 看板','一人公司 工作台','个人知识管理 自动化'],action:'用一条真实内容串联来源、脚本、成片、排期与结果，记录每步证据和失败恢复方式。'},
    {id:'video',name:'最新 AI 视频看板',queries:['AI 视频 工作流','视频 看板','短视频 批量制作'],action:'对比同一素材的成片质量、耗时与成本，记录可复现参数和人工修改。'},
    {id:'workflow',name:'最新 AI 生成工作流',queries:['AI 生成 工作流','智能体 自动化','多模态 内容生产'],action:'拆成输入、处理、输出、验收与重试步骤；先小样验证，再考虑自动执行。'},
    {id:'usage',name:'最新 AI 用法与功能',queries:['AI 新功能','AI 用法 实战','模型 功能 更新'],action:'给每个新功能配一条真实任务、前置条件和适用边界，用官方资料二次核对。'}
  ]
};
