// Server-side adapters. Secrets are supplied by the runtime, never by a browser.
const EVERYINFRA_URL = 'https://api.everyinfra.com/api/v1/social';
const BAILIAN_URL = 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions';

export class ProviderError extends Error {
  constructor(code, message, status = 0) { super(message); this.name = 'ProviderError'; this.code = code; this.status = status; }
}
function requireSecret(value, label) {
  if (typeof value !== 'string' || !value.trim()) throw new ProviderError('NOT_CONFIGURED', `${label}尚未配置`);
  return value.trim();
}
async function requestJson(url, key, payload, fetcher) {
  let response;
  try {
    response = await fetcher(url, {method:'POST',headers:{'Authorization':`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(30000)});
  } catch { throw new ProviderError('NETWORK_ERROR', '服务请求失败，请检查网络后重试'); }
  if (!response.ok) throw new ProviderError('UPSTREAM_ERROR', `服务返回 HTTP ${response.status}，请检查授权与额度`, response.status);
  try { return await response.json(); } catch { throw new ProviderError('INVALID_RESPONSE', '服务返回了无法解析的数据'); }
}

/** Fetches a single page; repeated requests and their charges are explicit. */
export async function fetchDouyinPosts({apiKey, userId, pageToken, fetcher = fetch}) {
  const key = requireSecret(apiKey, '万有引擎');
  if (typeof userId !== 'string' || !userId.trim() || userId.length > 500) throw new ProviderError('INVALID_INPUT', '请输入有效的抖音用户 ID 或主页链接');
  const value = userId.trim();
  let validUser = /^MS4w[A-Za-z0-9_-]+$/.test(value);
  try { const u=new URL(value);validUser=u.protocol==='https:' && ['www.douyin.com','douyin.com'].includes(u.hostname) && /^\/user\/MS4w[A-Za-z0-9_-]+\/?$/.test(u.pathname); } catch { /* user ID rather than URL */ }
  if (!validUser) throw new ProviderError('INVALID_INPUT', '请使用抖音主页链接或以 MS4w 开头的 secUid，昵称无法查询');
  if (pageToken != null && (typeof pageToken !== 'string' || pageToken.length > 1000)) throw new ProviderError('INVALID_INPUT', '翻页参数无效');
  const params = {user_id: value};
  if (pageToken != null) params.page_token = pageToken;
  return requestJson(EVERYINFRA_URL, key, {platform:'douyin',action:'user_posts',params}, fetcher);
}

/** Only usable from a trusted backend; caller owns authentication and rate limits. */
export async function generateScript({apiKey, model = 'qwen3.7-plus', prompt, fetcher = fetch}) {
  const key = requireSecret(apiKey, '阿里云百炼');
  if (typeof model !== 'string' || !/^[a-zA-Z0-9_.-]{1,80}$/.test(model)) throw new ProviderError('INVALID_INPUT', '模型名称无效');
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 12000) throw new ProviderError('INVALID_INPUT', '请输入不超过 12000 字的内容要求');
  const result = await requestJson(BAILIAN_URL, key, {model,messages:[{role:'system',content:'你是粤语短剧编辑。请基于用户给出的材料写原创剧情；缺失的参考信息不要编成已核实事实。'},{role:'user',content:prompt.trim()}]}, fetcher);
  const content = result?.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) throw new ProviderError('INVALID_RESPONSE', '模型没有返回可用文本');
  return {content,model:typeof result.model === 'string' ? result.model : model,usage:result.usage ?? null};
}
