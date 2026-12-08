(() => {
  const PROJECT_RESOURCE_TYPE = '分步合成项目';
  const TOPIC_RESOURCE_TYPE = '内容选题排期';
  const PROJECTS_SEEDED_ID = 'studio-projects-seeded-v1';
  const TOPICS_SEEDED_ID = 'studio-topics-seeded-v1';
  const FEISHU_BITABLE_URL = 'https://superlinear.feishu.cn/base/GWj3bk1hfa5gRTslHjecCTEwnpc';
  const FEISHU_APP_TOKEN = 'GWj3bk1hfa5gRTslHjecCTEwnpc';
  const FEISHU_MASTER_DOC_URL = 'https://superlinear.feishu.cn/docx/Rzmpdz6JCocPkDxX3y5c2fP3nvc';
  const FEISHU_VIDEOS_DRIVE_URL = 'https://superlinear.feishu.cn/drive/folder/ApfHf1LvqlhZxtdN3qucUnLTnEf';

  const STATUS_STEPS = ['待分镜', '音轨就绪', '合成中', '质检通过', '已出片'];
  const ASPECT_RATIOS = ['9:16', '16:9'];
  const PORTRAIT_MODES = [
    { id: 'pip-bottom-right', label: '右下角数字人小窗' },
    { id: 'pip-top-right-circle', label: '右上角285px金边圆圈' },
    { id: 'host-cutaway', label: '真人主讲穿插' }
  ];
  const FACE_RATIOS = [
    { id: 'always-pip', label: '常驻小窗 (100%全程)' },
    { id: 'balanced', label: '均衡穿插 (28–45%)' },
    { id: 'bookend', label: '仅开头结尾露脸 (15%)' }
  ];
  const MOTION_SCHOOLS = [
    { id: 'nana-light', label: '@nana娜娜呀 浅色数据卡' },
    { id: 'xiaolin-dark', label: '@小Lin说 深色点阵' },
    { id: 'remotion-ranking', label: 'Remotion 数据榜单' }
  ];
  const VISUAL_STYLES = [
    {
      id: 'light-grid-card',
      name: '浅色微网格数据卡',
      desc: '极净浅白微网格舞台 + 顶部章节条 + 亮黄底黑字字幕',
      badge: '默认推荐 · L2 0积分',
      bg: '#f8fafc',
      cardBg: '#ffffff',
      textColor: '#0f172a',
      dark: false
    },
    {
      id: 'dark-dot-matrix',
      name: '@小Lin说 深色点阵',
      desc: '深邃点阵底板 + 手机实录边框 + 金边数字人圆窗',
      badge: '榜单拆解 · 高质感',
      bg: '#0f172a',
      cardBg: '#1e293b',
      textColor: '#f8fafc',
      dark: true
    },
    {
      id: 'remotion-chart-stage',
      name: 'Remotion 数据榜单舞台',
      desc: '结构化排名条形图 + 滚动 KPI 数字 + 对比红绿标',
      badge: '数据横评 · JSON驱动',
      bg: '#f1f5f9',
      cardBg: '#ffffff',
      textColor: '#111827',
      dark: false
    }
  ];
  const COLOR_PALETTES = [
    { id: 'tech-blue', name: '科技蓝 × 亮黄', colors: ['#2563EB', '#FDE047', '#0F172A'] },
    { id: 'brand-green', name: '工作台绿 × 亮黄', colors: ['#176334', '#FDE047', '#193226'] },
    { id: 'gold-night', name: '极夜黑 × 琥珀金', colors: ['#F59E0B', '#111827', '#F8FAFC'] },
    { id: 'coral-alert', name: '珊瑚红 × 纯白', colors: ['#E11D48', '#FDE047', '#1E293B'] },
    { id: 'indigo-clean', name: '靛紫 × 浅灰', colors: ['#4F46E5', '#E0E7FF', '#0F172A'] }
  ];
  const ELEMENT_OPTIONS = [
    {
      id: 'l2-motion-cards',
      label: '动态图解动画',
      layer: 'L2',
      layerTag: 'L2 HyperFrames 0积分',
      desc: '讲原理、对比、步骤与数据时自动生成，零视频生成积分'
    },
    {
      id: 'l2-ui-capture',
      label: '模拟 UI / 本地高倍录屏',
      layer: 'L2',
      layerTag: 'L2 Ego Lite',
      desc: '局部高倍放大 hiCreator 真实筛选界面，拒绝整屏小字'
    },
    {
      id: 'l1-flow-broll',
      label: 'AI 概念配图 / Flow B-roll',
      layer: 'L1',
      layerTag: 'L1 Google Flow Ultra 积分',
      desc: '前3秒强视觉炸点与抽象转场镜头，优先用 Ultra 月额度'
    },
    {
      id: 'l3-avatar-pip',
      label: '数字人小窗口播',
      layer: 'L3',
      layerTag: 'L3 xisha 白底素材 + 音色克隆',
      desc: '先验整条连贯音轨（Hi Creator分词），驱动右下/右上小窗'
    }
  ];
  const LAYER_TAGS = ['L1 Flow', 'L2 代码0积分', 'L3 数字人'];

  const DEFAULT_STUDIO_PROJECTS = [
    {
      id: 'TP-001',
      code: 'TP-001',
      title: '0经验面试海外达人营销，拿什么作品集稳过一面？',
      account: '主号 · 海外达人营销',
      ratioBucket: '50% 干货',
      slotLabel: '早场 12:00',
      aspect: '9:16',
      status: '已出片',
      durationLabel: '0:52',
      version: 4,
      portraitMode: 'pip-bottom-right',
      faceRatio: 'always-pip',
      motionSchool: 'nana-light',
      visualStyle: 'light-grid-card',
      paletteId: 'tech-blue',
      elements: ['l2-motion-cards', 'l2-ui-capture', 'l1-flow-broll', 'l3-avatar-pip'],
      globalNotes: '8-14字口播短句；brand 词按 Hi Creator 分词；单行亮黄底黑字字幕；主色 ≤3 色。',
      videoAssetUrl: '/ip/pilot.mp4',
      buildLogs: [
        { version: 4, status: '已出片', at: '2026-12-08T12:45:00+08:00', note: 'TP-001/11条批量成片已交付至飞书云盘 ApfHf1LvqlhZxtdN3qucUnLTnEf，在线总文档 Rzmpdz6JCocPkDxX3y5c2fP3nvc 已同步' },
        { version: 3, status: '质检通过', at: '2026-12-07T11:20:00+08:00', note: 'ffprobe 1080×1920 30fps 音画同步校验通过，无双字幕/孤字' }
      ],
      scenes: [
        {
          id: 'tp1-s1',
          label: '第1幕',
          title: '黄金钩子',
          duration: '3.0s',
          visualNote: '前3秒痛点反问 + 面试官拒绝红章动画',
          sentences: [
            { id: 'tp1-s1-1', time: '0.0s', text: '想做海外达人营销', highlight: '海外达人营销', layer: 'L3 数字人' },
            { id: 'tp1-s1-2', time: '1.4s', text: '没项目经验面试拿什么过？', highlight: '没项目经验', layer: 'L1 Flow' }
          ]
        },
        {
          id: 'tp1-s2',
          label: '第2幕',
          title: '痛点对比',
          duration: '7.0s',
          visualNote: '左右对比数据卡：空口表态 vs 真实案例作品集',
          sentences: [
            { id: 'tp1-s2-1', time: '3.0s', text: '空口说自己喜欢刷TikTok', highlight: '空口说', layer: 'L2 代码0积分' },
            { id: 'tp1-s2-2', time: '5.4s', text: '面试官一问数据就露馅', highlight: '一问数据就露馅', layer: 'L2 代码0积分' },
            { id: 'tp1-s2-3', time: '7.8s', text: '其实只要自己造一个真实案例', highlight: '造真实案例', layer: 'L3 数字人' }
          ]
        },
        {
          id: 'tp1-s3',
          label: '第3幕',
          title: '选品立项',
          duration: '8.0s',
          visualNote: '步骤卡 01：选喜欢品牌 + 家居香薰出海定位卡片',
          sentences: [
            { id: 'tp1-s3-1', time: '10.0s', text: '第一步选一个你喜欢的品牌', highlight: '选一个品牌', layer: 'L2 代码0积分' },
            { id: 'tp1-s3-2', time: '13.2s', text: '比如你想推家居香薰出海', highlight: '家居香薰', layer: 'L1 Flow' },
            { id: 'tp1-s3-3', time: '15.8s', text: '直接拆解它适合什么达人', highlight: '拆解达人', layer: 'L2 代码0积分' }
          ]
        },
        {
          id: 'tp1-s4',
          label: '第4幕',
          title: '工具实筛',
          duration: '12.0s',
          visualNote: 'Ego Lite 局部高倍录屏：Hi Creator 筛选家居+欧美宝妈受众',
          sentences: [
            { id: 'tp1-s4-1', time: '18.0s', text: '打开 Hi Creator 筛选垂直博主', highlight: 'Hi Creator', layer: 'L2 代码0积分' },
            { id: 'tp1-s4-2', time: '21.8s', text: '锁定欧美年轻宝妈受众画像', highlight: '欧美年轻宝妈', layer: 'L2 代码0积分' },
            { id: 'tp1-s4-3', time: '25.8s', text: '剔除评论区水分和异常涨粉', highlight: '剔除水分', layer: 'L2 代码0积分' }
          ]
        },
        {
          id: 'tp1-s5',
          label: '第5幕',
          title: '匹配验证',
          duration: '9.0s',
          visualNote: '双卡 100%/55% 焦点切换：受众年龄分布 + 互动率柱状图',
          sentences: [
            { id: 'tp1-s5-1', time: '30.0s', text: '点开受众报告看真实占比', highlight: '受众报告', layer: 'L2 代码0积分' },
            { id: 'tp1-s5-2', time: '33.5s', text: '内容调性是否贴合品牌调性', highlight: '内容调性', layer: 'L2 代码0积分' },
            { id: 'tp1-s5-3', time: '36.4s', text: '截下3组核心转化数据指标', highlight: '3组数据指标', layer: 'L2 代码0积分' }
          ]
        },
        {
          id: 'tp1-s6',
          label: '第6幕',
          title: '作品集成页',
          duration: '7.0s',
          visualNote: 'Notion/飞书文档结构卡片：推荐理由1/2/3 + 建联信模板',
          sentences: [
            { id: 'tp1-s6-1', time: '39.0s', text: '写清推荐理由一二三条', highlight: '推荐理由123', layer: 'L2 代码0积分' },
            { id: 'tp1-s6-2', time: '42.2s', text: '附上建联邮件模板直接交付', highlight: '建联邮件', layer: 'L2 代码0积分' }
          ]
        },
        {
          id: 'tp1-s7',
          label: '第7幕',
          title: '金句与CTA',
          duration: '6.0s',
          visualNote: '一页速通总结卡 + 评论区领取模板引导（小红书合规留评）',
          sentences: [
            { id: 'tp1-s7-1', time: '46.0s', text: '带方案面试直接降维打击', highlight: '降维打击', layer: 'L3 数字人' },
            { id: 'tp1-s7-2', time: '49.0s', text: '评论区领同款作品集模板', highlight: '领模板', layer: 'L3 数字人' }
          ]
        }
      ]
    },
    {
      id: 'TP-002',
      code: 'TP-002',
      title: '发300封建联信回复0？海外红人BD踩坑最多的3个假数据',
      account: '主号 · 海外达人营销',
      ratioBucket: '30% 热点',
      slotLabel: '晚场 19:00',
      aspect: '9:16',
      status: '音轨就绪',
      durationLabel: '0:54',
      version: 2,
      portraitMode: 'pip-top-right-circle',
      faceRatio: 'balanced',
      motionSchool: 'xiaolin-dark',
      visualStyle: 'dark-dot-matrix',
      paletteId: 'gold-night',
      elements: ['l2-motion-cards', 'l2-ui-capture', 'l1-flow-broll', 'l3-avatar-pip'],
      globalNotes: '反常识强数据钩子开场；重点拆解3个假指标；@小Lin说深色点阵 + 右上角金边圆窗。',
      videoAssetUrl: '/ip/pilot.mp4',
      buildLogs: [
        { version: 2, status: '音轨就绪', at: '2026-12-07T14:10:00+08:00', note: '整条连贯音轨已校验，停顿与品牌读音通过' }
      ],
      scenes: [
        {
          id: 'tp2-s1',
          label: '第1幕',
          title: '黄金钩子',
          duration: '3.0s',
          visualNote: '数字滚动 300 封 → 回复 0 红色警示弹跳',
          sentences: [
            { id: 'tp2-s1-1', time: '0.0s', text: '发300封建联信回复是0？', highlight: '回复是0', layer: 'L1 Flow' },
            { id: 'tp2-s1-2', time: '1.6s', text: '多半是你筛选踩了假数据', highlight: '踩了假数据', layer: 'L3 数字人' }
          ]
        },
        {
          id: 'tp2-s2',
          label: '第2幕',
          title: '踩坑现状',
          duration: '8.0s',
          visualNote: '传统表格群发流程红叉标注：只看粉丝数盲发',
          sentences: [
            { id: 'tp2-s2-1', time: '3.0s', text: '很多人找达人只看总粉丝', highlight: '只看总粉丝', layer: 'L2 代码0积分' },
            { id: 'tp2-s2-2', time: '6.2s', text: '发出去全部石沉大海', highlight: '石沉大海', layer: 'L2 代码0积分' }
          ]
        },
        {
          id: 'tp2-s3',
          label: '第3幕',
          title: '坑1:僵尸号',
          duration: '9.0s',
          visualNote: 'Ego Lite 放大展示：粉丝增长陡峰与互动断崖对比图',
          sentences: [
            { id: 'tp2-s3-1', time: '11.0s', text: '第一个坑是高粉低互动僵尸号', highlight: '僵尸号', layer: 'L2 代码0积分' },
            { id: 'tp2-s3-2', time: '15.2s', text: '十万粉点赞不到一百个', highlight: '点赞不到一百', layer: 'L2 代码0积分' }
          ]
        },
        {
          id: 'tp2-s4',
          label: '第4幕',
          title: '坑2:泛流量',
          duration: '10.0s',
          visualNote: '对比卡：娱乐爆款 vs 垂直带货真实转化率',
          sentences: [
            { id: 'tp2-s4-1', time: '20.0s', text: '第二个坑是泛娱乐虚高播放', highlight: '泛娱乐', layer: 'L2 代码0积分' },
            { id: 'tp2-s4-2', time: '24.8s', text: '流量再大根本没人买单', highlight: '没人买单', layer: 'L3 数字人' }
          ]
        },
        {
          id: 'tp2-s5',
          label: '第5幕',
          title: '坑3:受众错配',
          duration: '10.0s',
          visualNote: '地图热区与受众年龄饼图放大局部录屏',
          sentences: [
            { id: 'tp2-s5-1', time: '30.0s', text: '第三个坑是受众地区严重错配', highlight: '地区错配', layer: 'L2 代码0积分' },
            { id: 'tp2-s5-2', time: '34.6s', text: '卖欧美产品粉丝全在东南亚', highlight: '全在东南亚', layer: 'L2 代码0积分' }
          ]
        },
        {
          id: 'tp2-s6',
          label: '第6幕',
          title: '3步真验号',
          duration: '7.0s',
          visualNote: 'Hi Creator 3 项真指标绿勾依次点亮动画',
          sentences: [
            { id: 'tp2-s6-1', time: '40.0s', text: '用 Hi Creator 看近十条中位数', highlight: '近十条中位数', layer: 'L2 代码0积分' },
            { id: 'tp2-s6-2', time: '43.6s', text: '再核对真实受众国家占比', highlight: '受众国家占比', layer: 'L2 代码0积分' }
          ]
        },
        {
          id: 'tp2-s7',
          label: '第7幕',
          title: '金句与CTA',
          duration: '7.0s',
          visualNote: '结尾社交货币金句大字卡 + 评论区领筛号清单',
          sentences: [
            { id: 'tp2-s7-1', time: '47.0s', text: '筛对五十个胜过群发三千封', highlight: '筛对五十个', layer: 'L3 数字人' },
            { id: 'tp2-s7-2', time: '50.6s', text: '评论区扣1领验号核对表', highlight: '验号核对表', layer: 'L3 数字人' }
          ]
        }
      ]
    },
    {
      id: 'TP-003',
      code: 'TP-003',
      title: '一人公司如何用 L1/L2/L3 算力分层跑通月产60条视频？',
      account: '主号 · 创始人IP',
      ratioBucket: '20% IP',
      slotLabel: '晚场 19:00',
      aspect: '16:9',
      status: '合成中',
      durationLabel: '0:48',
      version: 1,
      portraitMode: 'pip-bottom-right',
      faceRatio: 'always-pip',
      motionSchool: 'remotion-ranking',
      visualStyle: 'remotion-chart-stage',
      paletteId: 'brand-green',
      elements: ['l2-motion-cards', 'l2-ui-capture', 'l3-avatar-pip'],
      globalNotes: '公开一人公司自动化产线架构：60%代码动效¥0成本，L1只用在黄金3秒。',
      videoAssetUrl: '/ip/pilot.mp4',
      buildLogs: [
        { version: 1, status: '合成中', at: '2026-12-07T15:00:00+08:00', note: 'Remotion 榜单主画面渲染中' }
      ],
      scenes: [
        {
          id: 'tp3-s1',
          label: '第1幕',
          title: '成本痛点',
          duration: '8.0s',
          visualNote: 'AI生成 ¥100/分钟 vs 3层分流 ¥0边际成本柱状图',
          sentences: [
            { id: 'tp3-s1-1', time: '0.0s', text: '全用AI生视频一分钟烧一百块', highlight: '烧一百块', layer: 'L1 Flow' },
            { id: 'tp3-s1-2', time: '3.8s', text: '日更两条根本扛不住', highlight: '扛不住', layer: 'L3 数字人' }
          ]
        },
        {
          id: 'tp3-s2',
          label: '第2幕',
          title: 'L1+L2组合',
          duration: '16.0s',
          visualNote: '三层算力漏斗结构图动画',
          sentences: [
            { id: 'tp3-s2-1', time: '8.0s', text: '前3秒用Flow做视觉炸点', highlight: '前3秒炸点', layer: 'L1 Flow' },
            { id: 'tp3-s2-2', time: '13.0s', text: '中间六成用代码动效零积分', highlight: '代码零积分', layer: 'L2 代码0积分' }
          ]
        },
        {
          id: 'tp3-s3',
          label: '第3幕',
          title: 'L3数字人底片',
          duration: '14.0s',
          visualNote: 'xisha 白底实拍音色绑定流程图',
          sentences: [
            { id: 'tp3-s3-1', time: '24.0s', text: '右下角放本人白底数字人小窗', highlight: '数字人小窗', layer: 'L3 数字人' },
            { id: 'tp3-s3-2', time: '30.5s', text: '一条音轨先验读音再对口型', highlight: '先验读音', layer: 'L3 数字人' }
          ]
        },
        {
          id: 'tp3-s4',
          label: '第4幕',
          title: '总结CTA',
          duration: '10.0s',
          visualNote: '月产60条总表 + 一鱼三吃分发面板展示',
          sentences: [
            { id: 'tp3-s4-1', time: '38.0s', text: '一个人也能跑出一条产线', highlight: '一人产线', layer: 'L2 代码0积分' },
            { id: 'tp3-s4-2', time: '43.0s', text: '想看这套架构点个收藏', highlight: '点个收藏', layer: 'L3 数字人' }
          ]
        }
      ]
    }
  ];

  const DEFAULT_TOPICS = [
    {
      id: 'topic-tp001',
      code: 'TP-001',
      date: '2026-12-08',
      slot: '早场 12:00',
      ratio: '50% 干货',
      title: '0经验面试海外达人营销，拿什么作品集稳过一面？',
      template: '@nana娜娜呀 浅色数据卡',
      hook: '想做海外达人营销，没项目经验面试拿什么过？其实只要自己造一个真实案例…',
      status: '质检通过',
      projectId: 'TP-001',
      feishuRow: '排期表 #01'
    },
    {
      id: 'topic-tp002',
      code: 'TP-002',
      date: '2026-12-08',
      slot: '晚场 19:00',
      ratio: '30% 热点',
      title: '发300封建联信回复0？海外红人BD踩坑最多的3个假数据',
      template: '@小Lin说 深色点阵',
      hook: '发300封建联信回复是0？多半是你筛选踩了这3个假数据…',
      status: '音轨就绪',
      projectId: 'TP-002',
      feishuRow: '排期表 #02'
    },
    {
      id: 'topic-tp003',
      code: 'TP-003',
      date: '2026-12-09',
      slot: '晚场 19:00',
      ratio: '20% IP',
      title: '一人公司如何用 L1/L2/L3 算力分层跑通月产60条视频？',
      template: 'Remotion 数据榜单',
      hook: '全用AI生视频一分钟烧100块？我是这样把单条边际成本压到接近零的…',
      status: '合成中',
      projectId: 'TP-003',
      feishuRow: '排期表 #03'
    },
    {
      id: 'topic-tp004',
      code: 'TP-004',
      date: '2026-12-09',
      slot: '早场 12:00',
      ratio: '50% 干货',
      title: '30秒用 Hi Creator 筛选欧美宝妈家居博主（避坑假粉实录）',
      template: '@nana娜娜呀 浅色数据卡',
      hook: '为什么你找的欧美达人带不动货？跟我实操一遍30秒筛选真受众…',
      status: '待分镜',
      projectId: '',
      feishuRow: '排期表 #04'
    },
    {
      id: 'topic-tp005',
      code: 'TP-005',
      date: '2026-12-10',
      slot: '晚场 19:00',
      ratio: '30% 热点',
      title: '2026 海外 TikTok Shop 达人佣金阶梯与 ROI 真实榜单',
      template: 'Remotion 数据榜单',
      hook: '同样给20%佣金，为什么美区腰部达人ROI反超头部3倍？看这组实测榜单…',
      status: '待分镜',
      projectId: '',
      feishuRow: '排期表 #05'
    },
    {
      id: 'topic-tp006',
      code: 'TP-006',
      date: '2026-12-11',
      slot: '晚场 19:00',
      ratio: '20% IP',
      title: '招聘海外达人营销实习生，我只看这1份品牌拆解文档',
      template: '@小Lin说 深色点阵',
      hook: '上周面了12个候选人，唯独这个0经验女生当场拿到了Offer，就因为这3页纸…',
      status: '已出片',
      projectId: '',
      feishuRow: '排期表 #06'
    }
  ];

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function normalizeSentence(raw, fallbackIndex = 0) {
    const s = raw && typeof raw === 'object' ? raw : {};
    return {
      id: typeof s.id === 'string' && s.id ? s.id : 'sent-' + (fallbackIndex + 1) + '-' + Math.random().toString(36).slice(2, 7),
      time: typeof s.time === 'string' && s.time.trim() ? s.time.trim() : `${(fallbackIndex * 3).toFixed(1)}s`,
      text: typeof s.text === 'string' ? s.text : '',
      highlight: typeof s.highlight === 'string' ? s.highlight : '',
      layer: LAYER_TAGS.includes(s.layer) ? s.layer : 'L2 代码0积分'
    };
  }

  function normalizeScene(raw, index = 0) {
    const sc = raw && typeof raw === 'object' ? raw : {};
    const sentences = Array.isArray(sc.sentences) && sc.sentences.length
      ? sc.sentences.map((s, idx) => normalizeSentence(s, idx))
      : [normalizeSentence({ time: '0.0s', text: '输入这一幕的口播短句', highlight: '重点词', layer: 'L2 代码0积分' }, 0)];
    return {
      id: typeof sc.id === 'string' && sc.id ? sc.id : 'scene-' + (index + 1),
      label: typeof sc.label === 'string' && sc.label.trim() ? sc.label.trim() : `第${index + 1}幕`,
      title: typeof sc.title === 'string' && sc.title.trim() ? sc.title.trim() : '分幕内容',
      duration: typeof sc.duration === 'string' && sc.duration.trim() ? sc.duration.trim() : '6.0s',
      visualNote: typeof sc.visualNote === 'string' ? sc.visualNote : '',
      sentences
    };
  }

  function normalizeProject(raw) {
    const p = raw && typeof raw === 'object' ? raw : {};
    const scenes = Array.isArray(p.scenes) && p.scenes.length
      ? p.scenes.map((sc, idx) => normalizeScene(sc, idx))
      : [normalizeScene({}, 0)];
    const validElements = new Set(ELEMENT_OPTIONS.map(o => o.id));
    const elements = Array.isArray(p.elements)
      ? p.elements.filter(e => validElements.has(e))
      : ['l2-motion-cards', 'l2-ui-capture', 'l3-avatar-pip'];
    return {
      id: typeof p.id === 'string' && p.id ? p.id.slice(0, 80) : 'TP-' + Math.random().toString(36).slice(2, 6).toUpperCase(),
      code: typeof p.code === 'string' && p.code ? p.code : (typeof p.id === 'string' ? p.id : 'TP-NEW'),
      title: typeof p.title === 'string' && p.title.trim() ? p.title.trim().slice(0, 140) : '未命名分步视频项目',
      account: typeof p.account === 'string' && p.account.trim() ? p.account.trim() : '主号 · 海外达人营销',
      ratioBucket: typeof p.ratioBucket === 'string' && p.ratioBucket ? p.ratioBucket : '50% 干货',
      slotLabel: typeof p.slotLabel === 'string' && p.slotLabel ? p.slotLabel : '早场 12:00',
      aspect: ASPECT_RATIOS.includes(p.aspect) ? p.aspect : '9:16',
      status: STATUS_STEPS.includes(p.status) ? p.status : '待分镜',
      durationLabel: typeof p.durationLabel === 'string' && p.durationLabel ? p.durationLabel : '0:45',
      version: Number.isSafeInteger(p.version) && p.version > 0 ? p.version : 1,
      portraitMode: PORTRAIT_MODES.some(m => m.id === p.portraitMode) ? p.portraitMode : 'pip-bottom-right',
      faceRatio: FACE_RATIOS.some(m => m.id === p.faceRatio) ? p.faceRatio : 'always-pip',
      motionSchool: MOTION_SCHOOLS.some(m => m.id === p.motionSchool) ? p.motionSchool : 'nana-light',
      visualStyle: VISUAL_STYLES.some(s => s.id === p.visualStyle) ? p.visualStyle : 'light-grid-card',
      paletteId: COLOR_PALETTES.some(c => c.id === p.paletteId) ? p.paletteId : 'tech-blue',
      elements,
      globalNotes: typeof p.globalNotes === 'string' ? p.globalNotes : '8-14字短句；单行黄底黑字字幕；主色≤3色。',
      videoAssetUrl: typeof p.videoAssetUrl === 'string' ? p.videoAssetUrl : '/ip/pilot.mp4',
      buildLogs: Array.isArray(p.buildLogs) ? p.buildLogs.slice(0, 20) : [],
      scenes,
      updatedAt: typeof p.updatedAt === 'string' ? p.updatedAt : new Date().toISOString()
    };
  }

  function advanceProjectBuild(project, now = new Date()) {
    const next = normalizeProject(clone(project));
    const idx = STATUS_STEPS.indexOf(next.status);
    const nextStatus = idx >= 0 && idx < STATUS_STEPS.length - 1 ? STATUS_STEPS[idx + 1] : '已出片';
    next.status = nextStatus;
    next.version += 1;
    next.updatedAt = now.toISOString();
    const totalSentences = next.scenes.reduce((sum, sc) => sum + sc.sentences.length, 0);
    next.buildLogs.unshift({
      version: next.version,
      status: nextStatus,
      at: next.updatedAt,
      note: `v${next.version} · ${next.scenes.length}幕 ${totalSentences}句已同步 (${next.aspect} · ${nextStatus})`
    });
    next.buildLogs = next.buildLogs.slice(0, 12);
    return next;
  }

  function computeLayerMix(project) {
    const norm = normalizeProject(project);
    const counts = { L1: 0, L2: 0, L3: 0, total: 0 };
    for (const sc of norm.scenes) {
      for (const s of sc.sentences) {
        counts.total += 1;
        if (s.layer.startsWith('L1')) counts.L1 += 1;
        else if (s.layer.startsWith('L3')) counts.L3 += 1;
        else counts.L2 += 1;
      }
    }
    const total = counts.total || 1;
    return {
      ...counts,
      l1Pct: Math.round((counts.L1 / total) * 100),
      l2Pct: Math.round((counts.L2 / total) * 100),
      l3Pct: Math.round((counts.L3 / total) * 100)
    };
  }

  function filterTopics(topics, { ratioFilter = '', statusFilter = '', query = '' } = {}) {
    const q = String(query || '').trim().toLowerCase();
    return (Array.isArray(topics) ? topics : []).filter(item => {
      if (ratioFilter && item.ratio !== ratioFilter) return false;
      if (statusFilter && item.status !== statusFilter) return false;
      if (q) {
        const hay = [item.code, item.title, item.hook, item.template, item.ratio].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function buildThreePlatformPack(project) {
    const p = normalizeProject(project);
    const cleanTitle = p.title.replace(/hiCreator/gi, '海外达人筛选工具').trim();
    const firstHighlight = p.scenes[0]?.sentences[0]?.highlight || '实操干货';
    const keyLines = p.scenes.slice(0, 5).map((sc, i) => `${i + 1}. ${sc.title}：${sc.sentences.map(s => s.text).join('，')}`);
    return {
      douyin: {
        platform: '抖音 · 公域破圈拉新',
        title: p.title,
        pacing: '1.15x–1.2x 紧凑剪气口 · 保留 1.00s 大字报首帧封面 · 竖屏 1080×1920',
        compliance: '发布页务必勾选「AI 生成/辅助内容」声明',
        copy: `${p.title}\n\n前3秒重点：${firstHighlight}\n#海外达人营销 #跨境电商运营 #TikTok运营 #AI内容工厂`
      },
      xiaohongshu: {
        platform: '小红书 · 精准搜索种草',
        title: cleanTitle,
        pacing: '独立 3:4 信息流高清封面（首图大字结论，无多余广告贴纸）',
        compliance: '合规铁律：图片、标题、正文、常规标签均不硬插 hiCreator 广告，统一在评论区自然承接',
        copy: `${cleanTitle}\n\n整理了完整拆解步骤👇\n${keyLines.join('\n')}\n\n#海外营销 #达人建联 #跨境求职 #运营干货`,
        commentLead: '大家问的海外达人受众透视和作品集模板，我用的是 hiCreator（Hi Creator）拆的真实受众报告，需要同款拆解清单的姐妹评论区扣「模板」我发你参考思路～'
      },
      channels: {
        platform: '视频号 · 社交裂变转化',
        title: `${cleanTitle}｜实战复盘`,
        pacing: '去夸张网感词 · 突出行业洞察与可转发社交货币金句',
        compliance: '引导关注主页与私域咨询，结尾留 1 句可直接转发行业群的金句',
        copy: `${cleanTitle}｜实战复盘\n\n核心洞察：在海外达人营销里，真正拉开差距的不是群发数量，而是前期受众匹配度与真实数据核验。\n转发给正在做海外红人拓展的同事一起避坑。`
      }
    };
  }

  globalThis.StudioUtils = {
    PROJECT_RESOURCE_TYPE,
    TOPIC_RESOURCE_TYPE,
    PROJECTS_SEEDED_ID,
    TOPICS_SEEDED_ID,
    FEISHU_BITABLE_URL,
    FEISHU_APP_TOKEN,
    FEISHU_MASTER_DOC_URL,
    FEISHU_VIDEOS_DRIVE_URL,
    STATUS_STEPS,
    ASPECT_RATIOS,
    PORTRAIT_MODES,
    FACE_RATIOS,
    MOTION_SCHOOLS,
    VISUAL_STYLES,
    COLOR_PALETTES,
    ELEMENT_OPTIONS,
    LAYER_TAGS,
    DEFAULT_STUDIO_PROJECTS,
    DEFAULT_TOPICS,
    clone,
    normalizeSentence,
    normalizeScene,
    normalizeProject,
    advanceProjectBuild,
    computeLayerMix,
    filterTopics,
    buildThreePlatformPack
  };
})();
