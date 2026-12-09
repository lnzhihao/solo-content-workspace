globalThis.MatrixBoard = (() => {
  const initialCardCount = 12;
  const observations = MatrixSamples.flatMap(batch => batch.items.map(item => ({
    ...item, platform:batch.platform, batchId:batch.id, observedAt:item.observedAt||batch.observedAt, sampleSource:batch.id.startsWith('xhs-assistant')?'小红书站内检索':'万有引擎样本',
  })));
  const batchNames = new Map(MatrixSamples.map(batch => [batch.id,batch.label]));
  const dates = new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'});
  const metric = new Intl.NumberFormat('zh-CN');
  const formatDate = value => value && Number.isFinite(Date.parse(value)) ? dates.format(Date.parse(value)) : '未知';
  const formatMetric = value => Number.isSafeInteger(value) && value >= 0 ? metric.format(value) : '未知';

  function profileUrl(row) {
    if (!row.authorId) return '';
    const host = row.platform === '抖音' ? 'https://www.douyin.com/user/' : 'https://www.xiaohongshu.com/user/profile/';
    return host + encodeURIComponent(row.authorId);
  }

  function materialCard(row) {
    const authorship = esc(row.platform + ' · ' + (row.author || '账号未知'));
    const dates = esc(formatDate(row.postedAt));
    const thumbHtml = MaterialFrameIds.has(row.id)
      ? '<a class="matrix-thumb" href="'+esc(row.url)+'" target="_blank" rel="noopener noreferrer"><img loading="lazy" decoding="async" src="/ip/frames/'+encodeURIComponent(row.id)+'.webp" alt="'+esc(row.title)+'"><span>'+(row.platform==='小红书'?'原作封面':'原作截帧')+'</span></a>'
      : '<a class="matrix-thumb" href="'+esc(row.url)+'" target="_blank" rel="noopener noreferrer"><div class="matrix-thumb-fallback"><strong>'+esc(row.platform)+'</strong><span>'+esc(row.author || '爆款样本')+'</span></div><span>待补封面</span></a>';
    return [
      '<article class="matrix-card">',
      thumbHtml,
      '<div class="matrix-card-body"><small class="matrix-source">'+authorship+' · '+dates+'</small>',
      '<h4 class="row-title">' + esc(row.title || row.text || '未命名作品') + '</h4>',
      '<div class="matrix-metrics">' +
        [ ['赞',row.likes],['评',row.comments],['藏',row.favorites] ]
          .map(([label,value]) => '<span>' + label + ' ' + formatMetric(value) + '</span>').join('') + '</div>',
      '<div class="row-actions"><a class="secondary" href="' + esc(row.url) + '" target="_blank" rel="noopener noreferrer">看原作</a>',
      '<button type="button" class="primary" data-send-processing="'+esc(row.batchId+':'+row.id)+'">送入待加工库</button></div></div></article>',
    ].join('');
  }

  function mountMaterials(target) {
    const panel = document.createElement('section');
    panel.className = 'panel';
    panel.id = 'matrix-samples';
    const batches = MatrixSamples.map(batch => '<option value="' + esc(batch.id) + '">' + esc(batch.label) + '</option>').join('');
    const coverage = MatrixCore.coverage(observations);
    panel.innerHTML = [
      '<p id="matrix-coverage">已核对账号 ' + coverage.accounts + ' / 100 · 已确认视频 ' + coverage.videos + ' / 2,000</p>',
      '<details class="matrix-method"><summary>统计口径</summary><p>共 ' + coverage.works + ' 条去重作品，其中 ' + coverage.unverifiedMedia + ' 条尚未核对媒体类型。账号按平台与账号 ID 统计；视频按平台与作品 ID 去重，以明确的视频类型或时长为准。</p></details>',
      '<div class="matrix-filters"><label>平台<select id="matrix-platform"><option value="all">全部平台</option><option>抖音</option><option>小红书</option></select></label>',
      '<label>样本批次<select id="matrix-batch"><option value="all">全部批次</option>' + batches + '</select></label>',
      '<label>搜索作品或账号<input id="matrix-query" type="search" placeholder="例如：虾薯哩"></label></div>',
      '<details class="matrix-method"><summary>按账号筛选</summary><div id="matrix-accounts" class="matrix-accounts"></div></details>',
      '<p id="matrix-count" aria-live="polite"></p>',
      '<div id="matrix-results" class="matrix-cards"></div>',
      '<button type="button" class="secondary matrix-more" id="matrix-more" hidden>查看更多作品</button>',
      '<details class="matrix-method"><summary>样本口径与来源</summary><p>关键词批次按点赞排序，虾薯哩账号页包含置顶作品。小红书原作可能需要重新获取访问令牌。带货销量与转化尚未核实。</p></details>',
    ].join('');
    target.append(panel);
    let account = 'all';
    let limit = initialCardCount;
    let results = [];
    const more = $('#matrix-more');

    function updateCards() {
      $('#matrix-count').textContent = '共 ' + results.length + ' 条去重作品，当前显示 ' + Math.min(results.length,limit) + ' 条';
      $('#matrix-results').innerHTML = results.slice(0,limit).map(materialCard).join('') || '<div class="empty">没有符合条件的样本</div>';
      more.hidden = results.length <= limit;
    }

    function updateSelection() {
      const filtered = MatrixCore.dedupe(MatrixCore.filter(observations,{
        platform:$('#matrix-platform').value,batch:$('#matrix-batch').value,query:$('#matrix-query').value,
      }));
      const groups = MatrixCore.accounts(filtered);
      if (account !== 'all' && !groups.some(group => group.key === account)) account = 'all';
      const accountChoices = [{key:'all',name:'全部素材',count:filtered.length}, ...groups];
      $('#matrix-accounts').innerHTML = accountChoices.map(group => {
        const label = [group.platform,group.name,group.count].filter(value => value !== undefined).join(' · ');
        return '<button type="button" class="secondary" aria-pressed="' + (account === group.key) + '" data-matrix-account="' + esc(group.key) + '">' + esc(label) + '</button>';
      }).join('');
      results = account === 'all' ? filtered : filtered.filter(row => MatrixCore.accountKey(row) === account);
      limit = initialCardCount;
      updateCards();
    }

    for (const field of ['#matrix-platform','#matrix-batch','#matrix-query']) {
      $(field).addEventListener(field === '#matrix-query' ? 'input' : 'change',updateSelection);
    }
    panel.addEventListener('click',event => {
      const button = event.target.closest('button');
      if (!button) return;
      if (button === more) {
        limit += initialCardCount;
        updateCards();
        return;
      }
      if (button.dataset.matrixAccount) {
        account = button.dataset.matrixAccount;
        updateSelection();
        const selected = [...$('#matrix-accounts').children].find(item => item.dataset.matrixAccount === account);
        selected?.focus({preventScroll:true});
        selected?.scrollIntoView({block:'nearest'});
        return;
      }
      if (button.dataset.useSample) {
        const row=results.find(r=>r.batchId+':'+r.id===button.dataset.useSample);
        if(row) document.dispatchEvent(new CustomEvent('compose-with-source',{detail:{sourceUrl:row.url,sourceTitle:row.title||row.text||'对标作品',sourcePlatform:row.platform}}));
        return;
      }
      if (button.dataset.sendProcessing) {
        const row = results.find(r => r.batchId + ':' + r.id === button.dataset.sendProcessing);
        if (row && globalThis.ProcessingCenter?.enqueueFromCapture) {
          const sourceCoverUrl = MaterialFrameIds.has(row.id)
            ? '/ip/frames/' + encodeURIComponent(row.id) + '.webp'
            : '';
          void globalThis.ProcessingCenter.enqueueFromCapture({
            title: row.title || row.text || '爆款复刻视频',
            sourceUrl: row.url,
            sourceCoverUrl,
            sourceLikes: Number.isSafeInteger(row.likes) && row.likes >= 0 ? row.likes : null,
            sourcePlatform: row.platform,
            sourceAuthor: row.author || '',
            stepNote: '来自爆款素材榜'
          }, { autoStart: false });
        }
        return;
      }
      const item = results.find(row => row.batchId + ':' + row.id === button.dataset.saveSample);
      if (!item) return;
      if (!MatrixCore.saveReference(state.referencePosts,item)) return toast('作品资料中已有该来源');
      save();
      renderReferences();
      toast('作品资料已保存');
    });
    updateSelection();
  }

function createPilot(){const pilotPanel=document.createElement('section');pilotPanel.className='panel';pilotPanel.innerHTML=`<div class="panel-head"><div><h2>原创样片 · 阿橘以為開飯</h2><p>14.6 秒竖版字幕样片，无配音；尚未发布。</p></div></div><div class="pilot-layout"><video controls preload="metadata" playsinline src="/ip/pilot.mp4" aria-label="阿橘以為開飯原创样片"></video><div><div class="notice">验证顺序：原创选题 → 脚本和分镜 → 字幕样片 → 待手机分发 → 待回填真实数据。设备和平台发布尚未接通。</div><h3>脚本与分镜</h3><p>阿橘听见开罐声，以为开饭；冲入厨房后发现主人打开的是玉米罐头，只好假装路过并拖走空碗。</p><p>0–3.3 秒：蹲守厨房；3.3–6.5 秒：冲入厨房；6.5–10.4 秒：主人揭晓；10.4–14.6 秒：阿橘假装路过。</p><a class="secondary" href="/ip/pilot.srt" download>下载字幕 SRT</a></div></div>`;return pilotPanel;}

  return {mountMaterials,createPilot};
})();
