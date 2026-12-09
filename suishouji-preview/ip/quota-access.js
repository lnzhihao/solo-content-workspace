/* Provider examples contain environment references only. Workspace exports never receive credentials. */
function setupQuotaAccess(ledger) {
  const guides = new Map([
    ['蝉镜数字人', { env: 'CHANJING_ACCESS_TOKEN', title: '查询蝉豆余额与数字人合成', url: 'https://open-api.chanjing.cc/open/v1/user_duration', docs: 'https://open-api.chanjing.cc/', note: '推荐通过已挂载的 MCP Server（chanjing: get_user_duration / create_video / consume_detail）直接调用，无需手传密钥。' }],
    ['万有引擎', { env: 'EVERYINFRA_API_KEY', title: '读取抖音用户的一页作品', url: 'https://api.everyinfra.com/api/v1/social', docs: 'https://everyinfra.com/douyin-api', note: '已挂载 everyinfra MCP（12 工具），支持先调 everyinfra_get_account 查余额再调 everyinfra_call_api；将 YOUR_SEC_UID 换为目标账号 secUid。', body: {platform:'douyin',action:'user_posts',params:{user_id:'YOUR_SEC_UID'}} }],
    ['AI 订阅与本机 Token', { env: 'OPENTOKEN_CACHE', title: '导出 Antigravity / Codex 本机 Token 消耗', cli: 'node /Users/linzhihao/Desktop/codex/solo-content-workspace/scripts/export-opentoken-usage.mjs', docs: 'https://one.google.com/settings', note: '读取 ~/.opentoken/cache 统计近 7 天 / 30 天用量，不消耗云端接口费用。' }],
    ['Google Gemini API', { env: 'GEMINI_API_KEY', title: '调用 Gemini 2.5 Pro / Flash Image 生成脚本或关键帧', url: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent', docs: 'https://ai.google.dev/gemini-api/docs', note: '使用 x-goog-api-key 请求头传递 GEMINI_API_KEY，用于 1:1 逐镜脚本与关键帧生成预检。', body: {contents:[{parts:[{text:'请返回一句测试确认'}]}]} }],
    ['Google Flow / Veo 3.1', { env: 'GOOGLE_AI_ULTRA', title: '通过 Ego Lite 打开 Flow 图生视频', cli: 'ego-browser open "https://labs.google/fx/tools/flow"', docs: 'https://labs.google/fx/tools/flow', note: '使用 Google AI Ultra 订阅额度（Veo 3.1 Fast · Frames to Video · 9:16 竖屏），通过 Ego Lite Profile 4（西沙）执行。' }],
    ['MiniMax 开放平台', { env: 'MINIMAX_API_KEY', title: '使用沉稳磁性男声 male-qn-jingying-jingpin 合成配音', url: 'https://api.minimaxi.com/v1/t2a_v2', docs: 'https://platform.minimaxi.com/docs/api-reference/speech-t2a-http', note: '默认使用 speech-2.8-turbo + 沉稳男声（已停用女声与 xisha_ip_20261208），文本中 hiCreator 写为「Hi Creator」。', body: {model:'speech-2.8-turbo',text:'Hi Creator 让海外达人建联效率翻倍。',voice_setting:{voice_id:'male-qn-jingying-jingpin',speed:1.12}} }],
    ['Google Drive API', { env: 'GDRIVE_OAUTH', title: '上传成片至 suishouji-内容预览（20 TB）', cli: 'node /Users/linzhihao/Desktop/codex/solo-content-workspace/scripts/upload-preview-gdrive.mjs', docs: 'https://drive.google.com/drive/folders/1ltcdd4og1PctipggHrzv5RxlTThfjbzi', note: '复用 Google AI Ultra 20 TB 存储，不占用 Cloudflare D1；内置 403 限流退避重试。' }],
    ['飞书 OpenAPI', { env: 'LARK_CLI_USER', title: '使用 lark-cli --as user 同步 Bitable / 留存表', cli: 'lark-cli auth status && lark-cli base +record-list --as user --app-token GWj3bk1hfa5gRTslHjecCTEwnpc', docs: 'https://open.feishu.cn/document/home/index', note: '应用 cli_aa30bdbd2fb81d05（水军工作）43 项 User Scopes 全部授权通过；成片仅在内容预览定版后再同步飞书。' }],
    ['Cloudflare Workers + D1', { env: 'CLOUDFLARE_API_TOKEN', title: '构建并验证线上 Worker 与 D1 索引', cli: 'node scripts/sync-workspace-catalog.mjs --build && node --test tests/*.test.mjs', docs: 'https://developers.cloudflare.com/workers/', note: 'Worker: solo-content-workspace · D1: solo-content-workspace-data（媒体二进制全迁 Drive，D1 媒体 0 B）。' }],
    ['LibTV', { env: 'LIBTV_PLUGIN', title: 'LibTV 低成本 480p 视频生成（先报积分再确认）', cli: '先查报价并向用户确认「模型 + 方式 + 时长 + 条数 + 预计总积分」', docs: 'https://libtv.ai/', note: '硬闸门：分辨率全选 480p，首选首个 6 折模型，试片用 star-video2.5-draft。' }],
    ['TikHub', { env: 'TIKHUB_API_KEY', title: '查询账户信息（备用采集）', url: 'https://api.tikhub.io/api/v1/tikhub/user/get_user_info', docs: 'https://docs.tikhub.io/' }],
    ['DeepSeek', { env: 'DEEPSEEK_API_KEY', title: '查询账户余额', url: 'https://api.deepseek.com/user/balance', docs: 'https://api-docs.deepseek.com/api/get-user-balance' }],
    ['通义千问（百炼）', { env: 'DASHSCOPE_API_KEY', title: '生成一句回复（备用文本/粤语语音）', url: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions', docs: 'https://help.aliyun.com/zh/model-studio/openai-compatible', note: '示例使用北京地域。运行时按模型用量计费。', body: {model:'qwen-plus',messages:[{role:'user',content:'请只回复「你好」。'}]} }]
  ]);
  const dialog = document.createElement('dialog');
  dialog.className = 'quota-access';
  dialog.setAttribute('aria-labelledby','access-title');
  dialog.innerHTML = `
    <header><h2 id="access-title"></h2><button type="button" class="secondary" data-close>关闭</button></header>
    <section><h3>API 密钥</h3>
      <label data-key-label>服务商签发的密钥<input data-key type="password" autocomplete="off" spellcheck="false" autocapitalize="none"></label>
      <label data-pass-label hidden>本机解锁口令<input data-pass type="password" autocomplete="off"></label>
      <p data-key-hint></p>
      <div class="quota-actions">
        <button type="button" class="secondary" data-copy-key>复制密钥</button>
        <button type="button" class="secondary" data-store>加密保存在本机</button>
        <button type="button" class="secondary" data-unlock hidden>解锁密钥</button>
        <button type="button" class="secondary" data-forget hidden>移除本机密钥</button>
      </div>
    </section>
    <section><h3>基础调用</h3><p data-intro></p><details><summary>设置环境变量（macOS · zsh）</summary><pre data-setup tabindex="0"></pre></details><pre tabindex="0"><code></code></pre>
      <div class="quota-actions"><button type="button" class="primary" data-copy-code>复制调用示例</button><button type="button" class="secondary" data-copy-task>复制给 Codex</button><a target="_blank" rel="noopener noreferrer">官方文档 ↗</a></div>
    </section><p data-feedback role="status"></p><label data-manual hidden>手动复制<textarea rows="4" readonly></textarea></label>`;
  ledger.append(dialog);
  const el = selector => dialog.querySelector(selector);
  const key = el('[data-key]'), pass = el('[data-pass]'), message = el('[data-feedback]');
  const sessionKeys = new Map();
  const bytes = new TextEncoder();
  const encode = buffer => btoa(String.fromCharCode(...new Uint8Array(buffer)));
  const decode = str => Uint8Array.from(atob(str), ch => ch.charCodeAt(0));
  let provider, guide, locked, preparingSave, command, working = false;

  function storageKey() { return 'assistant.provider-key.v1.' + guide.env; }
  function saved() { try { return localStorage.getItem(storageKey()); } catch { return null; } }
  async function derive(password, salt) {
    const base = await crypto.subtle.importKey('raw',bytes.encode(password),'PBKDF2',false,['deriveKey']);
    return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  }
  function controls() {
    el('[data-key-label]').hidden = locked;
    el('[data-pass-label]').hidden = !(locked || preparingSave);
    el('[data-unlock]').hidden = !locked;
    el('[data-store]').hidden = el('[data-copy-key]').hidden = locked;
    el('[data-copy-key]').disabled = !key.value.trim();
    el('[data-store]').disabled = !key.value.trim();
    el('[data-store]').textContent = preparingSave ? '确认加密保存' : '加密保存在本机';
    el('[data-forget]').hidden = !saved();
    el('[data-key-hint]').textContent = locked ? '输入保存时设置的口令，即可在这个浏览器复制密钥。' :
      preparingSave ? '设置至少 8 位的口令。下次在这个浏览器使用时，用它解锁。' :
      '直接粘贴的密钥仅在当前页面有效。需要下次使用时，可用口令加密保存在本机。';
  }
  function open(name) {
    provider = name; guide = guides.get(name); preparingSave = false;
    key.value = sessionKeys.get(name) || ''; pass.value = ''; message.textContent = '';
    locked = Boolean(saved() && !key.value);
    if (guide.cli) {
      command = guide.cli;
    } else {
      const lines = ["curl --fail-with-body -sS '" + guide.url + "'", '  -H "Authorization: Bearer ${' + guide.env + ':?请先设置环境变量}"'];
      if (guide.body) lines.push("  -H 'Content-Type: application/json'", "  --data '" + JSON.stringify(guide.body) + "'");
      command = lines.join(' ' + String.fromCharCode(92,10));
    }
    el('#access-title').textContent = name + ' · 密钥与调用';
    el('[data-intro]').textContent = guide.title + '。' + (guide.cli ? '' : '先在终端设置环境变量 ' + guide.env + '。') + (guide.note || '');
    el('[data-setup]').textContent = "read -rs '" + guide.env + "?粘贴 API 密钥并按回车：'\nexport " + guide.env + "\nprintf '\\n'";
    dialog.querySelector('details').open = false;
    el('code').textContent = command; el('a').href = guide.docs;
    controls(); dialog.showModal();
  }
  key.oninput = () => {
    sessionKeys.set(provider,key.value.trim()); controls();
    message.textContent = ''; el('[data-manual]').hidden = true; el('textarea').value = '';
  };
  async function copy(value, success) {
    const field = el('textarea'); el('[data-manual]').hidden = true; field.value = '';
    try { await navigator.clipboard.writeText(value); message.textContent = success; }
    catch {
      el('[data-manual]').hidden = false; field.value = value; field.focus(); field.select();
      message.textContent = '浏览器未允许自动复制，已选中文本，可使用系统复制。';
    }
  }
  el('[data-copy-key]').onclick = () => copy(key.value.trim(),'密钥已复制。');
  el('[data-copy-code]').onclick = () => copy(command,'调用示例已复制。');
  el('[data-copy-task]').onclick = () => copy('请帮我使用'+provider+'完成「'+guide.title+'」。从运行环境读取 '+guide.env+'，如果缺少密钥，请提示我在本机配置。请勿输出密钥。'+(guide.note||'')+'\n\n参考命令：\n'+command+'\n\n官方文档：'+guide.docs,'已复制，可以粘贴到 Codex 对话。');

  async function useVault(unlock) {
    if (working) return;
    if (!unlock && !preparingSave) { preparingSave = true; controls(); pass.focus(); return; }
    if (!pass.value || (!unlock && pass.value.length < 8)) { message.textContent = unlock ? '请输入解锁口令。' : '请设置至少 8 位的口令。'; pass.focus(); return; }
    working = true;
    dialog.querySelectorAll('button,input').forEach(node => node.disabled = true);
    try {
      if (unlock) {
        const record = JSON.parse(saved());
        const cipher = await derive(pass.value,decode(record.salt));
        const raw = await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(record.iv),additionalData:bytes.encode(guide.env)},cipher,decode(record.data));
        key.value = new TextDecoder().decode(raw); sessionKeys.set(provider,key.value); locked = false;
      } else {
        const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
        const cipher = await derive(pass.value,salt);
        const data = await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:bytes.encode(guide.env)},cipher,bytes.encode(key.value.trim()));
        localStorage.setItem(storageKey(),JSON.stringify({salt:encode(salt),iv:encode(iv),data:encode(data)}));
      }
      pass.value = ''; preparingSave = false; message.textContent = unlock ? '密钥已解锁。' : '密钥已加密保存在这个浏览器。';
    } catch { message.textContent = unlock ? '解锁失败，请核对口令或重新录入密钥。' : '本机加密保存失败，当前页面仍可复制密钥。'; }
    finally { working = false; dialog.querySelectorAll('button,input').forEach(node => node.disabled = false); controls(); }
  }
  el('[data-store]').onclick = () => useVault(false);
  el('[data-unlock]').onclick = () => useVault(true);
  el('[data-forget]').onclick = () => {
    if (!confirm('移除这个浏览器中保存的'+provider+'密钥？')) return;
    try { localStorage.removeItem(storageKey()); } catch { message.textContent = '移除失败，请检查浏览器存储权限。'; return; }
    sessionKeys.delete(provider); key.value = pass.value = el('textarea').value = ''; el('[data-manual]').hidden = true;
    preparingSave = locked = false; controls(); message.textContent = '已移除本机密钥。';
  };
  el('[data-close]').onclick = () => dialog.close();
  dialog.oncancel = event => { if (working) event.preventDefault(); };
  dialog.onclose = () => { key.value = pass.value = el('textarea').value = ''; el('[data-manual]').hidden = true; };
  ledger.addEventListener('click',event => {
    const button = event.target.closest('[data-quota-access]');
    if (button && guides.has(button.dataset.quotaAccess)) open(button.dataset.quotaAccess);
  });
  return name => guides.has(name) ? '<button class="quota-access-link" type="button" data-quota-access="'+esc(name)+'" aria-haspopup="dialog" aria-label="'+esc(name)+' 密钥与调用">密钥与调用</button>' : '';
}
