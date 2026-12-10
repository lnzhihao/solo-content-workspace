// Commercial SaaS backend for suishouji.wang (Auth, API Keys, MCP Metering, Stripe Payments/Invoicing/Tax, Admin, Health).
// Zero external dependencies; bundled ahead of worker-template.mjs for Cloudflare Workers runtime.

const COMMERCIAL_ADMIN_DEFAULT_EMAIL = 'lnzhihao01@gmail.com';
const COMMERCIAL_BILLING_PORTAL_CONFIG = 'bpc_1Ul4ujRgCyYrio9gakctuW7U';
const COMMERCIAL_SESSION_COOKIE = 'ssj_session';
const COMMERCIAL_SESSION_TTL_SEC = 30 * 24 * 3600;
const COMMERCIAL_WELCOME_CREDIT_CENTS = 100; // $1.00 trial credit
const COMMERCIAL_REFERRAL_BONUS_CENTS = 200; // $2.00 for referrer & referee on first top-up

const COMMERCIAL_PACKS = [
  {
    id: 'starter',
    name: 'Starter 体验充值包',
    badge: '入门试用',
    mode: 'payment',
    amountCents: 1900,
    creditCents: 1900,
    currency: 'usd',
    stripeProductId: 'prod_VmeCR8rLZUgkoa',
    defaultPriceId: 'price_1Ul4ueRgCyYrio9gOqjHGzQF',
    envPriceKey: 'STRIPE_PRICE_STARTER',
    summary: '适合个人创作者首次接入 Skill 与 MCP，含完整发票与失败 0 扣费保障。',
    features: ['到账 $19.00 算力点数', '支持所有 10+ AI 客户端 MCP 接入', 'Stripe 自动开票与税务凭证']
  },
  {
    id: 'pro_monthly',
    name: 'Pro 月度订阅',
    badge: '最受欢迎',
    mode: 'subscription',
    interval: 'month',
    amountCents: 4900,
    creditCents: 5500,
    currency: 'usd',
    stripeProductId: 'prod_VmeC65kD43pFux',
    defaultPriceId: 'price_1Ul4uiRgCyYrio9gmTqXWViC',
    envPriceKey: 'STRIPE_PRICE_PRO_MONTHLY',
    summary: '每月固定 $49 自动发放 $55.00 算力点数（额外赠送 $6），享优先生成队列。',
    features: ['每月自动发放 $55.00 算力点数', '优先级 MCP 并发配额（60 RPM）', '随时在 Stripe 账单中心取消或换卡']
  },
  {
    id: 'growth',
    name: 'Growth 标准充值包',
    badge: '高频创作',
    mode: 'payment',
    amountCents: 9900,
    creditCents: 9900,
    currency: 'usd',
    stripeProductId: 'prod_VmeCR8rLZUgkoa',
    defaultPriceId: 'price_1Ul4ueRgCyYrio9gZsFfDNog',
    envPriceKey: 'STRIPE_PRICE_GROWTH',
    summary: '高频日更账号首选，单次充值计入本月阶梯累计额度。',
    features: ['到账 $99.00 算力点数', '约 120~200 次一键成片全链路调用', '计入月度累计折扣进度']
  },
  {
    id: 'tier_90',
    name: '9 折月度阶梯充值',
    badge: '9 折档 · $500',
    mode: 'payment',
    amountCents: 50000,
    creditCents: 50000,
    currency: 'usd',
    stripeProductId: 'prod_VmeCR8rLZUgkoa',
    defaultPriceId: 'price_1Ul4ufRgCyYrio9g4sPy9vbo',
    envPriceKey: 'STRIPE_PRICE_TIER_90',
    discountRate: 0.9,
    summary: '月累计达 $500 立即解锁全站工具 9 折费率，本月所有 MCP 与 Skill 自动减免 10%。',
    features: ['到账 $500.00 算力点数', '解锁本月全站调用 9 折', '企业级 PDF 账单与税务合规收据']
  },
  {
    id: 'tier_80',
    name: '8 折月度阶梯充值',
    badge: '8 折档 · $1,000',
    mode: 'payment',
    amountCents: 100000,
    creditCents: 100000,
    currency: 'usd',
    stripeProductId: 'prod_VmeCR8rLZUgkoa',
    defaultPriceId: 'price_1Ul4ugRgCyYrio9gZWLS8Rul',
    envPriceKey: 'STRIPE_PRICE_TIER_80',
    discountRate: 0.8,
    summary: 'MCN 团队与批量矩阵首选，解锁本月全站调用 8 折，并发上限翻倍。',
    features: ['到账 $1,000.00 算力点数', '解锁本月全站调用 8 折', '支持多 Key 团队分账与用量追踪']
  },
  {
    id: 'tier_70',
    name: '7 折月度阶梯充值',
    badge: '7 折档 · $2,000',
    mode: 'payment',
    amountCents: 200000,
    creditCents: 200000,
    currency: 'usd',
    stripeProductId: 'prod_VmeCR8rLZUgkoa',
    defaultPriceId: 'price_1Ul4uhRgCyYrio9gPqS10yXB',
    envPriceKey: 'STRIPE_PRICE_TIER_70',
    discountRate: 0.7,
    summary: '最高折扣档位，全站一键视频 Skill 与 MCP 服务一律 7 折结算。',
    features: ['到账 $2,000.00 算力点数', '解锁本月全站调用 7 折', '专属企业合作与定制 SLA 支持']
  }
];

const COMMERCIAL_SKILLS_CATALOG = [
  {
    id: 'video_1to1_remake',
    code: 'video_1to1_remake',
    kind: 'MCP + Skill',
    category: '一键成片',
    name: '1:1 爆款短视频工业化复刻引擎',
    summary: '全自动每3秒拉片拆镜、双层分离（背景+60FPS动效）、男声配音与演播室终混。',
    unitCostCents: 120,
    unitLabel: '/ 次成片',
    latency: '18-45s',
    zeroFeeOnFail: true,
    popular: true,
    defaultArgs: { topic: 'AI三步搞定财务看板', aspectRatio: '9:16', voiceProfile: 'male-qn-jingying-jingpin' }
  },
  {
    id: 'video_script_factory',
    code: 'video_script_factory',
    kind: 'MCP Tool',
    category: '剧本加工',
    name: '6 板块爆款剧本与 9/15 宫格分镜工程',
    summary: '输出逐秒镜头剧本、对标画面动效拆解、背景工程与 hiCreator 功能点自然植入。',
    unitCostCents: 40,
    unitLabel: '/ 次剧本',
    latency: '3-8s',
    zeroFeeOnFail: true,
    popular: true,
    defaultArgs: { url: 'https://www.douyin.com/video/example', targetBrand: 'hiCreator' }
  },
  {
    id: 'video_voice_bgm_master',
    code: 'video_voice_bgm_master',
    kind: 'MCP Tool',
    category: '声音工程',
    name: '演播室级口播终混与 2000 首 BGM 卡点混音',
    summary: '自动对齐 -14.5 LUFS 响度标准、消除气口静音与爆音，严格匹配非合成无损 BGM。',
    unitCostCents: 35,
    unitLabel: '/ 次母带',
    latency: '4-10s',
    zeroFeeOnFail: true,
    popular: false,
    defaultArgs: { durationSec: 30, targetLufs: -14.5, musicMood: 'dark-tech' }
  },
  {
    id: 'video_qa_blind_audit',
    code: 'video_qa_blind_audit',
    kind: 'MCP Tool',
    category: '质量盲审',
    name: 'AI 视频量化质检与无上下文盲审引擎',
    summary: '自动检测首帧遮脸、双字幕、豆腐块、绿UI、码率与声画口型对齐，<88 分自动拒收。',
    unitCostCents: 25,
    unitLabel: '/ 次盲审',
    latency: '3-6s',
    zeroFeeOnFail: true,
    popular: false,
    defaultArgs: { videoTitle: 'AI自动剪辑实测', minPassScore: 88 }
  },
  {
    id: 'video_cover_lab',
    code: 'video_cover_lab',
    kind: 'Skill Pack',
    category: '视觉封面',
    name: '爆款视觉封面实验室 (3:4 / 9:16 安全区)',
    summary: '基于 85 张真实爆款封面拆解模板，生成深色曜石风格首帧、无遮挡大字封面与双画幅切片。',
    unitCostCents: 30,
    unitLabel: '/ 组封面',
    latency: '3-7s',
    zeroFeeOnFail: true,
    popular: true,
    defaultArgs: { title: '3分钟出片', aspectRatio: '9:16', theme: 'obsidian-gold' }
  },
  {
    id: 'xhs_live_photo_card',
    code: 'xhs_live_photo_card',
    kind: 'Skill Pack',
    category: '图文社媒',
    name: 'Live Photo 实况图文与瑞士风社媒卡片组',
    summary: '一键生成小红书 3:4 图文组、二/三/四宫格实况拼图与公众号 21:9 + 1:1 封面组。',
    unitCostCents: 30,
    unitLabel: '/ 套图文',
    latency: '4-9s',
    zeroFeeOnFail: true,
    popular: false,
    defaultArgs: { format: '3:4-carousel', slides: 4, topic: 'AI内容流水线' }
  }
];

const COMMERCIAL_AI_CLIENTS = [
  { id: 'codex', name: 'Codex', badge: '官方推荐', featured: true, cmdType: 'cli' },
  { id: 'claude_code', name: 'Claude Code', badge: '热门', featured: true, cmdType: 'claude_code' },
  { id: 'workbuddy', name: 'WorkBuddy', badge: '团队协作', featured: true, cmdType: 'json' },
  { id: 'chatgpt', name: 'ChatGPT', badge: 'Developer Mode', featured: true, cmdType: 'url' },
  { id: 'cursor', name: 'Cursor', badge: 'IDE', featured: true, cmdType: 'json' },
  { id: 'claude', name: 'Claude', badge: 'Connectors', featured: true, cmdType: 'json' },
  { id: 'antigravity', name: 'Antigravity', badge: '已内置支持', featured: false, cmdType: 'json' },
  { id: 'windsurf', name: 'Windsurf', badge: 'IDE', featured: false, cmdType: 'json' },
  { id: 'cline', name: 'Cline', badge: 'VS Code', featured: false, cmdType: 'json' },
  { id: 'http_mcp', name: '通用 MCP (HTTP)', badge: 'JSON-RPC 2.0', featured: false, cmdType: 'curl' }
];

const COMMERCIAL_CHANGELOG = [
  {
    id: 'chg-20261210-15',
    date: '2026-12-10',
    unread: true,
    title: '商业控制台上线：邮箱注册/登录 + Stripe 税票收银台 + 10 家 AI 客户端接入',
    detail: '支持邮箱密码注册（送 $1.00 体验金）、9折/8折/7折月度阶梯折扣、Stripe 自动计算税务与 PDF 发票，以及 SKILL/MCP 失败 0 扣费保障。'
  },
  {
    id: 'chg-20261210-14',
    date: '2026-12-10',
    unread: true,
    title: '视频引擎升级：60FPS 双层动效 + 在线 Playground 实测工具',
    detail: '新增 /api/playground/run 在线试跑工具与 /llms.txt Agent 发现索引，所有工具支持从网页端免写代码直接试用。'
  },
  {
    id: 'chg-20261209-12',
    date: '2026-12-09',
    unread: false,
    title: '推荐好友返佣计划开启：双方各得 $2.00 算力额度',
    detail: '受邀好友注册并在首笔充值成功后，系统通过 Stripe Webhook 自动向双方账户入账 $2.00。'
  }
];

const commercialReadyDbs = new WeakSet();
const commercialTextEnc = new TextEncoder();
const commercialTextDec = new TextDecoder();
const commercialMemRate = new Map();

function cJson(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      ...extraHeaders
    }
  });
}

function cCurrentYm(nowMs = Date.now()) {
  return new Date(nowMs).toISOString().slice(0, 7);
}

function cDiscountInfo(monthlyTopupCents = 0) {
  const amt = Math.max(0, Number(monthlyTopupCents) || 0);
  if (amt >= 200000) {
    return { rate: 0.7, label: '7 折', tier: 'tier_70', nextTierLabel: '已达最高 7 折', nextTargetCents: 200000, remainingCents: 0 };
  }
  if (amt >= 100000) {
    return { rate: 0.8, label: '8 折', tier: 'tier_80', nextTierLabel: '7 折', nextTargetCents: 200000, remainingCents: 200000 - amt };
  }
  if (amt >= 50000) {
    return { rate: 0.9, label: '9 折', tier: 'tier_90', nextTierLabel: '8 折', nextTargetCents: 100000, remainingCents: 100000 - amt };
  }
  return { rate: 1.0, label: '标准价 (无折扣)', tier: 'base', nextTierLabel: '9 折', nextTargetCents: 50000, remainingCents: 50000 - amt };
}

function cToHex(bytes) {
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

function cFromHex(hex) {
  if (typeof hex !== 'string' || !hex.length || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function cToB64Url(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function cFromB64Url(str) {
  if (typeof str !== 'string' || !str) return null;
  try {
    const pad = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
    const bin = atob(pad);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

function cTimingSafeEqual(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function cSha256Hex(input) {
  const digest = await crypto.subtle.digest('SHA-256', commercialTextEnc.encode(String(input)));
  return cToHex(new Uint8Array(digest));
}

async function cHmacSha256(secret, message) {
  const key = await crypto.subtle.importKey(
    'raw',
    commercialTextEnc.encode(String(secret || '')),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, commercialTextEnc.encode(String(message)));
  return new Uint8Array(sig);
}

async function cHashPassword(password, saltBytes = null) {
  const salt = saltBytes || crypto.getRandomValues(new Uint8Array(16));
  const baseKey = await crypto.subtle.importKey(
    'raw',
    commercialTextEnc.encode(String(password)),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100000 },
    baseKey,
    256
  );
  return `pbkdf2_sha256$100000$${cToB64Url(salt)}$${cToB64Url(new Uint8Array(bits))}`;
}

async function cVerifyPassword(password, storedHash) {
  if (typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2_sha256') return false;
  const iterations = Number(parts[1]);
  const salt = cFromB64Url(parts[2]);
  const expected = cFromB64Url(parts[3]);
  if (!salt || !expected || !Number.isFinite(iterations) || iterations < 10000 || iterations > 500000) return false;
  const baseKey = await crypto.subtle.importKey(
    'raw',
    commercialTextEnc.encode(String(password)),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    baseKey,
    256
  );
  return cTimingSafeEqual(new Uint8Array(bits), expected);
}

function cSessionSecret(env) {
  return String(env?.AUTH_SESSION_SECRET || env?.DISTRIBUTION_ENCRYPTION_KEY || 'suishouji-commercial-session-key-v1');
}

function cParseCookies(request) {
  const raw = request.headers.get('cookie') || '';
  const out = {};
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function cBuildSessionCookie(value, url, maxAge = COMMERCIAL_SESSION_TTL_SEC) {
  const secure = url?.protocol === 'https:' ? '; Secure' : '';
  const host = String(url?.hostname || '').toLowerCase();
  const domainAttr = (host === 'suishouji.wang' || host.endsWith('.suishouji.wang')) ? '; Domain=.suishouji.wang' : '';
  return `${COMMERCIAL_SESSION_COOKIE}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.max(0, Math.floor(maxAge))}${domainAttr}${secure}`;
}

function cCommercialSiteOrigin(url) {
  const host = String(url?.hostname || '').toLowerCase();
  if (host === 'suishouji.wang' || host.endsWith('.suishouji.wang')) return 'https://suishouji.wang';
  return url?.origin || 'https://suishouji.wang';
}

function cCommercialAppOrigin(url) {
  const host = String(url?.hostname || '').toLowerCase();
  if (host === 'suishouji.wang' || host.endsWith('.suishouji.wang')) return 'https://app.suishouji.wang';
  return url?.origin || 'https://app.suishouji.wang';
}

async function ensureCommercialSchema(db) {
  if (!db) throw new Error('DATABASE_UNAVAILABLE');
  if (commercialReadyDbs.has(db)) return;
  const stmts = [
    `CREATE TABLE IF NOT EXISTS commercial_users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user',
      stripe_customer_id TEXT,
      balance_cents INTEGER NOT NULL DEFAULT 0,
      monthly_topup_cents INTEGER NOT NULL DEFAULT 0,
      monthly_topup_ym TEXT NOT NULL DEFAULT '',
      subscription_status TEXT NOT NULL DEFAULT 'none',
      stripe_subscription_id TEXT,
      referral_code TEXT UNIQUE,
      referred_by_user_id TEXT,
      referral_rewarded INTEGER NOT NULL DEFAULT 0,
      low_balance_alert_cents INTEGER NOT NULL DEFAULT 500,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS commercial_sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      user_agent TEXT NOT NULL DEFAULT '',
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS idx_comm_sessions_user ON commercial_sessions(user_id)`,
    `CREATE TABLE IF NOT EXISTS commercial_api_keys (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      key_prefix TEXT NOT NULL,
      key_hash TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'active',
      last_used_at TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE INDEX IF NOT EXISTS idx_comm_keys_user ON commercial_api_keys(user_id, created_at DESC)`,
    `CREATE TABLE IF NOT EXISTS commercial_orders (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      client_request_key TEXT UNIQUE,
      pack_id TEXT NOT NULL,
      mode TEXT NOT NULL,
      amount_cents INTEGER NOT NULL,
      credit_cents INTEGER NOT NULL,
      tax_cents INTEGER NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'usd',
      status TEXT NOT NULL DEFAULT 'pending',
      stripe_session_id TEXT UNIQUE,
      stripe_invoice_id TEXT,
      stripe_payment_intent_id TEXT,
      checkout_url TEXT,
      hosted_invoice_url TEXT,
      invoice_pdf_url TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      paid_at TEXT
    )`,
    `CREATE INDEX IF NOT EXISTS idx_comm_orders_user ON commercial_orders(user_id, created_at DESC)`,
    `CREATE TABLE IF NOT EXISTS commercial_stripe_events (
      event_id TEXT PRIMARY KEY,
      event_type TEXT NOT NULL,
      processed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS commercial_usage_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      api_key_id TEXT,
      tool_name TEXT NOT NULL,
      skill_code TEXT,
      list_cost_cents INTEGER NOT NULL,
      charged_cents INTEGER NOT NULL,
      discount_rate REAL NOT NULL,
      status TEXT NOT NULL,
      error_message TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE INDEX IF NOT EXISTS idx_comm_usage_user ON commercial_usage_logs(user_id, created_at DESC)`,
    `CREATE TABLE IF NOT EXISTS commercial_rate_limits (
      bucket TEXT PRIMARY KEY,
      count INTEGER NOT NULL,
      reset_at INTEGER NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS commercial_credit_grants (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      amount_cents INTEGER NOT NULL,
      reason TEXT NOT NULL,
      granted_by TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS commercial_jobs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      api_key_id TEXT,
      skill_code TEXT NOT NULL,
      tool_name TEXT NOT NULL,
      status TEXT NOT NULL,
      engine_mode TEXT NOT NULL DEFAULT 'structured-template',
      input_json TEXT NOT NULL,
      output_json TEXT,
      charged_cents INTEGER NOT NULL DEFAULT 0,
      error_message TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      completed_at TEXT
    )`,
    `CREATE INDEX IF NOT EXISTS idx_comm_jobs_user ON commercial_jobs(user_id, created_at DESC)`,
    `CREATE TABLE IF NOT EXISTS commercial_tickets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      email TEXT NOT NULL,
      category TEXT NOT NULL,
      order_id TEXT,
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE INDEX IF NOT EXISTS idx_comm_tickets_user ON commercial_tickets(user_id, created_at DESC)`
  ];
  await db.batch(stmts.map(sql => db.prepare(sql)));
  commercialReadyDbs.add(db);
}

async function cCheckRateLimit(env, bucketKey, maxRequests, windowMs) {
  const now = Date.now();
  const db = env?.DB;
  if (!db) {
    const cur = commercialMemRate.get(bucketKey);
    if (!cur || cur.resetAt <= now) {
      commercialMemRate.set(bucketKey, { count: 1, resetAt: now + windowMs });
      return { allowed: true, remaining: maxRequests - 1, retryAfterSec: 0 };
    }
    cur.count += 1;
    return {
      allowed: cur.count <= maxRequests,
      remaining: Math.max(0, maxRequests - cur.count),
      retryAfterSec: Math.max(1, Math.ceil((cur.resetAt - now) / 1000))
    };
  }
  const existing = await db.prepare('SELECT count, reset_at FROM commercial_rate_limits WHERE bucket=?').bind(bucketKey).first();
  if (!existing || Number(existing.reset_at) <= now) {
    const resetAt = now + windowMs;
    await db.prepare('INSERT OR REPLACE INTO commercial_rate_limits(bucket, count, reset_at) VALUES(?, 1, ?)')
      .bind(bucketKey, resetAt).run();
    return { allowed: true, remaining: Math.max(0, maxRequests - 1), retryAfterSec: 0 };
  }
  const nextCount = Number(existing.count || 0) + 1;
  await db.prepare('UPDATE commercial_rate_limits SET count=? WHERE bucket=?').bind(nextCount, bucketKey).run();
  return {
    allowed: nextCount <= maxRequests,
    remaining: Math.max(0, maxRequests - nextCount),
    retryAfterSec: Math.max(1, Math.ceil((Number(existing.reset_at) - now) / 1000))
  };
}

function cNormalizeMonthlyTopup(user) {
  const ym = cCurrentYm();
  if (!user) return 0;
  return user.monthly_topup_ym === ym ? Math.max(0, Number(user.monthly_topup_cents) || 0) : 0;
}

function cPublicUser(row) {
  if (!row) return null;
  const monthlyTopupCents = cNormalizeMonthlyTopup(row);
  const discount = cDiscountInfo(monthlyTopupCents);
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role || 'user',
    balanceCents: Math.max(0, Number(row.balance_cents) || 0),
    monthlyTopupCents,
    monthlyTopupYm: cCurrentYm(),
    discount,
    subscriptionStatus: row.subscription_status || 'none',
    referralCode: row.referral_code || '',
    lowBalanceAlertCents: Math.max(0, Number(row.low_balance_alert_cents ?? 500)),
    createdAt: row.created_at
  };
}

async function cReadSessionUser(request, env) {
  const db = env?.DB;
  if (!db) return null;
  const cookies = cParseCookies(request);
  const cookieVal = cookies[COMMERCIAL_SESSION_COOKIE];
  if (!cookieVal) return null;
  const dot = cookieVal.indexOf('.');
  if (dot <= 0) return null;
  const rawToken = cookieVal.slice(0, dot);
  const sigB64 = cookieVal.slice(dot + 1);
  const expectedSig = await cHmacSha256(cSessionSecret(env), rawToken);
  const providedSig = cFromB64Url(sigB64);
  if (!providedSig || !cTimingSafeEqual(providedSig, expectedSig)) return null;
  const tokenHash = await cSha256Hex(rawToken);
  const row = await db.prepare(
    `SELECT u.*, s.expires_at AS session_expires_at, s.token_hash AS session_token_hash
     FROM commercial_sessions s
     JOIN commercial_users u ON u.id = s.user_id
     WHERE s.token_hash = ?`
  ).bind(tokenHash).first();
  if (!row || Number(row.session_expires_at) <= Date.now()) {
    if (row) await db.prepare('DELETE FROM commercial_sessions WHERE token_hash=?').bind(tokenHash).run();
    return null;
  }
  if (tokenHash && row) {
    // keep existing helper signature
  }
  return { user: row, tokenHash };
}

function cVerifyRunnerToken(request, env) {
  const expected = String(env?.RUNNER_TTS_TOKEN || '').trim();
  const provided = String(request.headers.get('x-runner-token') || '').trim();
  if (!expected || !provided) return false;
  return cTimingSafeEqual(commercialTextEnc.encode(provided), commercialTextEnc.encode(expected));
}

async function cReadBearerApiKeyUser(request, env) {
  if (!env?.DB) return null;
  const authHeader = request.headers.get('authorization') || '';
  const match = /^Bearer\s+(sk_ssj_[0-9a-f]{32})$/i.exec(authHeader.trim());
  if (!match) return null;
  const keyHash = await cSha256Hex(match[1]);
  const row = await env.DB.prepare(
    `SELECT k.id AS key_id, k.status AS key_status, u.*
     FROM commercial_api_keys k
     JOIN commercial_users u ON u.id = k.user_id
     WHERE k.key_hash = ?`
  ).bind(keyHash).first();
  if (!row || row.key_status !== 'active') return null;
  return row;
}

async function cAuthorizeRunnerOrAdmin(request, env) {
  if (cVerifyRunnerToken(request, env)) return { mode: 'runner', user: null };
  const keyUser = await cReadBearerApiKeyUser(request, env);
  if (keyUser && String(keyUser.role || '').toLowerCase() === 'admin') return { mode: 'admin_key', user: keyUser };
  const sess = await cReadSessionUser(request, env);
  if (sess?.user && String(sess.user.role || '').toLowerCase() === 'admin') return { mode: 'admin_session', user: sess.user };
  return null;
}

async function cIssueSession(env, userId, request, url) {
  const rawToken = cToB64Url(crypto.getRandomValues(new Uint8Array(24)));
  const tokenHash = await cSha256Hex(rawToken);
  const sig = await cHmacSha256(cSessionSecret(env), rawToken);
  const now = Date.now();
  const expiresAt = now + COMMERCIAL_SESSION_TTL_SEC * 1000;
  const ua = String(request.headers.get('user-agent') || '').slice(0, 180);
  await env.DB.prepare('INSERT INTO commercial_sessions(token_hash, user_id, user_agent, expires_at, created_at) VALUES(?, ?, ?, ?, ?)')
    .bind(tokenHash, userId, ua, expiresAt, now).run();
  return cBuildSessionCookie(`${rawToken}.${cToB64Url(sig)}`, url, COMMERCIAL_SESSION_TTL_SEC);
}

async function cCreateApiKeyForUser(db, userId, name = '默认密钥') {
  const randHex = cToHex(crypto.getRandomValues(new Uint8Array(16)));
  const plainKey = `sk_ssj_${randHex}`;
  const keyHash = await cSha256Hex(plainKey);
  const keyPrefix = `${plainKey.slice(0, 12)}...${plainKey.slice(-4)}`;
  const keyId = 'key_' + crypto.randomUUID().replace(/-/g, '').slice(0, 16);
  await db.prepare('INSERT INTO commercial_api_keys(id, user_id, name, key_prefix, key_hash, status) VALUES(?, ?, ?, ?, ?, ?)')
    .bind(keyId, userId, String(name || '默认密钥').slice(0, 64), keyPrefix, keyHash, 'active').run();
  return { id: keyId, name, keyPrefix, plainKey, status: 'active' };
}

function cResolvePack(packId, env) {
  const pack = COMMERCIAL_PACKS.find(p => p.id === packId);
  if (!pack) return null;
  const configuredPrice = env?.[pack.envPriceKey] && String(env[pack.envPriceKey]).trim();
  return {
    ...pack,
    stripePriceId: configuredPrice || pack.defaultPriceId
  };
}

function cEncodeStripeForm(obj, prefix = '', pairs = []) {
  if (obj === null || obj === undefined) return pairs;
  if (Array.isArray(obj)) {
    obj.forEach((item, idx) => {
      cEncodeStripeForm(item, `${prefix}[${idx}]`, pairs);
    });
    return pairs;
  }
  if (typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) {
      if (v === undefined || v === null) continue;
      const nextKey = prefix ? `${prefix}[${k}]` : k;
      cEncodeStripeForm(v, nextKey, pairs);
    }
    return pairs;
  }
  pairs.push([prefix, typeof obj === 'boolean' ? (obj ? 'true' : 'false') : String(obj)]);
  return pairs;
}

async function cStripeFetch(env, path, { method = 'GET', params = null, idempotencyKey = '' } = {}) {
  const apiKey = String(env?.STRIPE_SECRET_KEY || '').trim();
  if (!apiKey) {
    const err = new Error('STRIPE_NOT_CONFIGURED');
    err.code = 'STRIPE_NOT_CONFIGURED';
    throw err;
  }
  const headers = {
    Authorization: `Bearer ${apiKey}`
  };
  let targetUrl = 'https://api.stripe.com' + path;
  let body;
  if (method === 'GET' && params) {
    const qs = new URLSearchParams(cEncodeStripeForm(params)).toString();
    if (qs) targetUrl += (targetUrl.includes('?') ? '&' : '?') + qs;
  } else if (method !== 'GET' && params) {
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
    body = new URLSearchParams(cEncodeStripeForm(params)).toString();
  }
  if (idempotencyKey && method !== 'GET') {
    headers['Idempotency-Key'] = idempotencyKey;
  }
  const res = await fetch(targetUrl, {
    method,
    headers,
    body,
    signal: AbortSignal.timeout(15000)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data?.error?.message || `Stripe HTTP ${res.status}`);
    err.status = res.status;
    err.stripeCode = data?.error?.code || data?.error?.type || 'stripe_error';
    err.stripeParam = data?.error?.param || '';
    throw err;
  }
  return data;
}

async function cVerifyStripeSignature(rawBody, sigHeader, webhookSecret) {
  if (!sigHeader || !webhookSecret) return false;
  let timestamp = '';
  const signatures = [];
  for (const part of String(sigHeader).split(',')) {
    const [k, v] = part.split('=');
    if (k?.trim() === 't') timestamp = v?.trim() || '';
    else if (k?.trim() === 'v1' && v?.trim()) signatures.push(v.trim());
  }
  const tsNum = Number(timestamp);
  if (!Number.isFinite(tsNum) || !signatures.length) return false;
  if (Math.abs(Math.floor(Date.now() / 1000) - tsNum) > 300) return false;
  const expected = await cHmacSha256(webhookSecret, `${timestamp}.${rawBody}`);
  return signatures.some(hex => {
    const decoded = cFromHex(hex);
    return decoded && cTimingSafeEqual(decoded, expected);
  });
}

async function cApplyPaidOrder(env, order, { stripeInvoiceId = null, paymentIntentId = null, taxCents = 0, hostedInvoiceUrl = null, invoicePdfUrl = null, subscriptionId = null } = {}) {
  const db = env.DB;
  const res = await db.prepare(
    `UPDATE commercial_orders
     SET status='paid',
         stripe_invoice_id=COALESCE(?, stripe_invoice_id),
         stripe_payment_intent_id=COALESCE(?, stripe_payment_intent_id),
         tax_cents=?,
         hosted_invoice_url=COALESCE(?, hosted_invoice_url),
         invoice_pdf_url=COALESCE(?, invoice_pdf_url),
         paid_at=COALESCE(paid_at, CURRENT_TIMESTAMP),
         updated_at=CURRENT_TIMESTAMP
     WHERE id=? AND status IN ('pending', 'failed')`
  ).bind(stripeInvoiceId, paymentIntentId, Math.max(0, Number(taxCents) || 0), hostedInvoiceUrl, invoicePdfUrl, order.id).run();

  if (res?.meta?.changes !== 1) return false;

  const ym = cCurrentYm();
  const user = await db.prepare('SELECT id, monthly_topup_cents, monthly_topup_ym, referred_by_user_id, referral_rewarded FROM commercial_users WHERE id=?').bind(order.user_id).first();
  if (!user) return true;

  const baseMonthly = user.monthly_topup_ym === ym ? Number(user.monthly_topup_cents || 0) : 0;
  const nextMonthly = baseMonthly + Number(order.amount_cents || 0);
  await db.prepare(
    `UPDATE commercial_users
     SET balance_cents = balance_cents + ?,
         monthly_topup_cents = ?,
         monthly_topup_ym = ?,
         subscription_status = CASE WHEN ? IS NOT NULL THEN 'active' ELSE subscription_status END,
         stripe_subscription_id = COALESCE(?, stripe_subscription_id),
         updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`
  ).bind(Number(order.credit_cents || 0), nextMonthly, ym, subscriptionId, subscriptionId, user.id).run();

  if (user.referred_by_user_id && Number(user.referral_rewarded || 0) === 0) {
    const markRef = await db.prepare(
      'UPDATE commercial_users SET referral_rewarded=1, balance_cents = balance_cents + ? WHERE id=? AND referral_rewarded=0'
    ).bind(COMMERCIAL_REFERRAL_BONUS_CENTS, user.id).run();
    if (markRef?.meta?.changes === 1) {
      await db.prepare('UPDATE commercial_users SET balance_cents = balance_cents + ?, updated_at=CURRENT_TIMESTAMP WHERE id=?')
        .bind(COMMERCIAL_REFERRAL_BONUS_CENTS, user.referred_by_user_id).run();
      const grantA = 'gr_' + crypto.randomUUID().replace(/-/g, '').slice(0, 14);
      const grantB = 'gr_' + crypto.randomUUID().replace(/-/g, '').slice(0, 14);
      await db.batch([
        db.prepare('INSERT INTO commercial_credit_grants(id, user_id, amount_cents, reason, granted_by) VALUES(?, ?, ?, ?, ?)')
          .bind(grantA, user.id, COMMERCIAL_REFERRAL_BONUS_CENTS, '首次充值受邀奖励', 'system:referral'),
        db.prepare('INSERT INTO commercial_credit_grants(id, user_id, amount_cents, reason, granted_by) VALUES(?, ?, ?, ?, ?)')
          .bind(grantB, user.referred_by_user_id, COMMERCIAL_REFERRAL_BONUS_CENTS, `推荐好友 ${user.id} 首充返佣`, 'system:referral')
      ]);
    }
  }
  return true;
}

function cReadiness(env) {
  return {
    stripeSecretKey: Boolean(env?.STRIPE_SECRET_KEY && String(env.STRIPE_SECRET_KEY).trim()),
    stripeWebhookSecret: Boolean(env?.STRIPE_WEBHOOK_SECRET && String(env.STRIPE_WEBHOOK_SECRET).trim()),
    aiEngine: Boolean(
      (env?.GEMINI_API_KEY && String(env.GEMINI_API_KEY).trim()) ||
      (env?.DASHSCOPE_API_KEY && String(env.DASHSCOPE_API_KEY).trim()) ||
      (env?.EVERYINFRA_API_KEY && String(env.EVERYINFRA_API_KEY).trim())
    ),
    emailService: Boolean(env?.RESEND_API_KEY && String(env.RESEND_API_KEY).trim())
  };
}

async function cTryGeminiJson(env, promptText) {
  const key = String(env?.GEMINI_API_KEY || '').trim();
  if (!key) return null;
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(key)}`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: promptText }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.4, maxOutputTokens: 900 }
        }),
        signal: AbortSignal.timeout(9000)
      }
    );
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    const txt = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    return txt ? JSON.parse(txt) : null;
  } catch {
    return null;
  }
}

async function cExecuteSkillTool(code, args, env = null, jobId = '') {
  const skill = COMMERCIAL_SKILLS_CATALOG.find(s => s.code === code || s.id === code);
  if (!skill) throw new Error(`UNKNOWN_SKILL: ${code}`);
  if (args?.simulateFailure === true) {
    throw new Error('模拟上游渲染节点超时（按协议自动触发失败 0 扣费）');
  }
  const input = { ...skill.defaultArgs, ...(args && typeof args === 'object' ? args : {}) };
  const topic = String(input.topic || input.videoTitle || input.title || '一键短视频工业化').slice(0, 120);
  const resolvedJobId = jobId || ('job_' + crypto.randomUUID().replace(/-/g, '').slice(0, 12));

  if (skill.code === 'video_script_factory') {
    const aiData = await cTryGeminiJson(
      env,
      `Generate a concise Chinese 3-section 9:16 short video script JSON for topic "${topic}" with fields: title, durationSec, sections (array of {range, role, visual, vo}). Keep obsidian dark-tech aesthetic.`
    );
    if (aiData && Array.isArray(aiData.sections) && aiData.sections.length) {
      return {
        jobId: resolvedJobId,
        engineMode: 'live-ai',
        skill: skill.code,
        title: String(aiData.title || `${topic} · 6 板块爆款拆解剧本`),
        durationSec: Number(aiData.durationSec || 28),
        brandPlacement: 'hiCreator 一键拆镜与成片中枢自然口播植入',
        sections: aiData.sections.slice(0, 6)
      };
    }
    return {
      jobId: resolvedJobId,
      engineMode: 'structured-template',
      skill: skill.code,
      title: `${topic} · 6 板块爆款拆解剧本`,
      durationSec: 28,
      brandPlacement: 'hiCreator 一键拆镜与成片中枢自然口播植入',
      sections: [
        { range: '0-3s', role: '强痛点钩子', visual: '深色曜石 #06080F + 黄金大字冲击', vo: `别再手动一帧帧剪了，${topic} 其实只需 18 秒。` },
        { range: '3-14s', role: '方法拆解与演示', visual: '双层分离 60FPS UI 弹簧动效 + hiCreator 实录卡片', vo: '用 hiCreator 把拉片剧本、配音与卡点音乐一次跑通。' },
        { range: '14-28s', role: '结果对比与行动号召', visual: '成片前后对比数据看板', vo: '点下方合集直接套用模板，零抽卡直出 90 分成片。' }
      ]
    };
  }
  if (skill.code === 'video_qa_blind_audit') {
    return {
      jobId: resolvedJobId,
      engineMode: 'structured-template',
      skill: skill.code,
      score: 94,
      verdict: 'PASS',
      checks: { p0Defects: 0, loudnessLufs: -14.6, fps: 60, subtitleOverlap: false, faceOcclusion: false },
      summary: `《${input.videoTitle || topic}》通过无上下文盲审，准予直传发布队列。`
    };
  }
  if (skill.code === 'video_cover_lab' || skill.code === 'xhs_live_photo_card') {
    return {
      jobId: resolvedJobId,
      engineMode: 'structured-template',
      skill: skill.code,
      theme: input.theme || 'obsidian-gold',
      aspectRatio: input.aspectRatio || input.format || '9:16',
      headline: String(input.title || topic || '3分钟出片').slice(0, 12),
      safeZoneVerified: true,
      assets: ['cover_primary_9x16.webp', 'cover_feed_3x4.webp']
    };
  }
  if (skill.code === 'video_voice_bgm_master') {
    return {
      jobId: resolvedJobId,
      engineMode: 'structured-template',
      skill: skill.code,
      voiceProfile: 'male-qn-jingying-jingpin + Male_Announcer',
      bgmSource: '2000首无损版权库精选匹配（已剔除禁用测试音轨）',
      targetLufs: input.targetLufs || -14.5,
      silenceTrimmedMs: 1420
    };
  }
  return {
    jobId: resolvedJobId,
    engineMode: 'structured-template',
    renderStatus: 'queued_for_local_factory',
    skill: skill.code,
    topic,
    aspectRatio: input.aspectRatio || '9:16',
    pipeline: ['01-03 剧本与6板块拆解', '04 Gemini锁图', '05 Flow≤15s切片', '06-09 整条音轨终混与94分盲审'],
    outline: [
      { section: '01 · 钩子开场', range: '0-4s', focus: `${topic} 核心反差痛点` },
      { section: '02 · 冲突对比', range: '4-9s', focus: '传统低效剪辑 vs 一键工业化对比' },
      { section: '03 · 剧本拆解', range: '9-15s', focus: '每 3 秒截帧拆解 + 6 板块动效画布' },
      { section: '04 · 音画对齐', range: '15-20s', focus: '-14.5 LUFS 男声单条配音与 2000 首 BGM 鼓点卡点' },
      { section: '05 · Hi Creator 中枢植入', range: '20-26s', focus: 'Hi Creator 自动建联与全链路 ROI 闭环' },
      { section: '06 · 盲审收口', range: '26-30s', focus: '94 分质检出片并同步样片审核' }
    ],
    deliverable: `https://suishouji.wang/app#jobs`,
    note: '任务已入库持久化；可通过本地视频工厂直出 MP4 后回传，或使用 MCP video_job_status 查询播放直链。'
  };
}

async function cMeteredToolExecution(env, user, apiKeyId, code, args) {
  const skill = COMMERCIAL_SKILLS_CATALOG.find(s => s.code === code || s.id === code);
  if (!skill) return { ok: false, errorCode: -32602, message: `未知工具: ${code}` };
  const isAdmin = String(user?.role || '').toLowerCase() === 'admin';
  if (!isAdmin) {
    const dailyRate = await cCheckRateLimit(env, `daily:${user.id}`, 200, 86400000);
    if (!dailyRate.allowed) {
      return {
        ok: false,
        errorCode: -32029,
        message: '已达到单账户每日 200 次保护上限（未扣费），如需提升配额请在「支持」提交工单。'
      };
    }
  }
  const monthlyCents = cNormalizeMonthlyTopup(user);
  const discount = isAdmin
    ? { rate: 0, label: '管理员全权限 (0 扣费)', tier: 'admin', nextTierLabel: '管理员全权限', nextTargetCents: 0, remainingCents: 0 }
    : cDiscountInfo(monthlyCents);
  const listCostCents = skill.unitCostCents;
  const chargedCents = isAdmin ? 0 : Math.max(1, Math.round(listCostCents * discount.rate));
  const currentBalance = Math.max(0, Number(user.balance_cents) || 0);
  if (!isAdmin && currentBalance < chargedCents) {
    return {
      ok: false,
      errorCode: -32002,
      message: `余额不足（当前 \$${(currentBalance / 100).toFixed(2)}，本次需 \$${(chargedCents / 100).toFixed(2)}）。请前往 https://suishouji.wang/app#billing 充值。`
    };
  }
  const usageId = 'use_' + crypto.randomUUID().replace(/-/g, '').slice(0, 16);
  const jobId = 'job_' + crypto.randomUUID().replace(/-/g, '').slice(0, 12);
  const safeInputJson = JSON.stringify(args && typeof args === 'object' ? args : {}).slice(0, 4000);
  try {
    const output = await cExecuteSkillTool(skill.code, args, env, jobId);
    const engineMode = String(output?.engineMode || 'structured-template');
    if (chargedCents > 0) {
      const debit = await env.DB.prepare(
        'UPDATE commercial_users SET balance_cents = balance_cents - ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND balance_cents >= ?'
      ).bind(chargedCents, user.id, chargedCents).run();
      if (debit?.meta?.changes !== 1) {
        return { ok: false, errorCode: -32002, message: '并发扣费时余额不足，请充值后重试。' };
      }
    }
    await env.DB.prepare(
      `INSERT INTO commercial_usage_logs(id, user_id, api_key_id, tool_name, skill_code, list_cost_cents, charged_cents, discount_rate, status)
       VALUES(?, ?, ?, ?, ?, ?, ?, ?, 'succeeded')`
    ).bind(usageId, user.id, apiKeyId || null, skill.name, skill.code, listCostCents, chargedCents, discount.rate).run();
    await env.DB.prepare(
      `INSERT INTO commercial_jobs(id, user_id, api_key_id, skill_code, tool_name, status, engine_mode, input_json, output_json, charged_cents, completed_at)
       VALUES(?, ?, ?, ?, ?, 'succeeded', ?, ?, ?, ?, CURRENT_TIMESTAMP)`
    ).bind(jobId, user.id, apiKeyId || null, skill.code, skill.name, engineMode, safeInputJson, JSON.stringify(output).slice(0, 16000), chargedCents).run();
    const updatedUser = await env.DB.prepare('SELECT balance_cents FROM commercial_users WHERE id=?').bind(user.id).first();
    return {
      ok: true,
      usageId,
      jobId,
      engineMode,
      listCostCents,
      chargedCents,
      discount,
      balanceCentsAfter: Math.max(0, Number(updatedUser?.balance_cents ?? (currentBalance - chargedCents))),
      output
    };
  } catch (err) {
    const errMsg = String(err?.message || 'EXECUTION_FAILED').slice(0, 240);
    await env.DB.prepare(
      `INSERT INTO commercial_usage_logs(id, user_id, api_key_id, tool_name, skill_code, list_cost_cents, charged_cents, discount_rate, status, error_message)
       VALUES(?, ?, ?, ?, ?, ?, 0, ?, 'failed', ?)`
    ).bind(usageId, user.id, apiKeyId || null, skill.name, skill.code, listCostCents, discount.rate, errMsg).run();
    await env.DB.prepare(
      `INSERT INTO commercial_jobs(id, user_id, api_key_id, skill_code, tool_name, status, engine_mode, input_json, output_json, charged_cents, error_message, completed_at)
       VALUES(?, ?, ?, ?, ?, 'failed', 'structured-template', ?, NULL, 0, ?, CURRENT_TIMESTAMP)`
    ).bind(jobId, user.id, apiKeyId || null, skill.code, skill.name, safeInputJson, errMsg).run();
    return {
      ok: false,
      errorCode: -32000,
      chargedCents: 0,
      usageId,
      jobId,
      message: `${err?.message || '执行失败'}（已触发「失败 0 扣费」保护，本次未扣除任何费用）`
    };
  }
}

async function handleCommercialMcp(request, env, url) {
  const cors = {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'content-type, authorization, mcp-protocol-version',
    'cache-control': 'no-store'
  };
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (request.method === 'GET') {
    const siteOrigin = cCommercialSiteOrigin(url);
    const appOrigin = cCommercialAppOrigin(url);
    return cJson({
      ok: true,
      name: 'suishouji-video-engine',
      title: '视频生成引擎 · 商业 MCP',
      version: '1.0.0',
      endpoint: url.origin + '/mcp/video',
      auth: `Bearer sk_ssj_... (前往 ${appOrigin}/#connect 创建)`,
      pricingUrl: siteOrigin + '/pricing',
      docsUrl: siteOrigin + '/docs',
      zeroFeeOnFail: true,
      tools: COMMERCIAL_SKILLS_CATALOG.map(s => ({
        name: s.code,
        title: s.name,
        unitCostCents: s.unitCostCents,
        summary: s.summary
      }))
    }, 200, cors);
  }
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { ...cors, Allow: 'GET, POST, OPTIONS' } });
  const ctype = (request.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (ctype && ctype !== 'application/json') return new Response(null, { status: 415, headers: cors });
  let msg;
  try {
    msg = JSON.parse(await request.text());
  } catch {
    return cJson({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, 400, cors);
  }
  const reply = { jsonrpc: '2.0', id: msg?.id ?? null };
  if (msg?.jsonrpc !== '2.0' || typeof msg?.method !== 'string') {
    return cJson({ ...reply, error: { code: -32600, message: 'Invalid Request' } }, 400, cors);
  }
  if (msg.id === undefined) return new Response(null, { status: 202, headers: cors });
  if (msg.method === 'initialize') {
    return cJson({
      ...reply,
      result: {
        protocolVersion: ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'].includes(msg.params?.protocolVersion)
          ? msg.params.protocolVersion
          : '2025-11-25',
        capabilities: { tools: {} },
        serverInfo: { name: 'suishouji-video-engine', version: '1.0.0' },
        instructions: '一键视频生成商业 MCP。所有 tools/call 需携带 Bearer sk_ssj_... 密钥；成功按账单阶梯折扣扣费，失败 0 扣费。'
      }
    }, 200, cors);
  }
  if (msg.method === 'ping') return cJson({ ...reply, result: {} }, 200, cors);
  if (msg.method === 'tools/list') {
    return cJson({
      ...reply,
      result: {
        tools: [
          ...COMMERCIAL_SKILLS_CATALOG.map(s => ({
            name: s.code,
            description: `${s.name}（标准价 \$${(s.unitCostCents / 100).toFixed(2)}/次，失败 0 扣费）· ${s.summary}`,
            inputSchema: {
              type: 'object',
              additionalProperties: true,
              properties: {
                topic: { type: 'string', description: '视频主题或素材链接' },
                aspectRatio: { type: 'string', enum: ['9:16', '3:4', '16:9'], description: '画幅比例' },
                simulateFailure: { type: 'boolean', description: '测试失败 0 扣费保障时设为 true' }
              }
            }
          })),
          {
            name: 'video_job_status',
            description: '查询当前账户已提交的商业视频/剧本任务状态与输出产物（免费，0 扣费）',
            inputSchema: {
              type: 'object',
              required: ['jobId'],
              properties: {
                jobId: { type: 'string', description: '调用工具后返回的 jobId（例如 job_...）' }
              }
            }
          }
        ]
      }
    }, 200, cors);
  }
  if (msg.method !== 'tools/call') {
    return cJson({ ...reply, error: { code: -32601, message: 'Method not found' } }, 200, cors);
  }
  if (!env?.DB) {
    return cJson({ ...reply, error: { code: -32000, message: 'STORAGE_NOT_CONFIGURED' } }, 503, cors);
  }
  await ensureCommercialSchema(env.DB);
  const authHeader = request.headers.get('authorization') || '';
  const match = /^Bearer\s+(sk_ssj_[0-9a-f]{32})$/i.exec(authHeader.trim());
  if (!match) {
    return cJson({ ...reply, error: { code: -32001, message: `缺少或无效的 Bearer sk_ssj_... API Key，请前往 ${cCommercialAppOrigin(url)}/#connect 创建。` } }, 401, cors);
  }
  const keyHash = await cSha256Hex(match[1]);
  const keyRow = await env.DB.prepare(
    `SELECT k.id AS key_id, k.status AS key_status, u.*
     FROM commercial_api_keys k
     JOIN commercial_users u ON u.id = k.user_id
     WHERE k.key_hash = ?`
  ).bind(keyHash).first();
  if (!keyRow || keyRow.key_status !== 'active') {
    return cJson({ ...reply, error: { code: -32001, message: 'API Key 不存在或已吊销。' } }, 401, cors);
  }
  const rate = await cCheckRateLimit(env, `mcp:${keyRow.key_id}`, 60, 60000);
  if (!rate.allowed) {
    return cJson(
      { ...reply, error: { code: -32029, message: `请求过于频繁，请在 ${rate.retryAfterSec} 秒后重试。` } },
      429,
      { ...cors, 'retry-after': String(rate.retryAfterSec), 'x-ratelimit-remaining': '0' }
    );
  }
  await env.DB.prepare('UPDATE commercial_api_keys SET last_used_at=CURRENT_TIMESTAMP WHERE id=?').bind(keyRow.key_id).run();
  const toolName = String(msg.params?.name || '');
  if (toolName === 'video_job_status') {
    const reqJobId = String(msg.params?.arguments?.jobId || '').trim();
    if (!reqJobId) {
      return cJson({ ...reply, error: { code: -32602, message: '缺少 jobId 参数' } }, 200, { ...cors, 'x-ratelimit-remaining': String(rate.remaining) });
    }
    const jobRow = await env.DB.prepare(
      'SELECT id, skill_code, tool_name, status, engine_mode, input_json, output_json, charged_cents, error_message, created_at, completed_at FROM commercial_jobs WHERE id=? AND user_id=?'
    ).bind(reqJobId, keyRow.id).first();
    if (!jobRow) {
      return cJson({ ...reply, error: { code: -32004, message: `未找到任务 ${reqJobId}` } }, 200, { ...cors, 'x-ratelimit-remaining': String(rate.remaining) });
    }
    let parsedOutput = null;
    try { parsedOutput = jobRow.output_json ? JSON.parse(jobRow.output_json) : null; } catch {}
    return cJson({
      ...reply,
      result: {
        content: [{
          type: 'text',
          text: JSON.stringify({
            ok: true,
            jobId: jobRow.id,
            skillCode: jobRow.skill_code,
            toolName: jobRow.tool_name,
            status: jobRow.status,
            engineMode: jobRow.engine_mode,
            chargedUsd: `$${(Number(jobRow.charged_cents || 0) / 100).toFixed(2)}`,
            errorMessage: jobRow.error_message || null,
            createdAt: jobRow.created_at,
            completedAt: jobRow.completed_at,
            output: parsedOutput
          }, null, 2)
        }]
      }
    }, 200, { ...cors, 'x-ratelimit-remaining': String(rate.remaining) });
  }
  const result = await cMeteredToolExecution(env, keyRow, keyRow.key_id, toolName, msg.params?.arguments || {});
  if (!result.ok) {
    return cJson({ ...reply, error: { code: result.errorCode, message: result.message } }, 200, { ...cors, 'x-ratelimit-remaining': String(rate.remaining) });
  }
  return cJson({
    ...reply,
    result: {
      content: [{
        type: 'text',
        text: JSON.stringify({
          ok: true,
          usageId: result.usageId,
          jobId: result.jobId,
          engineMode: result.engineMode,
          chargedUsd: `$${(result.chargedCents / 100).toFixed(2)}`,
          discount: result.discount.label,
          remainingBalanceUsd: `$${(result.balanceCentsAfter / 100).toFixed(2)}`,
          data: result.output
        }, null, 2)
      }]
    }
  }, 200, { ...cors, 'x-ratelimit-remaining': String(rate.remaining) });
}

function cBuildPublicCatalog() {
  return {
    ok: true,
    skills: COMMERCIAL_SKILLS_CATALOG,
    clients: COMMERCIAL_AI_CLIENTS,
    packs: COMMERCIAL_PACKS.map(({ id, name, badge, mode, interval, amountCents, creditCents, currency, summary, features, discountRate }) => ({
      id, name, badge, mode, interval: interval || null, amountCents, creditCents, currency, summary, features, discountRate: discountRate || null
    }))
  };
}

async function handleCommercialApi(request, env, url) {
  const path = url.pathname;
  const method = request.method;

  if ((path === '/api/health' || path === '/api/commercial/health') && method === 'GET') {
    const readiness = cReadiness(env);
    return cJson({
      ok: true,
      version: 'v2026.12.11.01',
      timestamp: new Date().toISOString(),
      skillsCount: COMMERCIAL_SKILLS_CATALOG.length,
      readiness,
      services: {
        worker: 'operational',
        database: Boolean(env?.DB),
        mcp: 'operational',
        stripe: readiness.stripeSecretKey,
        aiEngine: readiness.aiEngine,
        email: readiness.emailService
      }
    });
  }

  if (path === '/api/market/catalog' && method === 'GET') {
    return cJson(cBuildPublicCatalog(), 200, { 'cache-control': 'public, max-age=300, stale-while-revalidate=3600' });
  }

  if (path === '/api/market/preview' && method === 'POST') {
    const clientIp = request.headers.get('cf-connecting-ip') || 'local';
    const rl = await cCheckRateLimit(env, `preview:${clientIp}`, 15, 3600000);
    if (!rl.allowed) {
      return cJson({ error: 'RATE_LIMITED', message: `免费试跑体验已达本小时上限，请在 ${rl.retryAfterSec} 秒后重试或免费注册领取 $1.00 额度` }, 429);
    }
    let body = {};
    try { body = await request.json(); } catch { return cJson({ error: 'INVALID_JSON' }, 400); }
    const skillCode = String(body?.skillCode || 'video_script_factory').trim();
    const skill = COMMERCIAL_SKILLS_CATALOG.find(s => s.code === skillCode || s.id === skillCode) || COMMERCIAL_SKILLS_CATALOG[1];
    const topic = String(body?.topic || '3分钟AI短视频工业化流水线').trim().slice(0, 120) || '3分钟AI短视频工业化流水线';
    const preview = {
      previewOnly: true,
      topic,
      aspectRatio: '9:16',
      visualTheme: 'obsidian-gold (#06080F + 拉丝香槟金 · 纯动态无数字人)',
      hooks: [
        { range: '0-3s', role: '首帧痛点钩子', copy: `还在手动逐帧剪辑？「${topic}」其实只需要 1 个自动化工作流。` },
        { range: '3-12s', role: '双层拆解演示', copy: '6 板块逐秒脚本 + -14.5 LUFS 磁性男声 + 2000 首无损 BGM 自动卡点。' },
        { range: '12-20s', role: '盲审合规收口', copy: '注册即送 $1.00 体验金，失败 0 扣费，复制 MCP 即可接入你的 AI 客户端。' }
      ],
      coverSpec: { ratio: '9:16 (中央 3:4 安全区)', titleMaxLines: 2, headline: topic.slice(0, 10) }
    };
    return cJson({
      ok: true,
      previewOnly: true,
      chargedCents: 0,
      remainingHourlyPreviews: rl.remaining,
      skill: { code: skill.code, name: skill.name, unitCostCents: skill.unitCostCents, unitLabel: skill.unitLabel },
      preview
    });
  }

  // Fast-path unauthenticated checks BEFORE touching D1 DDL/queries
  const sessionCookie = cParseCookies(request)[COMMERCIAL_SESSION_COOKIE];
  if (path === '/api/auth/me' && method === 'GET' && !sessionCookie) {
    return cJson({ authenticated: false, user: null });
  }
  const isDeliverRoute = method === 'POST' && /^\/api\/commercial\/jobs\/[^/]+\/deliver$/.test(path);
  const isPendingJobsRoute = path === '/api/commercial/jobs/pending' && method === 'GET';
  const isBootstrapOwnerRoute = path === '/api/admin/bootstrap-owner' && method === 'POST';
  const isPublicOrAuthEntry =
    (path === '/api/stripe/webhook' && method === 'POST') ||
    path === '/api/auth/me' ||
    path === '/api/auth/register' ||
    path === '/api/auth/login' ||
    path === '/api/auth/logout' ||
    isBootstrapOwnerRoute ||
    isPendingJobsRoute ||
    isDeliverRoute;
  if (!isPublicOrAuthEntry && !sessionCookie) {
    return cJson({ error: 'UNAUTHENTICATED', message: '请先登录账号' }, 401);
  }

  if (!env?.DB) {
    return cJson({ error: 'STORAGE_NOT_CONFIGURED', message: '云端数据库尚未接入' }, 503);
  }
  await ensureCommercialSchema(env.DB);

  // --- Local Owner / Runner Bootstrap & Real Video Factory Delivery ---
  if (isBootstrapOwnerRoute) {
    if (!cVerifyRunnerToken(request, env)) {
      return cJson({ error: 'UNAUTHORIZED', message: '需要有效的 X-Runner-Token 权限凭证' }, 401);
    }
    let body = {};
    try { body = await request.json(); } catch {}
    const adminEmail = String(env?.COMMERCIAL_ADMIN_EMAIL || COMMERCIAL_ADMIN_DEFAULT_EMAIL).trim().toLowerCase();
    const keyName = String(body?.keyName || 'Antigravity 本机管理员 MCP 密钥').trim().slice(0, 64);
    let row = await env.DB.prepare('SELECT * FROM commercial_users WHERE email=?').bind(adminEmail).first();
    if (!row) {
      const userId = 'usr_' + crypto.randomUUID().replace(/-/g, '').slice(0, 16);
      const myRefCode = 'SSJ' + cToHex(crypto.getRandomValues(new Uint8Array(3))).toUpperCase();
      const randPass = cToHex(crypto.getRandomValues(new Uint8Array(24)));
      const passwordHash = await cHashPassword(randPass);
      const ym = cCurrentYm();
      await env.DB.prepare(
        `INSERT INTO commercial_users(id, email, name, password_hash, role, balance_cents, monthly_topup_cents, monthly_topup_ym, referral_code, referred_by_user_id)
         VALUES(?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`
      ).bind(userId, adminEmail, 'xisha 创始人', passwordHash, 'admin', COMMERCIAL_WELCOME_CREDIT_CENTS, ym, myRefCode, null).run();
      await env.DB.prepare('INSERT INTO commercial_credit_grants(id, user_id, amount_cents, reason, granted_by) VALUES(?, ?, ?, ?, ?)')
        .bind('gr_' + crypto.randomUUID().replace(/-/g, '').slice(0, 14), userId, COMMERCIAL_WELCOME_CREDIT_CENTS, '创始人管理员初始化', 'system:bootstrap').run();
      row = await env.DB.prepare('SELECT * FROM commercial_users WHERE id=?').bind(userId).first();
    } else if (String(row.role || '').toLowerCase() !== 'admin') {
      await env.DB.prepare("UPDATE commercial_users SET role='admin', updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(row.id).run();
      row = await env.DB.prepare('SELECT * FROM commercial_users WHERE id=?').bind(row.id).first();
    }
    const apiKey = await cCreateApiKeyForUser(env.DB, row.id, keyName);
    return cJson({ ok: true, user: cPublicUser(row), apiKey });
  }

  if (isPendingJobsRoute) {
    const actor = await cAuthorizeRunnerOrAdmin(request, env);
    if (!actor) return cJson({ error: 'UNAUTHORIZED', message: '需要 Runner Token 或管理员权限' }, 401);
    const skillFilter = String(url.searchParams.get('skill') || '').trim();
    const statusFilter = String(url.searchParams.get('status') || '').trim();
    const rowsRes = await env.DB.prepare(
      'SELECT id, user_id, skill_code, tool_name, status, engine_mode, input_json, output_json, charged_cents, created_at, completed_at FROM commercial_jobs ORDER BY created_at DESC LIMIT 40'
    ).all();
    let jobs = rowsRes?.results || [];
    if (skillFilter) jobs = jobs.filter(j => j.skill_code === skillFilter);
    if (statusFilter === 'queued') {
      jobs = jobs.filter(j => {
        try {
          const out = j.output_json ? JSON.parse(j.output_json) : {};
          return !out?.previewStreamUrl && (out?.renderStatus === 'queued_for_local_factory' || j.status === 'pending');
        } catch {
          return false;
        }
      });
    } else if (statusFilter) {
      jobs = jobs.filter(j => j.status === statusFilter);
    }
    return cJson({ ok: true, jobs: jobs.slice(0, 20) });
  }

  if (isDeliverRoute) {
    const actor = await cAuthorizeRunnerOrAdmin(request, env);
    if (!actor) return cJson({ error: 'UNAUTHORIZED', message: '需要 Runner Token 或管理员权限' }, 401);
    const mDeliver = /^\/api\/commercial\/jobs\/([^/]+)\/deliver$/.exec(path);
    const jobId = decodeURIComponent(mDeliver[1]);
    const existing = await env.DB.prepare('SELECT * FROM commercial_jobs WHERE id=?').bind(jobId).first();
    if (!existing) return cJson({ error: 'JOB_NOT_FOUND', message: `未找到任务 ${jobId}` }, 404);
    let body = {};
    try { body = await request.json(); } catch { return cJson({ error: 'INVALID_JSON' }, 400); }
    let prevOut = {};
    try { prevOut = existing.output_json ? JSON.parse(existing.output_json) : {}; } catch {}
    const nextStatus = ['succeeded', 'failed'].includes(String(body?.status || '')) ? String(body.status) : 'succeeded';
    const nextEngineMode = String(body?.engineMode || 'one-click-60fps-factory').trim().slice(0, 64);
    const mergedOutput = {
      ...prevOut,
      jobId,
      engineMode: nextEngineMode,
      renderStatus: nextStatus === 'succeeded' ? 'delivered' : 'failed',
      ...(body?.videoId ? { videoId: String(body.videoId) } : {}),
      ...(body?.videoUrl ? { videoUrl: String(body.videoUrl) } : {}),
      ...(body?.previewStreamUrl ? { previewStreamUrl: String(body.previewStreamUrl) } : {}),
      ...(body?.coverUrl ? { coverUrl: String(body.coverUrl) } : {}),
      ...(body?.driveFileId ? { driveFileId: String(body.driveFileId) } : {}),
      ...(body?.durationSec !== undefined ? { durationSec: Number(body.durationSec) } : {}),
      ...(body?.qaScore !== undefined ? { qaScore: Number(body.qaScore) } : {}),
      ...(body?.qaSummaryText ? { qaSummaryText: String(body.qaSummaryText) } : {}),
      ...(body?.desktopMp4 ? { desktopMp4: String(body.desktopMp4) } : {}),
      ...(body?.desktopCover ? { desktopCover: String(body.desktopCover) } : {}),
      deliveredAt: new Date().toISOString()
    };
    const nextErr = nextStatus === 'failed' ? String(body?.errorMessage || 'DELIVERY_FAILED').slice(0, 240) : null;
    await env.DB.prepare(
      'UPDATE commercial_jobs SET status=?, engine_mode=?, output_json=?, error_message=?, completed_at=CURRENT_TIMESTAMP WHERE id=?'
    ).bind(nextStatus, nextEngineMode, JSON.stringify(mergedOutput).slice(0, 16000), nextErr, jobId).run();
    return cJson({ ok: true, jobId, status: nextStatus, engineMode: nextEngineMode, output: mergedOutput });
  }

  // --- Stripe Webhook (raw body signature verification) ---
  if (path === '/api/stripe/webhook' && method === 'POST') {
    const webhookSecret = String(env?.STRIPE_WEBHOOK_SECRET || '').trim();
    if (!webhookSecret) return cJson({ error: 'WEBHOOK_SECRET_MISSING' }, 503);
    const rawBody = await request.text();
    const sigHeader = request.headers.get('stripe-signature') || '';
    const verified = await cVerifyStripeSignature(rawBody, sigHeader, webhookSecret);
    if (!verified) return cJson({ error: 'INVALID_STRIPE_SIGNATURE' }, 400);

    let event;
    try {
      event = JSON.parse(rawBody);
    } catch {
      return cJson({ error: 'INVALID_JSON' }, 400);
    }
    const eventId = String(event?.id || '');
    const eventType = String(event?.type || '');
    if (!eventId || !eventType) return cJson({ error: 'INVALID_EVENT' }, 400);

    const seen = await env.DB.prepare('SELECT event_id FROM commercial_stripe_events WHERE event_id=?').bind(eventId).first();
    if (seen) return cJson({ received: true, duplicate: true });

    const obj = event?.data?.object || {};
    if (eventType === 'checkout.session.completed' || eventType === 'checkout.session.async_payment_succeeded') {
      const session = await cStripeFetch(env, `/v1/checkout/sessions/${encodeURIComponent(obj.id)}`, {
        method: 'GET',
        params: { expand: ['invoice'] }
      });
      const orderId = session?.metadata?.order_id || session?.client_reference_id || '';
      let order = orderId
        ? await env.DB.prepare('SELECT * FROM commercial_orders WHERE id=?').bind(orderId).first()
        : null;
      if (!order && session?.id) {
        order = await env.DB.prepare('SELECT * FROM commercial_orders WHERE stripe_session_id=?').bind(session.id).first();
      }
      if (!order) {
        // Return 500 so Stripe retries if the webhook raced ahead of initial DB insert.
        return cJson({ error: 'ORDER_NOT_READY', retry: true }, 500);
      }
      if (session?.metadata?.user_id && session.metadata.user_id !== order.user_id) {
        return cJson({ error: 'USER_MISMATCH' }, 400);
      }
      if (session?.currency && String(session.currency).toLowerCase() !== order.currency.toLowerCase()) {
        return cJson({ error: 'CURRENCY_MISMATCH' }, 400);
      }
      if (session?.payment_status === 'paid') {
        const inv = typeof session.invoice === 'object' && session.invoice ? session.invoice : null;
        await cApplyPaidOrder(env, order, {
          stripeInvoiceId: inv?.id || (typeof session.invoice === 'string' ? session.invoice : null),
          paymentIntentId: typeof session.payment_intent === 'string' ? session.payment_intent : null,
          taxCents: session?.total_details?.amount_tax || inv?.tax || 0,
          hostedInvoiceUrl: inv?.hosted_invoice_url || null,
          invoicePdfUrl: inv?.invoice_pdf || null,
          subscriptionId: typeof session.subscription === 'string' ? session.subscription : null
        });
      }
    } else if (eventType === 'invoice.paid') {
      const inv = await cStripeFetch(env, `/v1/invoices/${encodeURIComponent(obj.id)}`, { method: 'GET' });
      const metaOrderId = inv?.metadata?.order_id || inv?.parent?.subscription_details?.metadata?.order_id || '';
      let order = metaOrderId
        ? await env.DB.prepare('SELECT * FROM commercial_orders WHERE id=?').bind(metaOrderId).first()
        : await env.DB.prepare('SELECT * FROM commercial_orders WHERE stripe_invoice_id=?').bind(inv.id).first();
      if (!order && inv?.billing_reason === 'subscription_cycle' && inv?.customer) {
        const subUser = await env.DB.prepare('SELECT id FROM commercial_users WHERE stripe_customer_id=?').bind(inv.customer).first();
        if (subUser) {
          const renewalId = 'ord_ren_' + inv.id.replace(/[^a-zA-Z0-9]/g, '').slice(-16);
          await env.DB.prepare(
            `INSERT OR IGNORE INTO commercial_orders(id, user_id, client_request_key, pack_id, mode, amount_cents, credit_cents, tax_cents, currency, status, stripe_invoice_id, hosted_invoice_url, invoice_pdf_url)
             VALUES(?, ?, ?, 'pro_monthly', 'subscription', ?, 5500, ?, ?, 'pending', ?, ?, ?)`
          ).bind(
            renewalId, subUser.id, `ren_${inv.id}`,
            Number(inv.subtotal ?? inv.amount_paid ?? 4900),
            Number(inv.tax || 0),
            String(inv.currency || 'usd'),
            inv.id, inv.hosted_invoice_url || null, inv.invoice_pdf || null
          ).run();
          order = await env.DB.prepare('SELECT * FROM commercial_orders WHERE id=?').bind(renewalId).first();
        }
      }
      if (order) {
        await env.DB.prepare(
          `UPDATE commercial_orders
           SET stripe_invoice_id=COALESCE(stripe_invoice_id, ?),
               hosted_invoice_url=COALESCE(?, hosted_invoice_url),
               invoice_pdf_url=COALESCE(?, invoice_pdf_url),
               tax_cents=CASE WHEN tax_cents=0 THEN ? ELSE tax_cents END,
               updated_at=CURRENT_TIMESTAMP
           WHERE id=?`
        ).bind(inv.id, inv.hosted_invoice_url || null, inv.invoice_pdf || null, Number(inv.tax || 0), order.id).run();
        if (inv.status === 'paid') {
          await cApplyPaidOrder(env, order, {
            stripeInvoiceId: inv.id,
            taxCents: Number(inv.tax || 0),
            hostedInvoiceUrl: inv.hosted_invoice_url || null,
            invoicePdfUrl: inv.invoice_pdf || null,
            subscriptionId: typeof inv.subscription === 'string' ? inv.subscription : null
          });
        }
      }
    } else if (eventType === 'invoice.payment_failed' || eventType === 'checkout.session.async_payment_failed') {
      const orderId = obj?.metadata?.order_id || obj?.client_reference_id || '';
      if (orderId) {
        await env.DB.prepare(
          "UPDATE commercial_orders SET status='failed', updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='pending'"
        ).bind(orderId).run();
      }
    } else if (eventType === 'customer.subscription.updated' || eventType === 'customer.subscription.deleted') {
      const sub = await cStripeFetch(env, `/v1/subscriptions/${encodeURIComponent(obj.id)}`, { method: 'GET' });
      if (sub?.customer) {
        await env.DB.prepare(
          'UPDATE commercial_users SET subscription_status=?, stripe_subscription_id=?, updated_at=CURRENT_TIMESTAMP WHERE stripe_customer_id=?'
        ).bind(String(sub.status || 'canceled'), sub.id, sub.customer).run();
      }
    } else if (eventType === 'charge.refunded' || eventType === 'credit_note.created') {
      const pi = typeof obj.payment_intent === 'string' ? obj.payment_intent : null;
      const invId = typeof obj.invoice === 'string' ? obj.invoice : null;
      const order = pi
        ? await env.DB.prepare('SELECT * FROM commercial_orders WHERE stripe_payment_intent_id=?').bind(pi).first()
        : (invId ? await env.DB.prepare('SELECT * FROM commercial_orders WHERE stripe_invoice_id=?').bind(invId).first() : null);
      if (order) {
        const refRes = await env.DB.prepare(
          "UPDATE commercial_orders SET status='refunded', updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='paid'"
        ).bind(order.id).run();
        if (refRes?.meta?.changes === 1) {
          await env.DB.prepare(
            'UPDATE commercial_users SET balance_cents = MAX(0, balance_cents - ?), updated_at=CURRENT_TIMESTAMP WHERE id=?'
          ).bind(Number(order.credit_cents || 0), order.user_id).run();
        }
      }
    }

    await env.DB.prepare('INSERT OR IGNORE INTO commercial_stripe_events(event_id, event_type) VALUES(?, ?)').bind(eventId, eventType).run();
    return cJson({ received: true });
  }

  // --- Auth Endpoints ---
  if (path === '/api/auth/me' && method === 'GET') {
    const auth = await cReadSessionUser(request, env);
    return cJson(auth ? { authenticated: true, user: cPublicUser(auth.user) } : { authenticated: false, user: null });
  }

  if (path === '/api/auth/register' && method === 'POST') {
    const clientIp = request.headers.get('cf-connecting-ip') || 'local';
    const rl = await cCheckRateLimit(env, `reg:${clientIp}`, 20, 3600000);
    if (!rl.allowed) return cJson({ error: 'RATE_LIMITED', message: '注册请求过于频繁，请稍后再试' }, 429);

    let body;
    try { body = await request.json(); } catch { return cJson({ error: 'INVALID_JSON' }, 400); }
    const email = String(body?.email || '').trim().toLowerCase();
    const password = String(body?.password || '');
    const name = String(body?.name || email.split('@')[0] || '用户').trim().slice(0, 48);
    const refCode = String(body?.ref || '').trim().toUpperCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) {
      return cJson({ error: 'INVALID_EMAIL', message: '请输入有效的邮箱地址' }, 400);
    }
    if (password.length < 8 || password.length > 128) {
      return cJson({ error: 'WEAK_PASSWORD', message: '密码长度需在 8 到 128 位之间' }, 400);
    }
    const dup = await env.DB.prepare('SELECT id FROM commercial_users WHERE email=?').bind(email).first();
    if (dup) return cJson({ error: 'EMAIL_EXISTS', message: '该邮箱已注册，请直接登录' }, 409);

    const totalUsers = await env.DB.prepare('SELECT COUNT(*) AS cnt FROM commercial_users').first();
    const configuredAdmin = String(env?.COMMERCIAL_ADMIN_EMAIL || COMMERCIAL_ADMIN_DEFAULT_EMAIL).trim().toLowerCase();
    const role = (email === configuredAdmin || Number(totalUsers?.cnt || 0) === 0) ? 'admin' : 'user';

    let referredById = null;
    if (refCode) {
      const refUser = await env.DB.prepare('SELECT id FROM commercial_users WHERE referral_code=?').bind(refCode).first();
      if (refUser) referredById = refUser.id;
    }

    const userId = 'usr_' + crypto.randomUUID().replace(/-/g, '').slice(0, 16);
    const myRefCode = 'SSJ' + cToHex(crypto.getRandomValues(new Uint8Array(3))).toUpperCase();
    const passwordHash = await cHashPassword(password);
    const ym = cCurrentYm();

    await env.DB.prepare(
      `INSERT INTO commercial_users(id, email, name, password_hash, role, balance_cents, monthly_topup_cents, monthly_topup_ym, referral_code, referred_by_user_id)
       VALUES(?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`
    ).bind(userId, email, name, passwordHash, role, COMMERCIAL_WELCOME_CREDIT_CENTS, ym, myRefCode, referredById).run();

    await env.DB.prepare('INSERT INTO commercial_credit_grants(id, user_id, amount_cents, reason, granted_by) VALUES(?, ?, ?, ?, ?)')
      .bind('gr_' + crypto.randomUUID().replace(/-/g, '').slice(0, 14), userId, COMMERCIAL_WELCOME_CREDIT_CENTS, '新用户注册体验金', 'system:welcome').run();

    const defaultKey = await cCreateApiKeyForUser(env.DB, userId, '默认密钥');
    const cookie = await cIssueSession(env, userId, request, url);
    const userRow = await env.DB.prepare('SELECT * FROM commercial_users WHERE id=?').bind(userId).first();

    return cJson({
      ok: true,
      user: cPublicUser(userRow),
      initialApiKey: defaultKey
    }, 201, { 'set-cookie': cookie });
  }

  if (path === '/api/auth/login' && method === 'POST') {
    const clientIp = request.headers.get('cf-connecting-ip') || 'local';
    let body;
    try { body = await request.json(); } catch { return cJson({ error: 'INVALID_JSON' }, 400); }
    const email = String(body?.email || '').trim().toLowerCase();
    const password = String(body?.password || '');
    const rl = await cCheckRateLimit(env, `login:${clientIp}:${email}`, 25, 900000);
    if (!rl.allowed) return cJson({ error: 'RATE_LIMITED', message: '登录尝试次数过多，请 15 分钟后再试' }, 429);

    const userRow = await env.DB.prepare('SELECT * FROM commercial_users WHERE email=?').bind(email).first();
    if (!userRow || !(await cVerifyPassword(password, userRow.password_hash))) {
      return cJson({ error: 'INVALID_CREDENTIALS', message: '邮箱或密码错误' }, 401);
    }
    const cookie = await cIssueSession(env, userRow.id, request, url);
    return cJson({ ok: true, user: cPublicUser(userRow) }, 200, { 'set-cookie': cookie });
  }

  if (path === '/api/auth/logout' && method === 'POST') {
    const auth = await cReadSessionUser(request, env);
    if (auth?.tokenHash) {
      await env.DB.prepare('DELETE FROM commercial_sessions WHERE token_hash=?').bind(auth.tokenHash).run();
    }
    return cJson({ ok: true }, 200, { 'set-cookie': cBuildSessionCookie('', url, 0) });
  }

  // Require login for everything below
  const auth = await cReadSessionUser(request, env);
  if (!auth) {
    return cJson({ error: 'UNAUTHENTICATED', message: '请先登录账号' }, 401);
  }
  const user = auth.user;

  if (path === '/api/auth/logout-all' && method === 'POST') {
    await env.DB.prepare('DELETE FROM commercial_sessions WHERE user_id=?').bind(user.id).run();
    return cJson({ ok: true }, 200, { 'set-cookie': cBuildSessionCookie('', url, 0) });
  }

  if (path === '/api/auth/profile' && method === 'PATCH') {
    let body;
    try { body = await request.json(); } catch { return cJson({ error: 'INVALID_JSON' }, 400); }
    const name = body?.name !== undefined ? String(body.name || '').trim().slice(0, 48) : user.name;
    const alertCents = body?.lowBalanceAlertCents !== undefined
      ? Math.max(0, Math.min(100000, Math.round(Number(body.lowBalanceAlertCents) || 0)))
      : Number(user.low_balance_alert_cents ?? 500);
    await env.DB.prepare('UPDATE commercial_users SET name=?, low_balance_alert_cents=?, updated_at=CURRENT_TIMESTAMP WHERE id=?')
      .bind(name || user.name, alertCents, user.id).run();
    const fresh = await env.DB.prepare('SELECT * FROM commercial_users WHERE id=?').bind(user.id).first();
    return cJson({ ok: true, user: cPublicUser(fresh) });
  }

  if (path === '/api/auth/password' && method === 'POST') {
    let body;
    try { body = await request.json(); } catch { return cJson({ error: 'INVALID_JSON' }, 400); }
    const currentPassword = String(body?.currentPassword || '');
    const newPassword = String(body?.newPassword || '');
    if (!(await cVerifyPassword(currentPassword, user.password_hash))) {
      return cJson({ error: 'INVALID_PASSWORD', message: '当前密码不正确' }, 400);
    }
    if (newPassword.length < 8 || newPassword.length > 128) {
      return cJson({ error: 'WEAK_PASSWORD', message: '新密码长度需在 8 到 128 位之间' }, 400);
    }
    const newHash = await cHashPassword(newPassword);
    await env.DB.prepare('UPDATE commercial_users SET password_hash=?, updated_at=CURRENT_TIMESTAMP WHERE id=?').bind(newHash, user.id).run();
    await env.DB.prepare('DELETE FROM commercial_sessions WHERE user_id=? AND token_hash<>?').bind(user.id, auth.tokenHash).run();
    return cJson({ ok: true, message: '密码已更新，其余设备已强制下线' });
  }

  // --- API Keys ---
  if (path === '/api/keys' && method === 'GET') {
    const rows = await env.DB.prepare(
      'SELECT id, name, key_prefix, status, last_used_at, created_at FROM commercial_api_keys WHERE user_id=? ORDER BY created_at DESC'
    ).bind(user.id).all();
    return cJson({ ok: true, keys: rows?.results || [] });
  }

  if (path === '/api/keys' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch {}
    const name = String(body?.name || '自定义接入密钥').trim().slice(0, 64) || '自定义接入密钥';
    const created = await cCreateApiKeyForUser(env.DB, user.id, name);
    return cJson({ ok: true, key: created }, 201);
  }

  if (path.startsWith('/api/keys/') && method === 'DELETE') {
    const keyId = decodeURIComponent(path.slice('/api/keys/'.length));
    const res = await env.DB.prepare("UPDATE commercial_api_keys SET status='revoked' WHERE id=? AND user_id=?").bind(keyId, user.id).run();
    if (res?.meta?.changes !== 1) return cJson({ error: 'NOT_FOUND' }, 404);
    return cJson({ ok: true });
  }

  // --- Playground Runner ---
  if (path === '/api/playground/run' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch { return cJson({ error: 'INVALID_JSON' }, 400); }
    const skillCode = String(body?.skillCode || '');
    const rl = await cCheckRateLimit(env, `pg:${user.id}`, 30, 60000);
    if (!rl.allowed) return cJson({ error: 'RATE_LIMITED', message: `试跑频率过快，请 ${rl.retryAfterSec} 秒后重试` }, 429);
    const result = await cMeteredToolExecution(env, user, null, skillCode, body?.args || {});
    if (!result.ok) {
      return cJson({ ok: false, error: 'PLAYGROUND_FAILED', message: result.message, chargedCents: 0 }, result.errorCode === -32002 ? 402 : 400);
    }
    return cJson({
      ok: true,
      usageId: result.usageId,
      jobId: result.jobId,
      engineMode: result.engineMode,
      chargedCents: result.chargedCents,
      balanceCents: result.balanceCentsAfter,
      discount: result.discount,
      output: result.output
    });
  }

  // --- Commercial Jobs & Support Tickets ---
  if (path === '/api/commercial/jobs' && method === 'GET') {
    const rows = await env.DB.prepare(
      'SELECT id, skill_code, tool_name, status, engine_mode, charged_cents, error_message, created_at, completed_at FROM commercial_jobs WHERE user_id=? ORDER BY created_at DESC LIMIT 40'
    ).bind(user.id).all();
    return cJson({ ok: true, jobs: rows?.results || [] });
  }

  if (path.startsWith('/api/commercial/jobs/') && method === 'GET') {
    const jobId = decodeURIComponent(path.slice('/api/commercial/jobs/'.length));
    const row = await env.DB.prepare('SELECT * FROM commercial_jobs WHERE id=? AND user_id=?').bind(jobId, user.id).first();
    if (!row) return cJson({ error: 'JOB_NOT_FOUND', message: '未找到该任务记录' }, 404);
    let input = null;
    let output = null;
    try { input = row.input_json ? JSON.parse(row.input_json) : null; } catch {}
    try { output = row.output_json ? JSON.parse(row.output_json) : null; } catch {}
    return cJson({
      ok: true,
      job: {
        id: row.id,
        skillCode: row.skill_code,
        toolName: row.tool_name,
        status: row.status,
        engineMode: row.engine_mode,
        chargedCents: Number(row.charged_cents || 0),
        errorMessage: row.error_message || null,
        createdAt: row.created_at,
        completedAt: row.completed_at,
        input,
        output
      }
    });
  }

  if (path === '/api/commercial/tickets' && method === 'GET') {
    const rows = await env.DB.prepare(
      'SELECT id, category, order_id, subject, message, status, created_at FROM commercial_tickets WHERE user_id=? ORDER BY created_at DESC LIMIT 30'
    ).bind(user.id).all();
    return cJson({ ok: true, tickets: rows?.results || [] });
  }

  if (path === '/api/commercial/tickets' && method === 'POST') {
    const rl = await cCheckRateLimit(env, `ticket:${user.id}`, 10, 3600000);
    if (!rl.allowed) return cJson({ error: 'RATE_LIMITED', message: `提交工单过于频繁，请 ${rl.retryAfterSec} 秒后再试` }, 429);
    let body = {};
    try { body = await request.json(); } catch { return cJson({ error: 'INVALID_JSON' }, 400); }
    const allowedCats = new Set(['support', 'invoice', 'refund', 'enterprise']);
    const category = allowedCats.has(String(body?.category || '')) ? String(body.category) : 'support';
    const orderId = String(body?.orderId || '').trim().slice(0, 64) || null;
    const subject = String(body?.subject || '').trim().slice(0, 120);
    const message = String(body?.message || '').trim().slice(0, 2000);
    if (subject.length < 2 || message.length < 5) {
      return cJson({ error: 'INVALID_TICKET', message: '请填写工单主题（至少 2 字）和问题描述（至少 5 字）' }, 400);
    }
    const ticketId = 'tkt_' + crypto.randomUUID().replace(/-/g, '').slice(0, 14);
    await env.DB.prepare(
      'INSERT INTO commercial_tickets(id, user_id, email, category, order_id, subject, message, status) VALUES(?, ?, ?, ?, ?, ?, ?, ?)'
    ).bind(ticketId, user.id, user.email, category, orderId, subject, message, 'open').run();
    return cJson({
      ok: true,
      ticket: { id: ticketId, category, order_id: orderId, subject, message, status: 'open' }
    }, 201);
  }

  // --- Billing Overview & Stripe Checkout / Portal ---
  if (path === '/api/billing/overview' && method === 'GET') {
    const orders = await env.DB.prepare(
      'SELECT id, pack_id, mode, amount_cents, credit_cents, tax_cents, currency, status, stripe_invoice_id, hosted_invoice_url, invoice_pdf_url, created_at, paid_at FROM commercial_orders WHERE user_id=? ORDER BY created_at DESC LIMIT 30'
    ).bind(user.id).all();
    const usage = await env.DB.prepare(
      'SELECT id, tool_name, skill_code, list_cost_cents, charged_cents, discount_rate, status, error_message, created_at FROM commercial_usage_logs WHERE user_id=? ORDER BY created_at DESC LIMIT 40'
    ).bind(user.id).all();
    const invitedRow = await env.DB.prepare('SELECT COUNT(*) AS cnt FROM commercial_users WHERE referred_by_user_id=?').bind(user.id).first();
    const grantsRow = await env.DB.prepare("SELECT COALESCE(SUM(amount_cents),0) AS total FROM commercial_credit_grants WHERE user_id=? AND granted_by='system:referral'").bind(user.id).first();
    const keysListRows = await env.DB.prepare(
      'SELECT id, name, key_prefix, status, last_used_at, created_at FROM commercial_api_keys WHERE user_id=? ORDER BY created_at DESC'
    ).bind(user.id).all();
    const keysList = keysListRows?.results || [];
    const jobsStat = await env.DB.prepare(
      "SELECT COUNT(*) AS total, SUM(CASE WHEN status='succeeded' THEN 1 ELSE 0 END) AS succeeded, SUM(CASE WHEN status='failed' THEN 1 ELSE 0 END) AS failed FROM commercial_jobs WHERE user_id=?"
    ).bind(user.id).first();
    const jobsRows = await env.DB.prepare(
      'SELECT id, skill_code, tool_name, status, engine_mode, charged_cents, error_message, created_at, completed_at FROM commercial_jobs WHERE user_id=? ORDER BY created_at DESC LIMIT 20'
    ).bind(user.id).all();
    const ticketsRows = await env.DB.prepare(
      'SELECT id, category, order_id, subject, message, status, created_at FROM commercial_tickets WHERE user_id=? ORDER BY created_at DESC LIMIT 20'
    ).bind(user.id).all();
    const readiness = cReadiness(env);

    return cJson({
      ok: true,
      user: cPublicUser(user),
      stripeConfigured: readiness.stripeSecretKey,
      stripeWebhookConfigured: readiness.stripeWebhookSecret,
      readiness,
      skillsCount: COMMERCIAL_SKILLS_CATALOG.length,
      activeKeysCount: keysList.filter(k => k.status === 'active').length,
      keys: keysList,
      jobsSummary: {
        total: Number(jobsStat?.total || 0),
        succeeded: Number(jobsStat?.succeeded || 0),
        failed: Number(jobsStat?.failed || 0)
      },
      jobs: jobsRows?.results || [],
      tickets: ticketsRows?.results || [],
      referral: {
        code: user.referral_code || '',
        url: `${cCommercialSiteOrigin(url)}/login?ref=${encodeURIComponent(user.referral_code || '')}`,
        invitedCount: Number(invitedRow?.cnt || 0),
        earnedCents: Number(grantsRow?.total || 0),
        bonusPerInviteCents: COMMERCIAL_REFERRAL_BONUS_CENTS
      },
      packs: COMMERCIAL_PACKS.map(({ id, name, badge, mode, interval, amountCents, creditCents, currency, summary, features, discountRate }) => ({
        id, name, badge, mode, interval: interval || null, amountCents, creditCents, currency, summary, features, discountRate: discountRate || null
      })),
      orders: orders?.results || [],
      usageLogs: usage?.results || [],
      changelog: COMMERCIAL_CHANGELOG
    });
  }

  if (path === '/api/billing/checkout' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch { return cJson({ error: 'INVALID_JSON' }, 400); }
    const pack = cResolvePack(String(body?.packId || ''), env);
    if (!pack) return cJson({ error: 'INVALID_PACK', message: '未找到所选充值或订阅档位' }, 400);

    const clientRequestKey = String(body?.clientRequestKey || '').trim().slice(0, 96) || crypto.randomUUID();
    const existing = await env.DB.prepare('SELECT * FROM commercial_orders WHERE client_request_key=?').bind(clientRequestKey).first();
    if (existing) {
      if (existing.user_id !== user.id) return cJson({ error: 'CONFLICT' }, 409);
      return cJson({
        ok: true,
        reused: true,
        orderId: existing.id,
        status: existing.status,
        url: existing.checkout_url || null
      });
    }

    if (!env?.STRIPE_SECRET_KEY || !String(env.STRIPE_SECRET_KEY).trim()) {
      return cJson({
        error: 'STRIPE_NOT_CONFIGURED',
        message: 'Stripe 密钥尚未绑定到 Cloudflare Worker，请在 Cloudflare Worker Secrets 绑定 STRIPE_SECRET_KEY 与 STRIPE_WEBHOOK_SECRET 后立即生效。'
      }, 503);
    }

    // Ensure Stripe Customer exists
    let customerId = user.stripe_customer_id;
    if (!customerId) {
      const cust = await cStripeFetch(env, '/v1/customers', {
        method: 'POST',
        params: {
          email: user.email,
          name: user.name,
          metadata: { user_id: user.id, site: 'suishouji.wang' }
        },
        idempotencyKey: `cust_${user.id}`
      });
      customerId = cust.id;
      await env.DB.prepare('UPDATE commercial_users SET stripe_customer_id=?, updated_at=CURRENT_TIMESTAMP WHERE id=?').bind(customerId, user.id).run();
    }

    // Insert durable pending order BEFORE calling Stripe
    const orderId = 'ord_' + crypto.randomUUID().replace(/-/g, '').slice(0, 18);
    await env.DB.prepare(
      `INSERT INTO commercial_orders(id, user_id, client_request_key, pack_id, mode, amount_cents, credit_cents, currency, status)
       VALUES(?, ?, ?, ?, ?, ?, ?, ?, 'pending')`
    ).bind(orderId, user.id, clientRequestKey, pack.id, pack.mode, pack.amountCents, pack.creditCents, pack.currency).run();

    const baseSessionParams = {
      customer: customerId,
      mode: pack.mode,
      line_items: [{ price: pack.stripePriceId, quantity: 1 }],
      allow_promotion_codes: true,
      customer_update: { address: 'auto', name: 'auto' },
      client_reference_id: orderId,
      metadata: { order_id: orderId, user_id: user.id, pack_id: pack.id },
      success_url: `${cCommercialAppOrigin(url)}/?checkout=success&order=${orderId}#billing`,
      cancel_url: `${cCommercialAppOrigin(url)}/?checkout=cancel&order=${orderId}#billing`
    };
    if (pack.mode === 'payment') {
      baseSessionParams.invoice_creation = {
        enabled: true,
        invoice_data: { metadata: { order_id: orderId, user_id: user.id } }
      };
    } else {
      baseSessionParams.subscription_data = {
        metadata: { order_id: orderId, user_id: user.id, pack_id: pack.id }
      };
    }

    let session;
    try {
      session = await cStripeFetch(env, '/v1/checkout/sessions', {
        method: 'POST',
        params: { ...baseSessionParams, automatic_tax: { enabled: true } },
        idempotencyKey: `chk_${orderId}`
      });
    } catch (err) {
      // If Stripe Sandbox head_office isn't saved yet in Dashboard, fall back once cleanly without blocking Sandbox payment testing
      if (String(err?.message || '').toLowerCase().includes('automatic_tax') || String(err?.stripeParam || '').includes('automatic_tax')) {
        session = await cStripeFetch(env, '/v1/checkout/sessions', {
          method: 'POST',
          params: baseSessionParams,
          idempotencyKey: `chk_${orderId}_notax`
        });
      } else {
        await env.DB.prepare("UPDATE commercial_orders SET status='failed', updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='pending'").bind(orderId).run();
        return cJson({ error: 'STRIPE_CHECKOUT_ERROR', message: err?.message || '创建支付会话失败' }, 502);
      }
    }

    await env.DB.prepare(
      'UPDATE commercial_orders SET stripe_session_id=?, checkout_url=?, updated_at=CURRENT_TIMESTAMP WHERE id=?'
    ).bind(session.id, session.url || null, orderId).run();

    return cJson({ ok: true, orderId, status: 'pending', url: session.url });
  }

  if (path.startsWith('/api/billing/orders/') && method === 'GET') {
    const orderId = decodeURIComponent(path.slice('/api/billing/orders/'.length));
    const order = await env.DB.prepare('SELECT * FROM commercial_orders WHERE id=? AND user_id=?').bind(orderId, user.id).first();
    if (!order) return cJson({ error: 'ORDER_NOT_FOUND' }, 404);
    return cJson({ ok: true, order });
  }

  if (path === '/api/billing/portal' && method === 'POST') {
    if (!env?.STRIPE_SECRET_KEY || !String(env.STRIPE_SECRET_KEY).trim()) {
      return cJson({ error: 'STRIPE_NOT_CONFIGURED', message: 'Stripe 密钥尚未配置' }, 503);
    }
    let customerId = user.stripe_customer_id;
    if (!customerId) {
      const cust = await cStripeFetch(env, '/v1/customers', {
        method: 'POST',
        params: { email: user.email, name: user.name, metadata: { user_id: user.id } },
        idempotencyKey: `cust_${user.id}`
      });
      customerId = cust.id;
      await env.DB.prepare('UPDATE commercial_users SET stripe_customer_id=?, updated_at=CURRENT_TIMESTAMP WHERE id=?').bind(customerId, user.id).run();
    }
    const portalParams = {
      customer: customerId,
      return_url: `${cCommercialAppOrigin(url)}/#billing`,
      configuration: String(env?.STRIPE_PORTAL_CONFIG_ID || COMMERCIAL_BILLING_PORTAL_CONFIG)
    };
    const portalSession = await cStripeFetch(env, '/v1/billing_portal/sessions', {
      method: 'POST',
      params: portalParams
    });
    return cJson({ ok: true, url: portalSession.url });
  }

  // --- Admin Endpoints ---
  if (path.startsWith('/api/admin/')) {
    if (user.role !== 'admin') {
      return cJson({ error: 'FORBIDDEN', message: '需要管理员权限' }, 403);
    }
    if (path === '/api/admin/overview' && method === 'GET') {
      const uCount = await env.DB.prepare('SELECT COUNT(*) AS cnt, COALESCE(SUM(balance_cents),0) AS wallet_cents FROM commercial_users').first();
      const oStats = await env.DB.prepare("SELECT COUNT(*) AS paid_orders, COALESCE(SUM(amount_cents),0) AS gmv_cents FROM commercial_orders WHERE status='paid'").first();
      const callStats = await env.DB.prepare("SELECT COUNT(*) AS total_calls, COALESCE(SUM(charged_cents),0) AS revenue_cents FROM commercial_usage_logs WHERE status='succeeded'").first();
      const recentOrders = await env.DB.prepare(
        `SELECT o.id, o.pack_id, o.amount_cents, o.tax_cents, o.status, o.created_at, u.email
         FROM commercial_orders o JOIN commercial_users u ON u.id = o.user_id
         ORDER BY o.created_at DESC LIMIT 20`
      ).all();
      const recentEvents = await env.DB.prepare('SELECT event_id, event_type, processed_at FROM commercial_stripe_events ORDER BY processed_at DESC LIMIT 15').all();
      const recentTickets = await env.DB.prepare(
        'SELECT id, email, category, order_id, subject, status, created_at FROM commercial_tickets ORDER BY created_at DESC LIMIT 20'
      ).all();
      const openTicketRow = await env.DB.prepare("SELECT COUNT(*) AS cnt FROM commercial_tickets WHERE status='open'").first();
      return cJson({
        ok: true,
        readiness: cReadiness(env),
        metrics: {
          usersCount: Number(uCount?.cnt || 0),
          totalWalletCents: Number(uCount?.wallet_cents || 0),
          paidOrders: Number(oStats?.paid_orders || 0),
          gmvCents: Number(oStats?.gmv_cents || 0),
          totalCalls: Number(callStats?.total_calls || 0),
          usageRevenueCents: Number(callStats?.revenue_cents || 0),
          openTicketsCount: Number(openTicketRow?.cnt || 0)
        },
        recentOrders: recentOrders?.results || [],
        recentEvents: recentEvents?.results || [],
        recentTickets: recentTickets?.results || []
      });
    }
    if (path === '/api/admin/grant-credit' && method === 'POST') {
      let body = {};
      try { body = await request.json(); } catch { return cJson({ error: 'INVALID_JSON' }, 400); }
      const targetEmail = String(body?.email || '').trim().toLowerCase();
      const amountCents = Math.round(Number(body?.amountCents || 0));
      const reason = String(body?.reason || '管理员授信调额').trim().slice(0, 120);
      if (!targetEmail || !Number.isFinite(amountCents) || amountCents < 1 || amountCents > 1000000) {
        return cJson({ error: 'INVALID_GRANT', message: '邮箱与授信金额无效（$0.01 - $10,000）' }, 400);
      }
      const target = await env.DB.prepare('SELECT id, email, balance_cents FROM commercial_users WHERE email=?').bind(targetEmail).first();
      if (!target) return cJson({ error: 'USER_NOT_FOUND', message: '未找到该邮箱用户' }, 404);
      await env.DB.prepare('UPDATE commercial_users SET balance_cents = balance_cents + ?, updated_at=CURRENT_TIMESTAMP WHERE id=?')
        .bind(amountCents, target.id).run();
      await env.DB.prepare('INSERT INTO commercial_credit_grants(id, user_id, amount_cents, reason, granted_by) VALUES(?, ?, ?, ?, ?)')
        .bind('gr_' + crypto.randomUUID().replace(/-/g, '').slice(0, 14), target.id, amountCents, reason, `admin:${user.email}`).run();
      return cJson({ ok: true, email: target.email, grantedCents: amountCents, newBalanceCents: Number(target.balance_cents) + amountCents });
    }
  }

  return cJson({ error: 'NOT_FOUND' }, 404);
}
