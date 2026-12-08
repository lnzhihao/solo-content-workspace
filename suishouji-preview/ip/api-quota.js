(() => {
  const providers = {
    '蝉镜数字人': { url: 'https://open-api.chanjing.cc/', title: '蝉镜开放平台' },
    '万有引擎': { url: 'https://everyinfra.com/app#usage', title: '万有引擎用量' },
    'AI 订阅与本机 Token': { url: 'https://one.google.com/settings', title: 'Ultra / Codex / Grok' },
    'Google Gemini API': { url: 'https://aistudio.google.com/', title: 'Google AI Studio' },
    'Google Flow / Veo 3.1': { url: 'https://labs.google/fx/tools/flow', title: 'Google Flow 工作台' },
    'MiniMax 开放平台': { url: 'https://platform.minimaxi.com/', title: 'MiniMax 开放平台' },
    'Google Drive API': { url: 'https://drive.google.com/drive/folders/1ltcdd4og1PctipggHrzv5RxlTThfjbzi', title: 'Drive 内容预览目录' },
    '飞书 OpenAPI': { url: 'https://open.feishu.cn/app/cli_aa30bdbd2fb81d05/baseinfo', title: '飞书应用控制台' },
    'Cloudflare Workers + D1': { url: 'https://dash.cloudflare.com/', title: 'Cloudflare 控制台' },
    'LibTV': { url: 'https://libtv.ai/', title: 'LibTV 控制台' },
    'TikHub': { url: 'https://xhs-board.jennie.im/', title: '数据看板' },
    'DeepSeek': { url: 'https://platform.deepseek.com/usage', title: 'DeepSeek 开放平台' },
    '通义千问（百炼）': { url: 'https://bailian.console.aliyun.com/', title: '百炼控制台' }
  };
  const recordType = 'API 核账';
  const root = document.querySelector('#apis');
  const ledger = document.createElement('section');
  ledger.className = 'panel quota-panel';
  ledger.innerHTML = '<header class="quota-head"><h2>余额与消耗</h2><div class="quota-actions"><button class="primary" id="quota-new">登记账单</button><button class="secondary" id="quota-import">导入核账记录</button></div></header><input hidden type="file" id="quota-file" accept="application/json,.json"><div id="quota-entry" hidden></div><div id="quota-summary"></div><div id="quota-models"></div><div id="quota-providers"></div><p id="quota-message" role="status"></p>';
  root.prepend(ledger);
  const accessLink = setupQuotaAccess(ledger);
  const money = (value, currency) => value === null ? '待核实' : new Intl.NumberFormat('en-US', {style: 'currency', currency, currencyDisplay: 'narrowSymbol', minimumFractionDigits: 2, maximumFractionDigits: 8}).format(value);
  const count = value => value === null ? '待核实' : value.toLocaleString('zh-CN');
  const short = (v, size) => typeof v === 'string' && v.trim().length > 0 && v.length <= size;
  const numeric = v => v === null || (Number.isFinite(v) && v >= 0);
  const integer = v => v === null || (Number.isSafeInteger(v) && v >= 0);
  const stamp = d => new Date(d).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false });
  const field = (label, value) => '<div><dt>'+esc(label)+'</dt><dd>'+esc(value)+'</dd></div>';

  const currencyOf = row => row.currency ?? (['TikHub','万有引擎'].includes(row.provider) ? 'USD' : null);
  function validModels(rows) {
    return Array.isArray(rows) && rows.length <= 100 && rows.every(x =>
      x && short(x.name,150) && numeric(x.cost) && (x.calls === undefined || integer(x.calls)) &&
      ['input','output','cacheHit','cacheMiss'].every(k => integer(x[k])));
  }
  function valid(row) {
    return row && short(row.provider,40) && row.provider === row.provider.trim() && short(row.asOf,40) &&
      /^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d\d:\d\d)$/.test(row.asOf) && Number.isFinite(Date.parse(row.asOf)) &&
      ['CNY','USD'].includes(currencyOf(row)) &&
      (row.models === undefined || validModels(row.models)) &&
      short(row.period,140) && short(row.source,260) && (row.balance === null || Number.isFinite(row.balance)) && numeric(row.spent) && integer(row.calls) &&
      Array.isArray(row.details) && row.details.length <= 32 && row.details.every(x=>x && short(x.label,60) && short(x.value,200)) &&
      Array.isArray(row.endpoints) && row.endpoints.length <= 100 && row.endpoints.every(x=>x && short(x.name,150) && integer(x.calls) && numeric(x.cost) && integer(x.items));
  }
  function content(row) {
    const currency = currencyOf(row);
    const unit = row.unitLabel || currency;
    const amount = value => (value !== null && row.unitLabel && row.unitLabel !== currency) ? count(value) + ' ' + row.unitLabel : money(value,currency);
    const returned = row.endpoints.some(x=>x.items !== null);
    const table = row.endpoints.length ? '<div class="quota-scroll"><table class="api-table"><caption>按接口统计</caption><thead><tr><th>接口</th><th>计费调用</th>'+(returned?'<th>返回条数</th>':'')+'<th>消耗（'+esc(unit)+'）</th></tr></thead><tbody>'+
      row.endpoints.map(x=>'<tr><td><code>'+esc(x.name)+'</code></td><td>'+count(x.calls)+'</td>'+(returned?'<td>'+count(x.items)+'</td>':'')+'<td>'+amount(x.cost)+'</td></tr>').join('')+'</tbody></table></div>' : '';
    const models = row.models || [];
    const columns = [['calls','调用次数'],['input','输入 Token'],['cacheHit','缓存命中'],['cacheMiss','缓存未命中'],['output','输出 Token']];
    const visible = columns.filter(([key]) => models.some(model => model[key] != null));
    const modelTable = models.length ? '<div class="quota-scroll"><table class="api-table"><caption>按模型统计</caption><thead><tr><th>模型</th>'+
      visible.map(([,label])=>'<th>'+label+'</th>').join('')+'<th>费用（'+esc(unit)+'）</th></tr></thead><tbody>'+
      models.map(m=>'<tr><td>'+esc(m.name)+'</td>'+visible.map(([key])=>'<td>'+count(m[key] ?? null)+'</td>').join('')+'<td>'+amount(m.cost)+'</td></tr>').join('')+'</tbody></table></div>' : '';
    const balText = row.balanceDisplay || amount(row.balance);
    const spentText = row.spentDisplay || amount(row.spent);
    return '<p class="quota-scope">'+esc(row.period)+' · 核账于 '+esc(stamp(row.asOf))+'（北京时间）</p><dl class="quota-kpis">'+field('账户余额 / 状态（'+unit+'）',balText)+field('期间消耗（'+unit+'）',spentText)+field('计费调用',count(row.calls))+'</dl>'+table+modelTable+
      '<dl class="quota-extra">'+row.details.map(x=>field(x.label,x.value)).join('')+'</dl><p class="quota-scope">来源 · '+esc(row.source)+'</p>';
  }
  function render() {
    const userReports = state.resources.filter(r=>r.type===recordType && valid(r.report)).map(r=>r.report);
    const baselineReports = (globalThis.SyncedCatalog?.apiBaselineReports || []).filter(valid);
    const reports = [...userReports, ...baselineReports]
      .sort((a,b)=>Date.parse(b.asOf)-Date.parse(a.asOf));
    const names = new Set([...Object.keys(providers),...reports.map(r=>r.provider)]);
    const summaries = [], models = [];
    const list = document.querySelector('#quota-providers');
    list.replaceChildren();
    for (const name of names) {
      const rows = reports.filter(r=>r.provider===name);
      const buckets = new Set(rows.map(currencyOf));
      if (!rows.length) summaries.push('<tr><th scope="row">'+esc(name)+accessLink(name)+'</th><td>—</td><td>待核账</td><td>待核账</td><td>—</td><td>—</td></tr>');
      for (const currency of buckets) {
        const group = rows.filter(r=>currencyOf(r)===currency);
        const latest = group[0];
        const balance = group.find(r=>r.balance!==null || r.balanceDisplay);
        const expense = group.find(r=>r.spent!==null || r.spentDisplay);
        const dated = (r,value,display) => {
          if (!r) return '待核账';
          const text = display || money(value, currency);
          return '<strong>'+esc(text)+'</strong><small>'+esc(stamp(r.asOf))+'</small>';
        };
        const unitCol = latest?.unitLabel || currency;
        const accessCol = latest?.accessKind || 'API';
        summaries.push('<tr><th scope="row">'+esc(name)+accessLink(name)+'</th><td>'+esc(accessCol)+'</td><td>'+dated(balance,balance?.balance,balance?.balanceDisplay)+'</td><td>'+dated(expense,expense?.spent,expense?.spentDisplay)+'</td><td>'+esc(unitCol)+'</td><td>'+esc(expense?.period ?? latest?.period ?? '—')+'</td></tr>');
        const latestModels = new Map();
        for (const snapshot of group) {
          for (const m of snapshot.models || []) {
            if (!latestModels.has(m.name)) latestModels.set(m.name,{m,snapshot});
          }
        }
        for (const {m,snapshot} of latestModels.values()) {
          const costText = m.cost === null ? '—' : (snapshot.unitLabel && snapshot.unitLabel !== currency ? count(m.cost)+' '+snapshot.unitLabel : money(m.cost,currency)+' '+currency);
          models.push('<tr><th scope="row">'+esc(m.name)+'</th><td>'+esc(name)+'</td><td>'+esc(costText)+'</td><td>'+count(m.calls??null)+'</td><td>'+count(m.input)+'</td><td>'+count(m.output)+'</td><td>'+esc(snapshot.period)+'<small>'+esc(stamp(snapshot.asOf))+'</small></td></tr>');
        }
      }
      const source = Object.hasOwn(providers,name) ? providers[name] : null;
      const section = document.createElement('details');
      section.className = 'quota-provider';
      section.innerHTML = '<summary>'+esc(name)+' · 核账明细</summary>'+(source ? '<a href="'+source.url+'" target="_blank" rel="noopener noreferrer">'+source.title+' ↗</a>' : '');
      const body = document.createElement('div');
      if (rows.length > 1) {
        const select = document.createElement('select');
        select.setAttribute('aria-label',name+' 核账历史');
        rows.forEach((r,i)=>select.add(new Option(stamp(r.asOf)+' · '+(r.unitLabel||currencyOf(r))+' · '+r.period,i)));
        select.onchange = () => { body.innerHTML = content(rows[select.selectedIndex]); };
        section.append(select);
      }
      body.innerHTML = rows.length ? content(rows[0]) : '<p class="quota-scope">尚无已核实的账单。</p>';
      section.append(body);
      list.append(section);
    }
    const table = (headers,rows) => '<div class="quota-scroll"><table class="api-table"><thead><tr>'+headers.map(h=>'<th scope="col">'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div>';
    document.querySelector('#quota-summary').innerHTML=table(['服务商','接入形态','剩余额度 / 状态','期间消耗','单位 / 币种','消耗统计范围'],summaries);
    document.querySelector('#quota-models').innerHTML=models.length ? '<h3>模型消耗对比</h3>'+table(['模型','服务商','消耗','调用次数','输入 Token','输出 Token','统计范围'],models) : '';
    const options = document.querySelector('#quota-names');
    if (options) options.replaceChildren(...Array.from(names,name=>new Option(name,name)));
  }
  function storeReports(records) {
    if(!records.every(valid)) throw Error('请核对账单字段和数值');
    const existing = new Set(state.resources.map(x=>x.id));
    const additions = [];
    for (const row of records) {
      const currency = currencyOf(row);
      const bucket = ['TikHub','万有引擎'].includes(row.provider) && currency === 'USD' ? row.provider : row.provider+'/'+currency;
      const id = 'quota/'+bucket+'/'+new Date(row.asOf).toISOString();
      if (existing.has(id)) continue;
      const {provider,asOf,period,source,balance,spent,calls} = row;
      const details = row.details.map(({label,value})=>({label,value}));
      const models = (row.models || []).map(({name,input,output,cacheHit,cacheMiss,cost,calls})=>({name,input,output,cacheHit,cacheMiss,cost,calls:calls??null}));
      const endpoints = row.endpoints.map(({name,calls,items,cost})=>({name,calls,items,cost}));
      additions.push({id,type:recordType,name:provider,updatedAt:asOf,report:{provider,asOf,period,source,balance,spent,calls,details,endpoints,currency,models}});
      existing.add(id);
    }
    if (additions.length) {state.resources.push(...additions);save();render();}
    return additions.length;
  }
  setupQuotaEntry(storeReports);
  const input = document.querySelector('#quota-file');
  document.querySelector('#quota-import').onclick = () => input.click();
  input.onchange = async () => {
    const file = input.files[0];
    if (!file) return;
    const message = document.querySelector('#quota-message');
    try {
      if (file.size > 200000) throw Error('记录文件过大');
      const batch = JSON.parse(await file.text());
      if (batch.format !== 'api-quota-v1' || !Array.isArray(batch.records) || !batch.records.length || batch.records.length > 30 || !batch.records.every(valid)) throw Error('请使用有效的 API 核账记录 JSON 文件');
      const added = storeReports(batch.records);
      message.textContent = added ? '已导入 '+added+' 条核账记录' : '相同时间的记录已存在';
    } catch (error) {message.textContent = '导入失败。'+error.message;}
    input.value = '';
  };
  document.addEventListener('workspace-loaded', render);
  render();
})();
