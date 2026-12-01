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
    const profile = profileUrl(row);
    const authorship = esc(row.platform + ' · ' + (row.author || '账号未知'));
    const dates = esc('发布 ' + formatDate(row.postedAt) + ' · 采样 ' + formatDate(row.observedAt));
    const profileLink = profile ? '<a class="secondary" href="' + esc(profile) + '" target="_blank" rel="noopener noreferrer">账号主页</a>' : '';
    return [
      '<article class="matrix-card">'+(MaterialFrameIds.has(row.id)?'<a class="matrix-thumb" href="'+esc(row.url)+'" target="_blank" rel="noopener noreferrer"><img loading="lazy" decoding="async" src="/ip/frames/'+encodeURIComponent(row.id)+'.webp" alt="'+esc(row.title)+'"><span>'+(row.platform==='小红书'?'原作封面':'原作截帧')+'</span></a>':'')+'<div class="matrix-card-body"><small class="matrix-source">'+authorship+(MaterialFrameIds.has(row.id)?'':' · 封面待补')+'</small>',
      '<h4 class="row-title">' + esc(row.title || row.text || '未命名作品') + '</h4>',
      '<small>' + dates + '</small>',
      '<small>' + esc(row.batches.map(id => batchNames.get(id) || id).join(' · ')) + '</small>',
      '<div class="matrix-metrics">' +
        [ ['赞',row.likes],['评',row.comments],['分享',row.shares],['藏',row.favorites] ]
          .map(([label,value]) => '<span>' + label + ' ' + formatMetric(value) + '</span>').join('') + '</div>',
      '<div class="row-actions"><a class="secondary" href="' + esc(row.url) + '" target="_blank" rel="noopener noreferrer">原作</a>',
      profileLink, '<button type="button" class="secondary" data-save-sample="' + esc(row.batchId+':'+row.id) + '">保存到作品资料</button>',
      '<button type="button" class="secondary" data-use-sample="'+esc(row.batchId+':'+row.id)+'">用作选题</button></div></div></article>',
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
      const item = results.find(row => row.batchId + ':' + row.id === button.dataset.saveSample);
      if (!item) return;
      if (!MatrixCore.saveReference(state.referencePosts,item)) return toast('作品资料中已有该来源');
      save();
      renderReferences();
      toast('作品资料已保存');
    });
    updateSelection();
    const strategyPanel=document.createElement('section');strategyPanel.className='panel';strategyPanel.innerHTML=`<div class="panel-head"><div><h2>首批五个个人账号方向</h2><p>这是运营假设，尚无账号实测或成交数据。</p></div></div><div class="matrix-strategies"><article><h3>01 粤语街坊猫</h3><p>抖音：街坊冲突、对白和反转；小红书：角色日常合集与人物设定。</p></article><article><h3>02 猫咪职场剧</h3><p>抖音：面试与上下级矛盾；小红书：系列职场情境和可收藏台词。</p></article><article><h3>03 多角色家庭故事</h3><p>抖音：代际误会与情绪反转；小红书：连续人物关系和故事合集。</p></article><article><h3>04 AI 萌宠创作手记</h3><p>抖音：短片制作前后对照；小红书：分镜、工具和可复用步骤。</p></article><article><h3>05 宠物好物情景号</h3><p>先选真实商品并核实授权与体验；抖音测试情景分享，小红书测试使用说明。尚无成交证据。</p></article></div>`;target.append(strategyPanel);
  }

function createPilot(){const pilotPanel=document.createElement('section');pilotPanel.className='panel';pilotPanel.innerHTML=`<div class="panel-head"><div><h2>原创样片 · 阿橘以為開飯</h2><p>14.6 秒竖版字幕样片，无配音；尚未发布。</p></div></div><div class="pilot-layout"><video controls preload="metadata" playsinline src="/ip/pilot.mp4" aria-label="阿橘以為開飯原创样片"></video><div><div class="notice">验证顺序：原创选题 → 脚本和分镜 → 字幕样片 → 待手机分发 → 待回填真实数据。设备和平台发布尚未接通。</div><h3>脚本与分镜</h3><p>阿橘听见开罐声，以为开饭；冲入厨房后发现主人打开的是玉米罐头，只好假装路过并拖走空碗。</p><p>0–3.3 秒：蹲守厨房；3.3–6.5 秒：冲入厨房；6.5–10.4 秒：主人揭晓；10.4–14.6 秒：阿橘假装路过。</p><a class="secondary" href="/ip/pilot.srt" download>下载字幕 SRT</a></div></div>`;return pilotPanel;}

const workflowTemplates=[{name:'对标账号采样',tags:'抖音 小红书 采集 数据',prompt:'请先核对授权的数据来源及计费，从指定账号或关键词采集小样本，保留作品原链接、采样时间、点赞、评论、分享和收藏。区分置顶、缺失指标和点赞排序偏差；不要编造播放、成交或转化。'}, {name:'原创粤语剧情策划',tags:'粤语 剧情 猫咪 选题',prompt:'参考已确认的公开样本的冲突结构，为原创猫咪角色策划三个粤语生活短剧：写清人物关系、开场钩子、冲突升级、反转及普通话释义。不要照搬现有台词、角色形象或完整情节；粤语表达请人工校对。'}, {name:'单条短片制作清单',tags:'分镜 视频 字幕 样片',prompt:'围绕给定的原创脚本列出分镜、角色一致性、素材来源、画面与配音、字幕、导出规格和质检清单。逐项标记真实完成、待制作或失败，不能把模板内容说成已生成成片。'}, {name:'账号矩阵与分发准备',tags:'账号 抖音 小红书 发布',prompt:'为已授权账号整理平台、人设、内容版本、排期与发布前检查。没有平台授权或设备连接时明确标记待发布，不声称系统已完成发布；保留发布结果和人工回填入口。'}, {name:'版本交接记录',tags:'Codex 代码 API 交接',prompt:'请读取仓库 AGENTS.md 和最新 Codex 对话记录，写明本次目标、源码及 API 改动、测试证据、部署版本、未解决事项和下一步；把已完成、待配置与计划分开，不写密钥。'}];
function createWorkflows(){const skillsPanel=document.createElement('section');skillsPanel.className='panel';skillsPanel.innerHTML=`<div class="panel-head"><div><h2>Codex 任务模板</h2><a class="secondary" href="https://github.com/lnzhihao/solo-content-workspace/blob/codex/ip-workbench-prototype/.agents/skills/dashboard-distillation/SKILL.md" target="_blank" rel="noopener noreferrer">查看项目规范 ↗</a></div></div><label>搜索工作流<input id="workflow-search" type="search" placeholder="例如：粤语、发布、交接"></label><div id="workflow-list" class="list"></div>`;
function renderWorkflows(){const q=skillsPanel.querySelector('#workflow-search').value.trim().toLocaleLowerCase();const rows=workflowTemplates.map((x,i)=>({...x,index:i})).filter(x=>`${x.name} ${x.tags} ${x.prompt}`.toLocaleLowerCase().includes(q));skillsPanel.querySelector('#workflow-list').innerHTML=rows.map(x=>`<article class="row"><div><div class="row-title">${esc(x.name)}</div><small>${esc(x.tags)}</small><details class="workflow-prompt"><summary>任务文本</summary><p>${esc(x.prompt)}</p></details></div><button class="secondary" data-copy-workflow="${x.index}">复制工作流</button></article>`).join('')||'<div class="empty">没有符合条件的工作流</div>';}
skillsPanel.querySelector('#workflow-search').addEventListener('input',renderWorkflows);skillsPanel.addEventListener('click',async e=>{const index=e.target.dataset.copyWorkflow;if(index===undefined)return;try{await navigator.clipboard.writeText(workflowTemplates[Number(index)].prompt);toast('工作流已复制');}catch{e.target.closest('article').querySelector('.workflow-prompt').open=true;toast('请选中任务文本复制');}});renderWorkflows();

  return skillsPanel;
}

  return {mountMaterials,createPilot,createWorkflows};
})();
