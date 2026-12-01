function setupQuotaEntry(storeReports) {
  const area = document.querySelector('#quota-entry');
  const opener = document.querySelector('#quota-new');
  const number = (label,key,step='any',min='0') =>
    '<label>'+label+'<input type="number" name="'+key+'" step="'+step+'" '+(min ? 'min="'+min+'"' : '')+'></label>';
  area.innerHTML = '<form><fieldset><legend>账单记录</legend><div class="quota-fields">'+
    '<label>服务商<input name="provider" required maxlength="40" list="quota-names" placeholder="选择或输入服务商"></label><datalist id="quota-names"></datalist>'+
    '<label>账单币种<select name="currency"><option>CNY</option><option>USD</option></select></label>'+
    number('剩余金额','balance','any','')+number('期间消耗','spent')+number('计费调用次数','calls','1')+
    '<label>统计范围<input name="period" required maxlength="140" placeholder="如 12 月 1 日至 12 月 7 日，全账户"></label>'+
    '<label>核账时间（北京时间）<input name="asOf" type="datetime-local" step="1" required></label>'+
    '<label>账单来源<input name="source" required maxlength="260" placeholder="如服务商控制台月账单"></label></div></fieldset>'+
    '<div class="quota-model-entries"></div><button class="secondary" type="button" data-add>添加模型明细</button>'+
    '<p class="quota-scope">金额使用账单原币种。没有回传的数据可留空。</p><div class="quota-actions"><button class="primary">保存账单</button><button class="secondary" type="button" data-cancel>收起</button></div><p role="status" class="quota-entry-msg"></p></form>';
  const form = area.querySelector('form'), entries = area.querySelector('.quota-model-entries');
  const msg = area.querySelector('.quota-entry-msg');
  const toggle = show => {
    area.hidden = !show;
    opener.setAttribute('aria-expanded',String(show));
    if (show) form.elements.provider.focus(); else opener.focus();
  };
  opener.setAttribute('aria-controls','quota-entry');
  opener.setAttribute('aria-expanded','false');
  opener.onclick = () => {
    if (!form.elements.asOf.value) form.elements.asOf.value = new Date(Date.now()+8*3600000).toISOString().slice(0,19);
    toggle(area.hidden);
  };
  form.querySelector('[data-cancel]').onclick = () => toggle(false);
  form.querySelector('[data-add]').onclick = () => {
    const row = document.createElement('fieldset');
    row.innerHTML = '<legend>模型明细</legend><div class="quota-fields"><label>模型名称<input required name="model" maxlength="150"></label>'+
      number('模型消耗','cost')+number('模型调用次数','modelCalls','1')+number('输入 Token','input','1')+number('输出 Token','output','1')+
      number('输入缓存命中 Token','cacheHit','1')+number('输入缓存未命中 Token','cacheMiss','1')+
      '</div><button type="button" class="secondary">移除这条明细</button>';
    row.querySelector('button').onclick = () => row.remove();
    entries.append(row);
    row.querySelector('input').focus();
  };
  const value = el => el.value === '' ? null : Number(el.value);
  form.onsubmit = event => {
    event.preventDefault();
    try {
      const fields=form.elements, provider=fields.provider.value.trim();
      const models=Array.from(entries.children, row=>{
        const v = key=>value(row.querySelector('[name="'+key+'"]'));
        const name=row.querySelector('[name="model"]').value.trim();
        const model={name,cost:v('cost'),calls:v('modelCalls'),input:v('input'),output:v('output'),cacheHit:v('cacheHit'),cacheMiss:v('cacheMiss')};
        if(Object.entries(model).every(([key,val])=>key==='name'||val===null)) throw Error('请为模型填写至少一项费用或用量');
        return model;
      });
      const balance=value(fields.balance), spent=value(fields.spent), calls=value(fields.calls);
      if (balance===null && spent===null && calls===null && !models.length) throw Error('请填写余额、消耗或模型用量');
      const added=storeReports([{provider,asOf:new Date(fields.asOf.value+'+08:00').toISOString(),period:fields.period.value.trim(),source:fields.source.value.trim(),currency:fields.currency.value,balance,spent,calls,models,endpoints:[],details:[]}]);
      if(!added) throw Error('该服务商、币种和核账时间已有记录，请核对时间');
      form.reset();entries.replaceChildren();msg.textContent='';toggle(false);
      document.querySelector('#quota-message').textContent='已保存 '+provider+' 的核账记录';
    } catch(error) {msg.textContent=error.message;}
  };
}
