/* Clean baseline metadata only — live counts are fetched dynamically from /api/system/catalog & /api/status. */
globalThis.SyncedCatalog = {
  version: '2026.12.09.11',
  currentRepo: {
    name: 'solo-content-workspace',
    branch: 'codex/ip-workbench-prototype'
  },
  codeRepos: [
    {
      id: 'repo-solo-content-workspace',
      category: 'code',
      name: 'solo-content-workspace',
      visibility: '核心线上源码',
      defaultBranch: 'codex/ip-workbench-prototype',
      localPath: '/Users/linzhihao/Desktop/codex/solo-content-workspace',
      url: 'https://github.com/lnzhihao/solo-content-workspace',
      description: '个人助理工作台与 Cloudflare Worker 源码'
    },
    {
      id: 'repo-local-herness',
      category: 'code',
      name: 'herness & video-1to1-iteration-engine',
      visibility: '本机规则与产线技能仓',
      defaultBranch: 'local-ssot',
      localPath: '/Users/linzhihao/.gemini/config/skills',
      url: '',
      description: '统一全场景执行基线、用户偏好红线、60FPS 渲染与质检脚本'
    }
  ],
  contentRepos: [],
  apiBaselineReports: []
};
