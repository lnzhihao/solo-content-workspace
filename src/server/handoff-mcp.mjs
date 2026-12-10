// 电脑交接 MCP（computer-handoff）：向公司或其他电脑暴露完整视频制作 Harness 与夜间跨机接手规范。
function handoffProtocol(bundle) {
  const modules = Array.isArray(bundle?.modules) ? bundle.modules : [];
  const byId = new Map(modules.map(m => [m.id, m]));
  const moduleIds = [...byId.keys()];

  const tools = [
    {
      name: 'handoff_get_overview',
      description: '获取电脑交接总览：夜间 1 号机关机后公司电脑 5 步接手 SOP、同时并发 3 个视频与排队铁律、核心制作红线、公司飞书交接文档直链与全部规范模块目录。',
      inputSchema: { type: 'object', additionalProperties: false, properties: {} },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    {
      name: 'handoff_list_modules',
      description: '列出全部视频制作与协同规范模块（id、标题、分类、摘要、字数）。',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          category: { type: 'string', description: '可选按分类筛选（core/feishu/video/design/cluster/engineering/cost）' },
        },
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    {
      name: 'handoff_read_module',
      description: '按模块 ID 读取完整规范原文。可传 module_ids 数组或单个 module_id。可用 ID：' + moduleIds.join(', '),
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          module_id: { type: 'string', enum: moduleIds },
          module_ids: {
            type: 'array',
            minItems: 1,
            maxItems: moduleIds.length || 1,
            uniqueItems: true,
            items: { type: 'string', enum: moduleIds },
          },
        },
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    {
      name: 'handoff_search_rules',
      description: '在全套视频制作 Harness 与跨机交接规则中按关键词搜索命中段落（例如：hiCreator、排队、BGM、男声、LibTV、封面、飞书）。',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['query'],
        properties: {
          query: { type: 'string', minLength: 1 },
          limit: { type: 'integer', minimum: 1, maximum: 30 },
        },
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
  ];

  const versions = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];

  function searchRules(query, limit = 10) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return [];
    const tokens = q.split(/\s+/).filter(Boolean);
    const hits = [];
    for (const mod of modules) {
      const lines = String(mod.content || '').split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        const lineLower = lines[i].toLowerCase();
        if (tokens.every(t => lineLower.includes(t))) {
          const start = Math.max(0, i - 1);
          const end = Math.min(lines.length, i + 3);
          hits.push({
            moduleId: mod.id,
            moduleTitle: mod.title,
            line: i + 1,
            snippet: lines.slice(start, end).join('\n').slice(0, 600),
          });
          i += 2;
          if (hits.length >= limit) return hits;
        }
      }
    }
    return hits;
  }

  return function respondHandoff(msg) {
    const reply = { jsonrpc: '2.0', id: msg?.id ?? null };
    const error = (code, message) => ({ ...reply, error: { code, message } });
    const result = value => ({ ...reply, result: value });

    if (msg?.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
      return error(-32600, 'Invalid Request');
    }
    if (msg.id === undefined) return null;

    if (msg.method === 'initialize') {
      const requested = msg.params?.protocolVersion;
      return result({
        protocolVersion: versions.includes(requested) ? requested : versions[0],
        capabilities: { tools: {}, resources: {} },
        serverInfo: {
          name: 'computer-handoff',
          title: '电脑交接 MCP',
          version: String(bundle?.version || '1.0.0'),
        },
        instructions:
          '这是电脑交接 MCP（computer-handoff）。开始接手视频制作、飞书巡检或看板修改前，请先调用 handoff_get_overview，再按需调用 handoff_read_module 或 handoff_search_rules 获取完整规范。同时并发上限严格为 3 个视频，超 3 一律排队中。',
      });
    }

    if (msg.method === 'ping') return result({});

    if (msg.method === 'tools/list') return result({ tools });

    if (msg.method === 'resources/list') {
      const resources = [
        {
          uri: 'handoff://overview',
          name: '夜间跨机交接总览与 3 并发红线',
          mimeType: 'text/markdown',
          description: '夜间 1 号机关机后公司电脑接手 5 步 SOP、飞书交接文档入口与核心红线。',
        },
        ...modules.map(m => ({
          uri: `handoff://module/${m.id}`,
          name: m.title,
          mimeType: 'text/markdown',
          description: m.summary,
        })),
      ];
      return result({ resources });
    }

    if (msg.method === 'resources/read') {
      const uri = String(msg.params?.uri || '').trim();
      if (uri === 'handoff://overview') {
        return result({
          contents: [{ uri, mimeType: 'text/markdown', text: String(bundle?.overview || '') }],
        });
      }
      if (uri.startsWith('handoff://module/')) {
        const modId = uri.slice('handoff://module/'.length);
        const mod = byId.get(modId);
        if (!mod) return error(-32602, `未知模块资源：${uri}`);
        return result({
          contents: [{ uri, mimeType: 'text/markdown', text: mod.content }],
        });
      }
      return error(-32602, `未知资源 URI：${uri}`);
    }

    if (msg.method !== 'tools/call') return error(-32601, 'Method not found');

    const toolName = msg.params?.name;
    const args = msg.params?.arguments || {};

    if (toolName === 'handoff_get_overview') {
      if (typeof args !== 'object' || Array.isArray(args) || Object.keys(args).length !== 0) {
        return error(-32602, 'handoff_get_overview 不接受额外参数');
      }
      return result({
        content: [{ type: 'text', text: String(bundle?.overview || '') }],
      });
    }

    if (toolName === 'handoff_list_modules') {
      if (typeof args !== 'object' || Array.isArray(args)) {
        return error(-32602, '参数格式错误');
      }
      const allowed = new Set(['category']);
      if (Object.keys(args).some(k => !allowed.has(k))) {
        return error(-32602, '存在未知参数');
      }
      const category = typeof args.category === 'string' ? args.category.trim() : '';
      const list = (category ? modules.filter(m => m.category === category) : modules).map(m => ({
        id: m.id,
        title: m.title,
        category: m.category,
        chars: m.chars,
        summary: m.summary,
      }));
      return result({
        content: [{ type: 'text', text: JSON.stringify({ concurrencyLimit: bundle?.meta?.concurrencyLimit || 3, feishuDocUrl: bundle?.meta?.feishuDocUrl || '', modules: list }, null, 2) }],
      });
    }

    if (toolName === 'handoff_read_module') {
      if (typeof args !== 'object' || Array.isArray(args)) {
        return error(-32602, '参数格式错误');
      }
      const allowed = new Set(['module_id', 'module_ids']);
      if (Object.keys(args).some(k => !allowed.has(k))) {
        return error(-32602, '存在未知参数');
      }
      const ids = [];
      if (typeof args.module_id === 'string' && args.module_id.trim()) {
        ids.push(args.module_id.trim());
      }
      if (Array.isArray(args.module_ids)) {
        for (const item of args.module_ids) {
          if (typeof item !== 'string' || !item.trim()) {
            return error(-32602, 'module_ids 必须是非空字符串数组');
          }
          ids.push(item.trim());
        }
      }
      if (!ids.length || ids.length !== new Set(ids).size || ids.some(id => !byId.has(id))) {
        return error(-32602, '请传入有效且不重复的 module_id / module_ids');
      }
      const sections = ids.map(id => {
        const mod = byId.get(id);
        return `# [${mod.id}] ${mod.title}\n\n${mod.content}`;
      });
      return result({
        content: [{ type: 'text', text: sections.join('\n\n========================================\n\n') }],
      });
    }

    if (toolName === 'handoff_search_rules') {
      if (typeof args !== 'object' || Array.isArray(args)) {
        return error(-32602, '参数格式错误');
      }
      const allowed = new Set(['query', 'limit']);
      if (Object.keys(args).some(k => !allowed.has(k))) {
        return error(-32602, '存在未知参数');
      }
      const query = typeof args.query === 'string' ? args.query.trim() : '';
      if (!query) return error(-32602, 'query 不能为空');
      const limit = args.limit === undefined ? 10 : Number(args.limit);
      if (!Number.isInteger(limit) || limit < 1 || limit > 30) {
        return error(-32602, 'limit 必须是 1..30 的整数');
      }
      const hits = searchRules(query, limit);
      return result({
        content: [{ type: 'text', text: JSON.stringify({ query, count: hits.length, hits }, null, 2) }],
      });
    }

    return error(-32602, `Unknown tool: ${toolName}`);
  };
}
