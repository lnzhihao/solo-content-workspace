(() => {
  const providers = {
    'TikHub': { url: 'https://xhs-board.jennie.im/', title: '数据看板' },
    '万有引擎': { url: 'https://everyinfra.com/app#usage', title: '万有引擎用量' },
    DeepSeek: { url: 'https://platform.deepseek.com/usage', title: 'DeepSeek 开放平台' }
  };
  const recordType = 'API 核账';
  const root = document.querySelector('#apis');
  const ledger = document.createElement('section');
  ledger.className = 'panel quota-panel';
  ledger.innerHTML = '<header class="quota-head"><h2>额度与消耗</h2><button class="secondary" id="quota-import">导入核账记录</button></header><input hidden type="file" id="quota-file" accept="application/json,.json"><div id="quota-providers"></div><p id="quota-message" role="status"></p>';
  root.prepend(ledger);
  const money = (value, currency) => value === null ? '待核实' : new Intl.NumberFormat('en-US', {style: 'currency', currency, currencyDisplay: 'narrowSymbol', minimumFractionDigits: 2, maximumFractionDigits: 8}).format(value);
  const count = value => value === null ? '待核实' : value.toLocaleString('zh-CN');
  const short = (v, size) => typeof v === 'string' && v.trim().length > 0 && v.length <= size;
  const numeric = v => v === null || (Number.isFinite(v) && v >= 0);
  const integer = v => v === null || (Number.isSafeInteger(v) && v >= 0);
  const stamp = d => new Date(d).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false });
  const field = (label, value) => '<div><dt>'+esc(label)+'</dt><dd>'+esc(value)+'</dd></div>';

  const currencyOf = row => row.currency ?? (row.provider === 'DeepSeek' ? null : 'USD');
  function validModels(rows) {
    return Array.isArray(rows) && rows.length <= 100 && rows.every(x =>
      x && short(x.name,150) && numeric(x.cost) &&
      ['input','output','cacheHit','cacheMiss'].every(k => integer(x[k])));
  }
  function valid(row) {
    return row && Object.hasOwn(providers,row.provider) && short(row.asOf,40) &&
      /^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d\d:\d\d)$/.test(row.asOf) && Number.isFinite(Date.parse(row.asOf)) &&
      ['CNY','USD'].includes(currencyOf(row)) &&
      (row.models === undefined || validModels(row.models)) &&
      short(row.period,140) && short(row.source,260) && (row.balance === null || Number.isFinite(row.balance)) && numeric(row.spent) && integer(row.calls) &&
      Array.isArray(row.details) && row.details.length <= 32 && row.details.every(x=>x && short(x.label,60) && short(x.value,200)) &&
      Array.isArray(row.endpoints) && row.endpoints.length <= 100 && row.endpoints.every(x=>x && short(x.name,150) && integer(x.calls) && numeric(x.cost) && integer(x.items));
  }
  function content(row) {
    const currency = currencyOf(row);
    const amount = value => money(value,currency);
    const returned = row.endpoints.some(x=>x.items !== null);
    const table = row.endpoints.length ? '<div class="quota-scroll"><table class="api-table"><caption>按接口统计</caption><thead><tr><th>接口</th><th>计费调用</th>'+(returned?'<th>返回条数</th>':'')+'<th>消耗（'+currency+'）</th></tr></thead><tbody>'+
      row.endpoints.map(x=>'<tr><td><code>'+esc(x.name)+'</code></td><td>'+count(x.calls)+'</td>'+(returned?'<td>'+count(x.items)+'</td>':'')+'<td>'+amount(x.cost)+'</td></tr>').join('')+'</tbody></table></div>' : '';
    const models = row.models || [];
    const columns = [['input','输入 Token'],['cacheHit','缓存命中'],['cacheMiss','缓存未命中'],['output','输出 Token']];
    const visible = columns.filter(([key]) => models.some(model => model[key] !== null));
    const modelTable = models.length ? '<div class="quota-scroll"><table class="api-table"><caption>按模型统计</caption><thead><tr><th>模型</th>'+
      visible.map(([,label])=>'<th>'+label+'</th>').join('')+'<th>费用（'+currency+'）</th></tr></thead><tbody>'+
      models.map(m=>'<tr><td>'+esc(m.name)+'</td>'+visible.map(([key])=>'<td>'+count(m[key])+'</td>').join('')+'<td>'+amount(m.cost)+'</td></tr>').join('')+'</tbody></table></div>' : '';
    return '<p class="quota-scope">'+esc(row.period)+' · 核账于 '+esc(stamp(row.asOf))+'（北京时间）</p><dl class="quota-kpis">'+field('账户余额（'+currency+'）',amount(row.balance))+field('期间消耗（'+currency+'）',amount(row.spent))+field('计费调用',count(row.calls))+'</dl>'+table+modelTable+
      '<dl class="quota-extra">'+row.details.map(x=>field(x.label,x.value)).join('')+'</dl><p class="quota-scope">来源 · '+esc(row.source)+'</p>';
  }
  function render() {
    const list = document.querySelector('#quota-providers');
    list.replaceChildren();
    for (const [provider, source] of Object.entries(providers)) {
      const rows = state.resources.filter(r=>r.type===recordType && r.report?.provider===provider && valid(r.report)).map(r=>r.report).sort((a,b)=>Date.parse(b.asOf)-Date.parse(a.asOf));
      const section = document.createElement('section');
      section.className = 'quota-provider';
      section.innerHTML = '<header class="quota-head"><h3>'+esc(provider)+'</h3><a target="_blank" rel="noopener noreferrer" href="'+source.url+'">'+source.title+' ↗</a></header>';
      if (rows.length > 1) {
        const select = document.createElement('select');
        select.setAttribute('aria-label',provider+' 核账历史');
        rows.forEach((row,i)=>select.add(new Option(stamp(row.asOf)+' · '+currencyOf(row)+' · '+row.period,i)));
        section.append(select);
        select.onchange = () => { body.innerHTML = content(rows[select.selectedIndex]); };
      }
      const body = document.createElement('div');
      body.innerHTML = rows.length ? content(rows[0]) : '<p class="quota-scope">当前工作区还没有这家服务商的核账记录。</p>';
      section.append(body);
      list.append(section);
    }
  }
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
      const existing = new Set(state.resources.map(x=>x.id));
      const additions = [];
      for (const row of batch.records) {
        const currency = currencyOf(row);
        const bucket = row.provider === 'DeepSeek' ? row.provider+'/'+currency : row.provider;
        const id = 'quota/'+bucket+'/'+new Date(row.asOf).toISOString();
        if (existing.has(id)) continue;
        const {provider,asOf,period,source,balance,spent,calls} = row;
        const details = row.details.map(({label,value})=>({label,value}));
        const models = (row.models || []).map(({name,input,output,cacheHit,cacheMiss,cost})=>({name,input,output,cacheHit,cacheMiss,cost}));
        const endpoints = row.endpoints.map(({name,calls,items,cost})=>({name,calls,items,cost}));
        additions.push({id,type:recordType,name:provider,updatedAt:asOf,report:{provider,asOf,period,source,balance,spent,calls,details,endpoints,currency,models}});
        existing.add(id);
      }
      if (additions.length) {state.resources.push(...additions);save();render();}
      message.textContent = additions.length ? '已导入 '+additions.length+' 条核账记录' : '相同时间的记录已存在';
    } catch (error) {message.textContent = '导入失败。'+error.message;}
    input.value = '';
  };
  document.addEventListener('workspace-loaded', render);
  render();
})();
