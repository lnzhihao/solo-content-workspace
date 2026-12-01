// The calling model selects an ordered route from the same catalogue as the UI.
function assistantProtocol(skills, agents) {
  const entries = new Map([...skills, ...agents].map(item => [item.code, item]));
  const tool = {
    name: 'personal_assistant',
    description: '个人助理。根据用户目标自动选择以下一项或多项，按执行顺序给出 codes。收到指南后在当前对话中执行，有材料缺口时询问用户。\n' +
      [...entries.values()].map(item => item.code + ' · ' + item.name + ' · ' + item.summary).join('\n'),
    inputSchema: {type:'object', additionalProperties:false, required:['codes'], properties:{
      codes:{type:'array', minItems:1, maxItems:entries.size, uniqueItems:true, items:{type:'string', enum:[...entries.keys()]}}
    }},
    annotations:{readOnlyHint:true, openWorldHint:false}
  };
  const versions = ['2025-11-25','2025-06-18','2025-03-26','2024-11-05'];
  return function respond(msg) {
    const reply = {jsonrpc:'2.0', id:msg?.id ?? null};
    const error = (code,message) => ({...reply,error:{code,message}});
    const result = value => ({...reply,result:value});
    if (msg?.jsonrpc !== '2.0' || typeof msg.method !== 'string') return error(-32600,'Invalid Request');
    if (msg.id === undefined) return null;
    if (msg.method === 'initialize') {
      const requested = msg.params?.protocolVersion;
      return result({protocolVersion:versions.includes(requested) ? requested : versions[0], capabilities:{tools:{}},
        serverInfo:{name:'personal-assistant',version:'1.0.0'},instructions:'按当前用户目标组合工作流和技能。只传代码，材料在当前对话处理。'});
    }
    if (msg.method === 'ping') return result({});
    if (msg.method === 'tools/list') return result({tools:[tool]});
    if (msg.method !== 'tools/call') return error(-32601,'Method not found');
    if (msg.params?.name !== tool.name) return error(-32602,'Unknown tool');
    const args = msg.params.arguments;
    const codes = args?.codes;
    if (Object.keys(args || {}).length !== 1 || !Array.isArray(codes) || !codes.length ||
      codes.length !== new Set(codes).size || codes.some(code => !entries.has(code))) return error(-32602,'请选择目录中有效且不重复的技能或工作流。');
    const guide = codes.map(code => {
      const entry = entries.get(code);
      const linked = (entry.links || []).map(link => ({when:link.use, skill:entries.get(link.code)}));
      return {task:entry, relatedSkills:linked};
    });
    return result({content:[{type:'text',text:'按顺序执行选中的任务，依据当前用户提供的材料调整示例。如材料不足，先询问缺项。关联技能按所注明的场景使用。需要第三方授权的能力由当前客户端提供。\n' + JSON.stringify(guide,null,2)}]});
  };
}
