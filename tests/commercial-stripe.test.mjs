import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..');

execFileSync('node', ['scripts/build-online.mjs'], { cwd: REPO_ROOT, stdio: 'pipe' });
const worker = (await import(new URL('../build/online-worker.mjs', import.meta.url).href + '?v=' + Date.now())).default;

function createInMemoryD1() {
  const users = new Map();
  const sessions = new Map();
  const keys = new Map();
  const orders = new Map();
  const events = new Map();
  const usage = new Map();
  const jobs = new Map();
  const tickets = new Map();
  const rateLimits = new Map();
  const grants = [];

  function stmt(sql) {
    let args = [];
    const norm = sql.replace(/\s+/g, ' ').trim();
    return {
      bind(...v) { args = v; return this; },
      async first() {
        if (norm.startsWith('SELECT COUNT(*) AS cnt, COALESCE(SUM(balance_cents),0) AS wallet_cents FROM commercial_users')) {
          return { cnt: users.size, wallet_cents: [...users.values()].reduce((s, u) => s + Number(u.balance_cents || 0), 0) };
        }
        if (norm.startsWith('SELECT COUNT(*) AS cnt FROM commercial_users WHERE referred_by_user_id=?')) {
          return { cnt: [...users.values()].filter(u => u.referred_by_user_id === args[0]).length };
        }
        if (norm.startsWith('SELECT COUNT(*) AS cnt FROM commercial_users')) {
          return { cnt: users.size };
        }
        if (norm.startsWith('SELECT id FROM commercial_users WHERE email=?')) {
          const u = [...users.values()].find(x => x.email === args[0]);
          return u ? { id: u.id } : null;
        }
        if (norm.startsWith('SELECT id FROM commercial_users WHERE referral_code=?')) {
          const u = [...users.values()].find(x => x.referral_code === args[0]);
          return u ? { id: u.id } : null;
        }
        if (norm.startsWith('SELECT * FROM commercial_users WHERE email=?')) {
          return [...users.values()].find(x => x.email === args[0]) || null;
        }
        if (norm.startsWith('SELECT * FROM commercial_users WHERE id=?')) {
          return users.get(args[0]) || null;
        }
        if (norm.startsWith('SELECT id, email, balance_cents FROM commercial_users WHERE email=?')) {
          return [...users.values()].find(x => x.email === args[0]) || null;
        }
        if (norm.startsWith('SELECT balance_cents FROM commercial_users WHERE id=?')) {
          const u = users.get(args[0]);
          return u ? { balance_cents: u.balance_cents } : null;
        }
        if (norm.startsWith('SELECT id FROM commercial_users WHERE stripe_customer_id=?')) {
          const u = [...users.values()].find(x => x.stripe_customer_id === args[0]);
          return u ? { id: u.id } : null;
        }
        if (norm.startsWith('SELECT id, monthly_topup_cents, monthly_topup_ym, referred_by_user_id, referral_rewarded FROM commercial_users WHERE id=?')) {
          return users.get(args[0]) || null;
        }
        if (norm.includes('FROM commercial_sessions s JOIN commercial_users u')) {
          const s = sessions.get(args[0]);
          if (!s) return null;
          const u = users.get(s.user_id);
          if (!u) return null;
          return { ...u, session_expires_at: s.expires_at, session_token_hash: s.token_hash };
        }
        if (norm.includes('FROM commercial_api_keys k JOIN commercial_users u')) {
          const k = [...keys.values()].find(x => x.key_hash === args[0]);
          if (!k) return null;
          const u = users.get(k.user_id);
          return u ? { ...u, key_id: k.id, key_status: k.status } : null;
        }
        if (norm.startsWith("SELECT COUNT(*) AS cnt FROM commercial_api_keys WHERE user_id=? AND status='active'")) {
          return { cnt: [...keys.values()].filter(k => k.user_id === args[0] && k.status === 'active').length };
        }
        if (norm.startsWith('SELECT * FROM commercial_orders WHERE client_request_key=?')) {
          return [...orders.values()].find(o => o.client_request_key === args[0]) || null;
        }
        if (norm.startsWith('SELECT * FROM commercial_orders WHERE id=? AND user_id=?')) {
          const o = orders.get(args[0]);
          return o && o.user_id === args[1] ? o : null;
        }
        if (norm.startsWith('SELECT * FROM commercial_orders WHERE id=?')) {
          return orders.get(args[0]) || null;
        }
        if (norm.startsWith('SELECT * FROM commercial_orders WHERE stripe_session_id=?')) {
          return [...orders.values()].find(o => o.stripe_session_id === args[0]) || null;
        }
        if (norm.startsWith('SELECT * FROM commercial_orders WHERE stripe_invoice_id=?')) {
          return [...orders.values()].find(o => o.stripe_invoice_id === args[0]) || null;
        }
        if (norm.startsWith('SELECT * FROM commercial_orders WHERE stripe_payment_intent_id=?')) {
          return [...orders.values()].find(o => o.stripe_payment_intent_id === args[0]) || null;
        }
        if (norm.startsWith("SELECT COUNT(*) AS paid_orders")) {
          const paid = [...orders.values()].filter(o => o.status === 'paid');
          return { paid_orders: paid.length, gmv_cents: paid.reduce((s, o) => s + Number(o.amount_cents || 0), 0) };
        }
        if (norm.startsWith("SELECT COUNT(*) AS total_calls")) {
          const ok = [...usage.values()].filter(u => u.status === 'succeeded');
          return { total_calls: ok.length, revenue_cents: ok.reduce((s, u) => s + Number(u.charged_cents || 0), 0) };
        }
        if (norm.startsWith('SELECT event_id FROM commercial_stripe_events WHERE event_id=?')) {
          return events.get(args[0]) || null;
        }
        if (norm.startsWith('SELECT count, reset_at FROM commercial_rate_limits WHERE bucket=?')) {
          return rateLimits.get(args[0]) || null;
        }
        if (norm.startsWith("SELECT COALESCE(SUM(amount_cents),0) AS total FROM commercial_credit_grants")) {
          return { total: grants.filter(g => g.user_id === args[0] && g.granted_by === 'system:referral').reduce((s, g) => s + g.amount_cents, 0) };
        }
        if (norm.startsWith("SELECT COUNT(*) AS total, SUM(CASE WHEN status='succeeded'")) {
          const list = [...jobs.values()].filter(j => j.user_id === args[0]);
          return {
            total: list.length,
            succeeded: list.filter(j => j.status === 'succeeded').length,
            failed: list.filter(j => j.status === 'failed').length
          };
        }
        if (norm.includes('FROM commercial_jobs WHERE id=? AND user_id=?')) {
          const j = jobs.get(args[0]);
          return j && j.user_id === args[1] ? j : null;
        }
        if (norm.startsWith('SELECT * FROM commercial_jobs WHERE id=?')) {
          return jobs.get(args[0]) || null;
        }
        if (norm.startsWith("SELECT COUNT(*) AS cnt FROM commercial_tickets WHERE status='open'")) {
          return { cnt: [...tickets.values()].filter(t => t.status === 'open').length };
        }
        throw new Error('Unhandled first SQL: ' + norm);
      },
      async all() {
        if (norm.startsWith('SELECT id, name, key_prefix, status, last_used_at, created_at FROM commercial_api_keys')) {
          return { results: [...keys.values()].filter(k => k.user_id === args[0]) };
        }
        if (norm.startsWith('SELECT id, pack_id, mode, amount_cents')) {
          return { results: [...orders.values()].filter(o => o.user_id === args[0]).reverse() };
        }
        if (norm.startsWith('SELECT id, tool_name, skill_code')) {
          return { results: [...usage.values()].filter(u => u.user_id === args[0]).reverse() };
        }
        if (norm.includes('FROM commercial_orders o JOIN commercial_users u')) {
          return {
            results: [...orders.values()].reverse().map(o => ({ ...o, email: users.get(o.user_id)?.email || '' }))
          };
        }
        if (norm.startsWith('SELECT event_id, event_type, processed_at FROM commercial_stripe_events')) {
          return { results: [...events.values()].reverse() };
        }
        if (norm.startsWith('SELECT id, user_id, skill_code, tool_name, status, engine_mode, input_json, output_json')) {
          return { results: [...jobs.values()].reverse() };
        }
        if (norm.startsWith('SELECT id, skill_code, tool_name, status, engine_mode, charged_cents')) {
          return { results: [...jobs.values()].filter(j => j.user_id === args[0]).reverse() };
        }
        if (norm.startsWith('SELECT id, category, order_id, subject, message, status, created_at FROM commercial_tickets')) {
          return { results: [...tickets.values()].filter(t => t.user_id === args[0]).reverse() };
        }
        if (norm.startsWith('SELECT id, email, category, order_id, subject, status, created_at FROM commercial_tickets')) {
          return { results: [...tickets.values()].reverse() };
        }
        throw new Error('Unhandled all SQL: ' + norm);
      },
      async run() {
        if (norm.startsWith('CREATE TABLE') || norm.startsWith('CREATE INDEX')) return { meta: { changes: 0 } };
        if (norm.startsWith('INSERT INTO commercial_users')) {
          const [id, email, name, password_hash, role, balance_cents, monthly_topup_ym, referral_code, referred_by_user_id] = args;
          users.set(id, {
            id, email, name, password_hash, role,
            stripe_customer_id: null,
            balance_cents,
            monthly_topup_cents: 0,
            monthly_topup_ym,
            subscription_status: 'none',
            stripe_subscription_id: null,
            referral_code,
            referred_by_user_id,
            referral_rewarded: 0,
            low_balance_alert_cents: 500,
            created_at: new Date().toISOString()
          });
          return { meta: { changes: 1 } };
        }
        if (norm.startsWith('INSERT INTO commercial_credit_grants')) {
          grants.push({ id: args[0], user_id: args[1], amount_cents: args[2], reason: args[3], granted_by: args[4] });
          return { meta: { changes: 1 } };
        }
        if (norm.startsWith('INSERT INTO commercial_sessions')) {
          sessions.set(args[0], { token_hash: args[0], user_id: args[1], user_agent: args[2], expires_at: args[3], created_at: args[4] });
          return { meta: { changes: 1 } };
        }
        if (norm.startsWith('DELETE FROM commercial_sessions WHERE token_hash=?')) {
          const had = sessions.delete(args[0]);
          return { meta: { changes: had ? 1 : 0 } };
        }
        if (norm.startsWith('DELETE FROM commercial_sessions WHERE user_id=? AND token_hash<>?')) {
          let c = 0;
          for (const [k, s] of sessions) if (s.user_id === args[0] && k !== args[1]) { sessions.delete(k); c++; }
          return { meta: { changes: c } };
        }
        if (norm.startsWith('DELETE FROM commercial_sessions WHERE user_id=?')) {
          let c = 0;
          for (const [k, s] of sessions) if (s.user_id === args[0]) { sessions.delete(k); c++; }
          return { meta: { changes: c } };
        }
        if (norm.startsWith('INSERT INTO commercial_api_keys')) {
          keys.set(args[0], { id: args[0], user_id: args[1], name: args[2], key_prefix: args[3], key_hash: args[4], status: args[5], last_used_at: null, created_at: new Date().toISOString() });
          return { meta: { changes: 1 } };
        }
        if (norm.startsWith("UPDATE commercial_api_keys SET status='revoked' WHERE id=? AND user_id=?")) {
          const k = keys.get(args[0]);
          if (!k || k.user_id !== args[1]) return { meta: { changes: 0 } };
          k.status = 'revoked';
          return { meta: { changes: 1 } };
        }
        if (norm.startsWith('UPDATE commercial_api_keys SET last_used_at=')) {
          const k = keys.get(args[0]);
          if (k) k.last_used_at = new Date().toISOString();
          return { meta: { changes: k ? 1 : 0 } };
        }
        if (norm.startsWith('INSERT OR REPLACE INTO commercial_rate_limits')) {
          rateLimits.set(args[0], { bucket: args[0], count: 1, reset_at: args[1] });
          return { meta: { changes: 1 } };
        }
        if (norm.startsWith('UPDATE commercial_rate_limits SET count=? WHERE bucket=?')) {
          const r = rateLimits.get(args[1]);
          if (r) r.count = args[0];
          return { meta: { changes: r ? 1 : 0 } };
        }
        if (norm.startsWith('UPDATE commercial_users SET balance_cents = balance_cents - ?')) {
          const [cost, uid, minBal] = args;
          const u = users.get(uid);
          if (!u || u.balance_cents < minBal) return { meta: { changes: 0 } };
          u.balance_cents -= cost;
          return { meta: { changes: 1 } };
        }
        if (norm.startsWith("INSERT INTO commercial_usage_logs") && norm.includes("'succeeded'")) {
          const [id, user_id, api_key_id, tool_name, skill_code, list_cost_cents, charged_cents, discount_rate] = args;
          usage.set(id, { id, user_id, api_key_id, tool_name, skill_code, list_cost_cents, charged_cents, discount_rate, status: 'succeeded', error_message: null, created_at: new Date().toISOString() });
          return { meta: { changes: 1 } };
        }
        if (norm.startsWith("INSERT INTO commercial_usage_logs") && norm.includes("'failed'")) {
          const [id, user_id, api_key_id, tool_name, skill_code, list_cost_cents, discount_rate, error_message] = args;
          usage.set(id, { id, user_id, api_key_id, tool_name, skill_code, list_cost_cents, charged_cents: 0, discount_rate, status: 'failed', error_message, created_at: new Date().toISOString() });
          return { meta: { changes: 1 } };
        }
        if (norm.startsWith('INSERT INTO commercial_orders')) {
          const [id, user_id, client_request_key, pack_id, mode, amount_cents, credit_cents, currency] = args;
          orders.set(id, { id, user_id, client_request_key, pack_id, mode, amount_cents, credit_cents, tax_cents: 0, currency, status: 'pending', stripe_session_id: null, stripe_invoice_id: null, stripe_payment_intent_id: null, checkout_url: null, hosted_invoice_url: null, invoice_pdf_url: null, created_at: new Date().toISOString() });
          return { meta: { changes: 1 } };
        }
        if (norm.startsWith('UPDATE commercial_orders SET stripe_session_id=?, checkout_url=?')) {
          const o = orders.get(args[2]);
          if (o) { o.stripe_session_id = args[0]; o.checkout_url = args[1]; }
          return { meta: { changes: o ? 1 : 0 } };
        }
        if (norm.startsWith("UPDATE commercial_orders SET status='paid'")) {
          const [inv, pi, tax, hosted, pdf, id] = args;
          const o = orders.get(id);
          if (!o || !['pending', 'failed'].includes(o.status)) return { meta: { changes: 0 } };
          o.status = 'paid';
          if (inv) o.stripe_invoice_id = inv;
          if (pi) o.stripe_payment_intent_id = pi;
          o.tax_cents = tax;
          if (hosted) o.hosted_invoice_url = hosted;
          if (pdf) o.invoice_pdf_url = pdf;
          return { meta: { changes: 1 } };
        }
        if (norm.startsWith("UPDATE commercial_orders SET status='failed'")) {
          const o = orders.get(args[0]);
          if (!o || o.status !== 'pending') return { meta: { changes: 0 } };
          o.status = 'failed';
          return { meta: { changes: 1 } };
        }
        if (norm.startsWith("UPDATE commercial_orders SET status='refunded'")) {
          const o = orders.get(args[0]);
          if (!o || o.status !== 'paid') return { meta: { changes: 0 } };
          o.status = 'refunded';
          return { meta: { changes: 1 } };
        }
        if (norm.startsWith('UPDATE commercial_orders SET stripe_invoice_id=COALESCE')) {
          const o = orders.get(args[4]);
          if (o) {
            o.stripe_invoice_id = o.stripe_invoice_id || args[0];
            o.hosted_invoice_url = o.hosted_invoice_url || args[1];
            o.invoice_pdf_url = o.invoice_pdf_url || args[2];
            if (!o.tax_cents) o.tax_cents = args[3];
          }
          return { meta: { changes: o ? 1 : 0 } };
        }
        if (norm.startsWith('UPDATE commercial_users SET stripe_customer_id=?')) {
          const u = users.get(args[1]);
          if (u) u.stripe_customer_id = args[0];
          return { meta: { changes: u ? 1 : 0 } };
        }
        if (norm.startsWith('UPDATE commercial_users SET balance_cents = balance_cents + ?, monthly_topup_cents = ?')) {
          const [credit, monthly, ym, subCheck, subId, uid] = args;
          const u = users.get(uid);
          if (!u) return { meta: { changes: 0 } };
          u.balance_cents += credit;
          u.monthly_topup_cents = monthly;
          u.monthly_topup_ym = ym;
          if (subCheck) u.subscription_status = 'active';
          if (subId) u.stripe_subscription_id = subId;
          return { meta: { changes: 1 } };
        }
        if (norm.startsWith('UPDATE commercial_users SET referral_rewarded=1')) {
          const [bonus, uid] = args;
          const u = users.get(uid);
          if (!u || u.referral_rewarded !== 0) return { meta: { changes: 0 } };
          u.referral_rewarded = 1;
          u.balance_cents += bonus;
          return { meta: { changes: 1 } };
        }
        if (norm.startsWith('UPDATE commercial_users SET balance_cents = balance_cents + ?')) {
          const [amt, uid] = args;
          const u = users.get(uid);
          if (!u) return { meta: { changes: 0 } };
          u.balance_cents += amt;
          return { meta: { changes: 1 } };
        }
        if (norm.startsWith('UPDATE commercial_users SET balance_cents = MAX(0, balance_cents - ?)')) {
          const [amt, uid] = args;
          const u = users.get(uid);
          if (!u) return { meta: { changes: 0 } };
          u.balance_cents = Math.max(0, u.balance_cents - amt);
          return { meta: { changes: 1 } };
        }
        if (norm.startsWith('UPDATE commercial_users SET name=?')) {
          const [name, alert, uid] = args;
          const u = users.get(uid);
          if (u) { u.name = name; u.low_balance_alert_cents = alert; }
          return { meta: { changes: u ? 1 : 0 } };
        }
        if (norm.startsWith('UPDATE commercial_users SET password_hash=?')) {
          const [hash, uid] = args;
          const u = users.get(uid);
          if (u) u.password_hash = hash;
          return { meta: { changes: u ? 1 : 0 } };
        }
        if (norm.startsWith('UPDATE commercial_users SET subscription_status=?')) {
          const [status, subId, custId] = args;
          const u = [...users.values()].find(x => x.stripe_customer_id === custId);
          if (u) { u.subscription_status = status; u.stripe_subscription_id = subId; }
          return { meta: { changes: u ? 1 : 0 } };
        }
        if (norm.startsWith('INSERT OR IGNORE INTO commercial_stripe_events')) {
          if (!events.has(args[0])) events.set(args[0], { event_id: args[0], event_type: args[1], processed_at: new Date().toISOString() });
          return { meta: { changes: 1 } };
        }
        if (norm.startsWith('INSERT INTO commercial_jobs') && norm.includes("'succeeded'")) {
          const [id, user_id, api_key_id, skill_code, tool_name, engine_mode, input_json, output_json, charged_cents] = args;
          jobs.set(id, { id, user_id, api_key_id, skill_code, tool_name, status: 'succeeded', engine_mode, input_json, output_json, charged_cents, error_message: null, created_at: new Date().toISOString(), completed_at: new Date().toISOString() });
          return { meta: { changes: 1 } };
        }
        if (norm.startsWith('INSERT INTO commercial_jobs') && norm.includes("'failed'")) {
          const [id, user_id, api_key_id, skill_code, tool_name, input_json, error_message] = args;
          jobs.set(id, { id, user_id, api_key_id, skill_code, tool_name, status: 'failed', engine_mode: 'structured-template', input_json, output_json: null, charged_cents: 0, error_message, created_at: new Date().toISOString(), completed_at: new Date().toISOString() });
          return { meta: { changes: 1 } };
        }
        if (norm.startsWith("UPDATE commercial_users SET role='admin'")) {
          const u = users.get(args[0]);
          if (u) u.role = 'admin';
          return { meta: { changes: u ? 1 : 0 } };
        }
        if (norm.startsWith('UPDATE commercial_jobs SET status=?, engine_mode=?, output_json=?')) {
          const [status, engine_mode, output_json, error_message, id] = args;
          const j = jobs.get(id);
          if (!j) return { meta: { changes: 0 } };
          j.status = status;
          j.engine_mode = engine_mode;
          j.output_json = output_json;
          j.error_message = error_message;
          j.completed_at = new Date().toISOString();
          return { meta: { changes: 1 } };
        }
        if (norm.startsWith('INSERT INTO commercial_tickets')) {
          const [id, user_id, email, category, order_id, subject, message, status] = args;
          tickets.set(id, { id, user_id, email, category, order_id, subject, message, status, created_at: new Date().toISOString() });
          return { meta: { changes: 1 } };
        }
        throw new Error('Unhandled run SQL: ' + norm);
      }
    };
  }

  return {
    prepare: sql => stmt(sql),
    async batch(list) { return Promise.all(list.map(s => s.run())); },
    _debug: { users, sessions, keys, orders, events, usage, jobs, tickets }
  };
}

async function signStripeWebhook(rawBody, secret) {
  const ts = Math.floor(Date.now() / 1000);
  const key = await webcrypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await webcrypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${ts}.${rawBody}`));
  const hex = Array.from(new Uint8Array(sig), b => b.toString(16).padStart(2, '0')).join('');
  return `t=${ts},v1=${hex}`;
}

test('public SaaS pages, SEO endpoints and health check return 200', async () => {
  const env = { DB: createInMemoryD1(), STRIPE_SECRET_KEY: 'sk_test_mock' };
  for (const [path, expectText] of [
    ['/', '视频生成引擎'],
    ['/product', '视频生成引擎'],
    ['/home', '视频生成引擎'],
    ['/login', '注册即送'],
    ['/pricing', '透明定价，失败 0 扣费'],
    ['/docs', '商业视频 MCP 快速接入指南'],
    ['/status', '服务健康状态'],
    ['/legal/terms', '服务条款'],
    ['/legal/privacy', '隐私政策'],
    ['/legal/refund', '失败 0 扣费'],
    ['/robots.txt', 'Sitemap: https://suishouji.wang/sitemap.xml'],
    ['/sitemap.xml', '<loc>https://app.suishouji.wang/</loc>'],
    ['/llms.txt', 'video_1to1_remake']
  ]) {
    const res = await worker.fetch(new Request('https://suishouji.wang' + path), env);
    assert.equal(res.status, 200, `${path} status 200`);
    const body = await res.text();
    assert.ok(body.includes(expectText), `${path} includes ${expectText}`);
  }
  const appRedirect = await worker.fetch(new Request('https://suishouji.wang/app'), env);
  assert.equal(appRedirect.status, 302);
  assert.equal(appRedirect.headers.get('location'), 'https://app.suishouji.wang/');

  const adminRedirect = await worker.fetch(new Request('https://suishouji.wang/admin'), env);
  assert.equal(adminRedirect.status, 302);
  assert.equal(adminRedirect.headers.get('location'), 'https://admin.suishouji.wang/');

  const appRes = await worker.fetch(new Request('https://app.suishouji.wang/'), env);
  assert.equal(appRes.status, 200);
  const appHtml = await appRes.text();
  assert.ok(appHtml.includes('把视频生成引擎接进你的 AI'));
  assert.ok(appHtml.includes('[hidden] { display: none !important; }'));
  assert.equal(appHtml.includes('nav-admin-btn'), false);
  assert.equal(appHtml.includes('admin-grant-form'), false);
  assert.equal(appHtml.includes('STRIPE_SECRET_KEY'), false);

  const health = await (await worker.fetch(new Request('https://suishouji.wang/api/health'), env)).json();
  assert.equal(health.ok, true);
  assert.equal(health.services.stripe, true);
});

test('auth, API keys, MCP metered billing, 0-cost failure, Stripe checkout idempotency & webhooks work end-to-end', async () => {
  const db = createInMemoryD1();
  const webhookSecret = 'whsec_test_secret_123';
  const env = {
    DB: db,
    STRIPE_SECRET_KEY: 'sk_test_mock_key',
    STRIPE_WEBHOOK_SECRET: webhookSecret,
    AUTH_SESSION_SECRET: 'test-session-secret'
  };

  // 1. Register first user (User A -> auto admin, $1.00 credit + initial API key)
  const regARes = await worker.fetch(new Request('https://suishouji.wang/api/auth/register', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'founder@suishouji.wang', password: 'password123', name: '创始人' })
  }), env);
  assert.equal(regARes.status, 201);
  const setCookieA = regARes.headers.get('set-cookie') || '';
  assert.ok(setCookieA.includes('Domain=.suishouji.wang'), 'session cookie should span .suishouji.wang');
  const cookieA = setCookieA.split(';')[0];
  const regA = await regARes.json();
  assert.equal(regA.user.role, 'admin');
  assert.equal(regA.user.balanceCents, 100);
  const keyA = regA.initialApiKey.plainKey;
  assert.ok(keyA.startsWith('sk_ssj_'));

  // Duplicate register rejected
  const dupRes = await worker.fetch(new Request('https://suishouji.wang/api/auth/register', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'founder@suishouji.wang', password: 'password123' })
  }), env);
  assert.equal(dupRes.status, 409);

  // 2. Register second user (User B with User A's referral code -> 'user' role)
  const regBRes = await worker.fetch(new Request('https://suishouji.wang/api/auth/register', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'buyer@example.com', password: 'password123', ref: regA.user.referralCode })
  }), env);
  assert.equal(regBRes.status, 201);
  const cookieB = regBRes.headers.get('set-cookie').split(';')[0];
  const regB = await regBRes.json();
  assert.equal(regB.user.role, 'user');
  const keyB = regB.initialApiKey.plainKey;

  // Admin portal server-side auth checks (unauth -> 302, user -> 403, admin -> 200)
  const adminUnauth = await worker.fetch(new Request('https://admin.suishouji.wang/'), env);
  assert.equal(adminUnauth.status, 302);
  assert.equal(adminUnauth.headers.get('location'), '/login?next=%2F');

  const adminUserForbidden = await worker.fetch(new Request('https://admin.suishouji.wang/', {
    headers: { cookie: cookieB }
  }), env);
  assert.equal(adminUserForbidden.status, 403);
  assert.equal((await adminUserForbidden.text()).includes('admin-grant-form'), false);

  const adminOk = await worker.fetch(new Request('https://admin.suishouji.wang/', {
    headers: { cookie: cookieA }
  }), env);
  assert.equal(adminOk.status, 200);
  const adminHtml = await adminOk.text();
  assert.ok(adminHtml.includes('运营总览'));
  assert.ok(adminHtml.includes('admin-grant-form'));

  // 3. Call /mcp/video without key -> 401; with User B key -> succeeds ($0.40 -> $0.60 remaining)
  const unauthMcp = await worker.fetch(new Request('https://suishouji.wang/mcp/video', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'video_script_factory', arguments: {} } })
  }), env);
  assert.equal(unauthMcp.status, 401);

  const okMcp = await worker.fetch(new Request('https://suishouji.wang/mcp/video', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${keyB}` },
    body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'video_script_factory', arguments: { topic: 'AI视频工厂' } } })
  }), env);
  assert.equal(okMcp.status, 200);
  const okMcpJson = await okMcp.json();
  const payload = JSON.parse(okMcpJson.result.content[0].text);
  assert.equal(payload.chargedUsd, '$0.40');
  assert.equal(payload.remainingBalanceUsd, '$0.60');

  // 4. Simulated tool failure charges 0 cents (balance remains $0.60 = 60 cents)
  const failMcp = await worker.fetch(new Request('https://suishouji.wang/mcp/video', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${keyB}` },
    body: JSON.stringify({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'video_script_factory', arguments: { simulateFailure: true } } })
  }), env);
  const failJson = await failMcp.json();
  assert.equal(failJson.error.code, -32000);
  assert.ok(failJson.error.message.includes('失败 0 扣费'));
  assert.equal(db._debug.users.get(regB.user.id).balance_cents, 60);

  // Insufficient balance ($1.20 > $0.60) returns -32002
  const lowMcp = await worker.fetch(new Request('https://suishouji.wang/mcp/video', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${keyB}` },
    body: JSON.stringify({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'video_1to1_remake', arguments: {} } })
  }), env);
  assert.equal((await lowMcp.json()).error.code, -32002);

  // 5. Stripe Checkout creation & idempotency with mocked Stripe REST API
  const stripeCalls = [];
  let createdOrderId = '';
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    stripeCalls.push({ url: u, method: init.method || 'GET', body: String(init.body || '') });
    if (u.endsWith('/v1/customers')) {
      return new Response(JSON.stringify({ id: 'cus_mock_buyer' }), { status: 200 });
    }
    if (u.endsWith('/v1/checkout/sessions')) {
      const form = new URLSearchParams(String(init.body || ''));
      assert.equal(form.get('automatic_tax[enabled]'), 'true');
      assert.equal(form.get('invoice_creation[enabled]'), 'true');
      assert.equal(form.get('allow_promotion_codes'), 'true');
      createdOrderId = form.get('metadata[order_id]');
      return new Response(JSON.stringify({ id: 'cs_mock_500', url: 'https://checkout.stripe.com/c/pay/cs_mock_500' }), { status: 200 });
    }
    if (u.includes('/v1/checkout/sessions/cs_mock_500')) {
      return new Response(JSON.stringify({
        id: 'cs_mock_500',
        payment_status: 'paid',
        currency: 'usd',
        payment_intent: 'pi_mock_500',
        total_details: { amount_tax: 2500 },
        metadata: { order_id: createdOrderId, user_id: regB.user.id },
        invoice: {
          id: 'in_mock_500',
          tax: 2500,
          hosted_invoice_url: 'https://invoice.stripe.com/i/in_mock_500',
          invoice_pdf: 'https://invoice.stripe.com/i/in_mock_500/pdf'
        }
      }), { status: 200 });
    }
    if (u.endsWith('/v1/billing_portal/sessions')) {
      return new Response(JSON.stringify({ id: 'bps_mock_1', url: 'https://billing.stripe.com/p/session/bps_mock_1' }), { status: 200 });
    }
    throw new Error('Unexpected fetch URL: ' + u);
  };

  try {
    const chk1 = await worker.fetch(new Request('https://suishouji.wang/api/billing/checkout', {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: cookieB },
      body: JSON.stringify({ packId: 'tier_90', clientRequestKey: 'idem_req_1' })
    }), env);
    assert.equal(chk1.status, 200);
    const chk1Data = await chk1.json();
    assert.equal(chk1Data.url, 'https://checkout.stripe.com/c/pay/cs_mock_500');

    // Retry with same clientRequestKey does not call Stripe again
    const callsBefore = stripeCalls.length;
    const chk2 = await worker.fetch(new Request('https://suishouji.wang/api/billing/checkout', {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: cookieB },
      body: JSON.stringify({ packId: 'tier_90', clientRequestKey: 'idem_req_1' })
    }), env);
    assert.equal(stripeCalls.length, callsBefore);
    assert.equal((await chk2.json()).reused, true);

    // User A cannot view User B's order -> 404
    const crossOrder = await worker.fetch(new Request(`https://suishouji.wang/api/billing/orders/${chk1Data.orderId}`, {
      headers: { cookie: cookieA }
    }), env);
    assert.equal(crossOrder.status, 404);

    // Portal session works
    const portalRes = await worker.fetch(new Request('https://suishouji.wang/api/billing/portal', {
      method: 'POST',
      headers: { cookie: cookieB }
    }), env);
    assert.equal((await portalRes.json()).url, 'https://billing.stripe.com/p/session/bps_mock_1');

    // 6. Webhook: invalid signature -> 400
    const badWh = await worker.fetch(new Request('https://suishouji.wang/api/stripe/webhook', {
      method: 'POST',
      headers: { 'stripe-signature': 't=123,v1=deadbeef' },
      body: '{}'
    }), env);
    assert.equal(badWh.status, 400);

    // Valid checkout.session.completed credits $500 + unlocks 9折 + $2 referral bonus to BOTH users
    const whBody = JSON.stringify({ id: 'evt_mock_paid_1', type: 'checkout.session.completed', data: { object: { id: 'cs_mock_500' } } });
    const sig1 = await signStripeWebhook(whBody, webhookSecret);
    const whOk = await worker.fetch(new Request('https://suishouji.wang/api/stripe/webhook', {
      method: 'POST',
      headers: { 'stripe-signature': sig1 },
      body: whBody
    }), env);
    assert.equal(whOk.status, 200);
    // User B: 60 + 50000 (topup) + 200 (referral) = 50260; monthly = 50000 (9折!)
    assert.equal(db._debug.users.get(regB.user.id).balance_cents, 50260);
    assert.equal(db._debug.users.get(regB.user.id).monthly_topup_cents, 50000);
    // Referrer User A: 100 + 200 (referral) = 300
    assert.equal(db._debug.users.get(regA.user.id).balance_cents, 300);

    // Duplicate webhook -> no double credit
    const whDup = await worker.fetch(new Request('https://suishouji.wang/api/stripe/webhook', {
      method: 'POST',
      headers: { 'stripe-signature': sig1 },
      body: whBody
    }), env);
    assert.equal((await whDup.json()).duplicate, true);
    assert.equal(db._debug.users.get(regB.user.id).balance_cents, 50260);

    // Older failed event after paid does not overwrite terminal 'paid' status
    const lateFailBody = JSON.stringify({
      id: 'evt_mock_late_fail',
      type: 'invoice.payment_failed',
      data: { object: { id: 'in_mock_500', metadata: { order_id: chk1Data.orderId } } }
    });
    const sigFail = await signStripeWebhook(lateFailBody, webhookSecret);
    await worker.fetch(new Request('https://suishouji.wang/api/stripe/webhook', {
      method: 'POST',
      headers: { 'stripe-signature': sigFail },
      body: lateFailBody
    }), env);
    assert.equal(db._debug.orders.get(chk1Data.orderId).status, 'paid');

    // Refund webhook deducts credited balance safely
    const refundBody = JSON.stringify({
      id: 'evt_mock_refund_1',
      type: 'charge.refunded',
      data: { object: { id: 'ch_1', payment_intent: 'pi_mock_500' } }
    });
    const sigRefund = await signStripeWebhook(refundBody, webhookSecret);
    await worker.fetch(new Request('https://suishouji.wang/api/stripe/webhook', {
      method: 'POST',
      headers: { 'stripe-signature': sigRefund },
      body: refundBody
    }), env);
    assert.equal(db._debug.orders.get(chk1Data.orderId).status, 'refunded');
    assert.equal(db._debug.users.get(regB.user.id).balance_cents, 260);

    // 7. Admin endpoints: User B gets 403; User A (admin) gets overview & can grant credit
    const forb = await worker.fetch(new Request('https://suishouji.wang/api/admin/overview', { headers: { cookie: cookieB } }), env);
    assert.equal(forb.status, 403);
    const adm = await worker.fetch(new Request('https://suishouji.wang/api/admin/overview', { headers: { cookie: cookieA } }), env);
    assert.equal(adm.status, 200);
    const gr = await worker.fetch(new Request('https://suishouji.wang/api/admin/grant-credit', {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: cookieA },
      body: JSON.stringify({ email: 'buyer@example.com', amountCents: 1000, reason: '测试加额' })
    }), env);
    assert.equal(gr.status, 200);
    assert.equal(db._debug.users.get(regB.user.id).balance_cents, 1260);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('market preview, commercial_jobs + MCP video_job_status, tickets, and admin readiness work end-to-end', async () => {
  const env = { DB: createInMemoryD1(), EVERYINFRA_API_KEY: 'ei_mock_1', STRIPE_WEBHOOK_SECRET: 'whsec_mock' };

  // 1. Catalog unitLabel has no duplicate leading $
  const catRes = await worker.fetch(new Request('https://suishouji.wang/api/market/catalog'), env);
  assert.equal(catRes.status, 200);
  const catJson = await catRes.json();
  assert.ok((catJson.skills || []).every(s => !String(s.unitLabel || '').startsWith('$')));

  // 2. Public no-login preview endpoint costs $0
  const pvRes = await worker.fetch(new Request('https://suishouji.wang/api/market/preview', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ skillCode: 'video_script_factory', topic: 'AI视频工厂实测' })
  }), env);
  assert.equal(pvRes.status, 200);
  const pvJson = await pvRes.json();
  assert.equal(pvJson.previewOnly, true);
  assert.equal(pvJson.chargedCents, 0);
  assert.equal(pvJson.preview.hooks.length, 3);

  // 3. Register admin user, run playground, inspect persisted job & query via MCP video_job_status
  const reg = await (await worker.fetch(new Request('https://suishouji.wang/api/auth/register', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'owner@example.com', password: 'password123', name: 'Owner' })
  }), env));
  const regData = await reg.json();
  const cookie = reg.headers.get('set-cookie').split(';')[0];
  const apiKey = regData.initialApiKey.plainKey;

  const pgRes = await worker.fetch(new Request('https://suishouji.wang/api/playground/run', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify({ skillCode: 'video_qa_blind_audit', args: { videoTitle: '测试片' } })
  }), env);
  assert.equal(pgRes.status, 200);
  const pgData = await pgRes.json();
  assert.ok(pgData.jobId.startsWith('job_'));

  const jobsRes = await worker.fetch(new Request('https://suishouji.wang/api/commercial/jobs', { headers: { cookie } }), env);
  assert.equal(jobsRes.status, 200);
  const jobsJson = await jobsRes.json();
  assert.equal(jobsJson.jobs.length, 1);
  assert.equal(jobsJson.jobs[0].id, pgData.jobId);

  const mcpStatusRes = await worker.fetch(new Request('https://suishouji.wang/mcp/video', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ jsonrpc: '2.0', id: 99, method: 'tools/call', params: { name: 'video_job_status', arguments: { jobId: pgData.jobId } } })
  }), env);
  assert.equal(mcpStatusRes.status, 200);
  const mcpStatusPayload = JSON.parse((await mcpStatusRes.json()).result.content[0].text);
  assert.equal(mcpStatusPayload.jobId, pgData.jobId);
  assert.equal(mcpStatusPayload.status, 'succeeded');

  // 4. Support ticket creation & listing + Admin readiness
  const tkRes = await worker.fetch(new Request('https://suishouji.wang/api/commercial/tickets', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify({ category: 'invoice', orderId: 'ord_1', subject: '需要开具PDF发票', message: '请核对公司抬头信息' })
  }), env);
  assert.equal(tkRes.status, 201);

  const admRes = await worker.fetch(new Request('https://suishouji.wang/api/admin/overview', { headers: { cookie } }), env);
  assert.equal(admRes.status, 200);
  const admJson = await admRes.json();
  assert.equal(admJson.readiness.aiEngine, true);
  assert.equal(admJson.readiness.stripeWebhookSecret, true);
  assert.equal(admJson.readiness.stripeSecretKey, false);
  assert.equal(admJson.metrics.openTicketsCount, 1);
  assert.equal(admJson.recentTickets.length, 1);
});

test('app.suishouji.wang console, /app.js origin asset fallback, and /portfolio redirect', async () => {
  const env = { DB: createInMemoryD1() };

  const consoleRedirect = await worker.fetch(new Request('https://suishouji.wang/app?checkout=success&order=ord_1'), env);
  assert.equal(consoleRedirect.status, 302);
  assert.equal(consoleRedirect.headers.get('location'), 'https://app.suishouji.wang/?checkout=success&order=ord_1');

  const consoleRes = await worker.fetch(new Request('https://app.suishouji.wang/?checkout=success&order=ord_1'), env);
  assert.equal(consoleRes.status, 200);
  const consoleHtml = await consoleRes.text();
  assert.ok(consoleHtml.includes('视频生成引擎'));
  assert.ok(!consoleHtml.includes('随手记视频引擎'));
  assert.ok(!consoleHtml.includes('nav-internal-desk'));
  assert.ok(!consoleHtml.includes('nav-admin-btn'));

  const portfolioRes = await worker.fetch(new Request('https://suishouji.wang/portfolio'), env);
  assert.equal(portfolioRes.status, 302);
  assert.equal(portfolioRes.headers.get('location'), 'https://work.suishouji.wang/#portfolio');

  const origFetch = globalThis.fetch;
  let proxiedUrl = '';
  globalThis.fetch = async (input) => {
    proxiedUrl = typeof input === 'string' ? input : input.url;
    return new Response('console.log("legacy-app-boot");', {
      status: 200,
      headers: { 'content-type': 'text/javascript; charset=utf-8' }
    });
  };
  try {
    const appJsRes = await worker.fetch(new Request('https://suishouji.wang/app.js?v=0925i'), env);
    assert.equal(appJsRes.status, 200);
    assert.equal(proxiedUrl, 'https://suishouji.duibiao-ads.workers.dev/app.js?v=0925i');
    assert.ok((await appJsRes.text()).includes('legacy-app-boot'));
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('market preview, commercial_jobs + MCP video_job_status, tickets, and admin readiness work end-to-end', async () => {
  const env = { DB: createInMemoryD1(), EVERYINFRA_API_KEY: 'ei_mock_1', STRIPE_WEBHOOK_SECRET: 'whsec_mock' };

  // 1. Catalog unitLabel has no duplicate leading $
  const catRes = await worker.fetch(new Request('https://suishouji.wang/api/market/catalog'), env);
  assert.equal(catRes.status, 200);
  const catJson = await catRes.json();
  assert.ok((catJson.skills || []).every(s => !String(s.unitLabel || '').startsWith('$')));

  // 2. Public no-login preview endpoint costs $0
  const pvRes = await worker.fetch(new Request('https://suishouji.wang/api/market/preview', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ skillCode: 'video_script_factory', topic: 'AI视频工厂实测' })
  }), env);
  assert.equal(pvRes.status, 200);
  const pvJson = await pvRes.json();
  assert.equal(pvJson.previewOnly, true);
  assert.equal(pvJson.chargedCents, 0);
  assert.equal(pvJson.preview.hooks.length, 3);

  // 3. Register admin user, run playground, inspect persisted job & query via MCP video_job_status
  const reg = await (await worker.fetch(new Request('https://suishouji.wang/api/auth/register', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'owner@example.com', password: 'password123', name: 'Owner' })
  }), env));
  const regData = await reg.json();
  const cookie = reg.headers.get('set-cookie').split(';')[0];
  const apiKey = regData.initialApiKey.plainKey;

  const pgRes = await worker.fetch(new Request('https://suishouji.wang/api/playground/run', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify({ skillCode: 'video_qa_blind_audit', args: { videoTitle: '测试片' } })
  }), env);
  assert.equal(pgRes.status, 200);
  const pgData = await pgRes.json();
  assert.ok(pgData.jobId.startsWith('job_'));

  const jobsRes = await worker.fetch(new Request('https://suishouji.wang/api/commercial/jobs', { headers: { cookie } }), env);
  assert.equal(jobsRes.status, 200);
  const jobsJson = await jobsRes.json();
  assert.equal(jobsJson.jobs.length, 1);
  assert.equal(jobsJson.jobs[0].id, pgData.jobId);

  const mcpStatusRes = await worker.fetch(new Request('https://suishouji.wang/mcp/video', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ jsonrpc: '2.0', id: 99, method: 'tools/call', params: { name: 'video_job_status', arguments: { jobId: pgData.jobId } } })
  }), env);
  assert.equal(mcpStatusRes.status, 200);
  const mcpStatusPayload = JSON.parse((await mcpStatusRes.json()).result.content[0].text);
  assert.equal(mcpStatusPayload.jobId, pgData.jobId);
  assert.equal(mcpStatusPayload.status, 'succeeded');

  // 4. Support ticket creation & listing + Admin readiness
  const tkRes = await worker.fetch(new Request('https://suishouji.wang/api/commercial/tickets', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify({ category: 'invoice', orderId: 'ord_1', subject: '需要开具PDF发票', message: '请核对公司抬头信息' })
  }), env);
  assert.equal(tkRes.status, 201);

  const admRes = await worker.fetch(new Request('https://suishouji.wang/api/admin/overview', { headers: { cookie } }), env);
  assert.equal(admRes.status, 200);
  const admJson = await admRes.json();
  assert.equal(admJson.readiness.aiEngine, true);
  assert.equal(admJson.readiness.stripeWebhookSecret, true);
  assert.equal(admJson.readiness.stripeSecretKey, false);
  assert.equal(admJson.metrics.openTicketsCount, 1);
  assert.equal(admJson.recentTickets.length, 1);
});

test('performance: SSR __SSJ_CATALOG__ injection, inline console CSS, zero-D1 unauth fast-path & ETag 304 caching', async () => {
  const throwDb = {
    prepare() { throw new Error('D1 should not be queried for unauthenticated fast-path'); },
    batch() { throw new Error('D1 should not be queried for unauthenticated fast-path'); }
  };

  for (const targetUrl of ['https://suishouji.wang/pricing', 'https://suishouji.wang/', 'https://app.suishouji.wang/']) {
    const res = await worker.fetch(new Request(targetUrl), { DB: throwDb });
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.ok(html.includes('window.__SSJ_CATALOG__='), `${targetUrl} should inline catalog`);
    if (targetUrl.startsWith('https://app.suishouji.wang')) {
      assert.ok(html.includes('.ei-shell{') || html.includes('.ei-shell {'), 'app.suishouji.wang should inline commercial-console.css');
    }
  }

  const meRes = await worker.fetch(new Request('https://suishouji.wang/api/auth/me'), { DB: throwDb });
  assert.equal(meRes.status, 200);
  assert.deepEqual(await meRes.json(), { authenticated: false, user: null });

  const ovRes = await worker.fetch(new Request('https://suishouji.wang/api/billing/overview'), { DB: throwDb });
  assert.equal(ovRes.status, 401);

  const jsRes = await worker.fetch(new Request('https://work.suishouji.wang/ip/commercial-console.js'), {});
  assert.equal(jsRes.status, 200);
  const cc = jsRes.headers.get('cache-control') || '';
  const etag = jsRes.headers.get('etag') || '';
  assert.ok(cc.includes('public, max-age=300'));
  assert.ok(etag.includes('v2026.12.11.01'));

  const notMod = await worker.fetch(new Request('https://work.suishouji.wang/ip/commercial-console.js', {
    headers: { 'if-none-match': etag }
  }), {});
  assert.equal(notMod.status, 304);

  // Verify bundled /ip/index.html loads 2 bundles & BUNDLE_SLICES serves individual files cleanly
  const ipRes = await worker.fetch(new Request('https://work.suishouji.wang/ip/index.html'), {});
  assert.equal(ipRes.status, 200);
  const ipHtml = await ipRes.text();
  assert.ok(ipHtml.includes('href="app-bundle.css"'));
  assert.ok(ipHtml.includes('src="app-bundle.js"'));
  assert.equal((ipHtml.match(/<script\s+src="/g) || []).length, 1);

  const sliceRes = await worker.fetch(new Request('https://work.suishouji.wang/ip/video-canvas.js'), {});
  assert.equal(sliceRes.status, 200);
  assert.ok((await sliceRes.text()).includes('ensureFullCanvasProject'));
});

test('admin unlimited zero-fee privilege, bootstrap-owner, and real video delivery via MCP work end-to-end', async () => {
  const db = createInMemoryD1();
  const env = { DB: db, RUNNER_TTS_TOKEN: 'runner_tok_secret_xyz' };

  // 1. Bootstrap requires valid X-Runner-Token
  const badBoot = await worker.fetch(new Request('https://suishouji.wang/api/admin/bootstrap-owner', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({})
  }), env);
  assert.equal(badBoot.status, 401);

  const okBoot = await worker.fetch(new Request('https://suishouji.wang/api/admin/bootstrap-owner', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-runner-token': 'runner_tok_secret_xyz' },
    body: JSON.stringify({ keyName: 'Test Admin MCP Key' })
  }), env);
  assert.equal(okBoot.status, 200);
  const bootData = await okBoot.json();
  assert.equal(bootData.ok, true);
  assert.equal(bootData.user.role, 'admin');
  const adminKey = bootData.apiKey.plainKey;
  assert.ok(adminKey.startsWith('sk_ssj_'));
  const startBal = bootData.user.balanceCents;

  // 2. Admin calls MCP video_1to1_remake -> 0 charged, balance untouched
  const mcpCreate = await worker.fetch(new Request('https://suishouji.wang/mcp/video', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${adminKey}` },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: 'video_1to1_remake', arguments: { topic: 'MCP全自动出片测试' } }
    })
  }), env);
  assert.equal(mcpCreate.status, 200);
  const createPayload = JSON.parse((await mcpCreate.json()).result.content[0].text);
  assert.equal(createPayload.chargedUsd, '$0.00');
  assert.equal(createPayload.discount, '管理员全权限 (0 扣费)');
  assert.equal(db._debug.users.get(bootData.user.id).balance_cents, startBal);
  const jobId = createPayload.jobId;
  assert.ok(jobId.startsWith('job_'));

  // 3. Pending jobs list & deliver endpoint attach playable stream URL + QA score
  const pendRes = await worker.fetch(new Request('https://suishouji.wang/api/commercial/jobs/pending?skill=video_1to1_remake&status=queued', {
    headers: { 'x-runner-token': 'runner_tok_secret_xyz' }
  }), env);
  assert.equal(pendRes.status, 200);
  const pendJson = await pendRes.json();
  assert.ok(pendJson.jobs.some(j => j.id === jobId));

  const streamUrl = 'https://work.suishouji.wang/api/media/gdrive-stream/1AbCdEfGhIjKlMnOpQr?format=mp4';
  const delivRes = await worker.fetch(new Request(`https://suishouji.wang/api/commercial/jobs/${jobId}/deliver`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-runner-token': 'runner_tok_secret_xyz' },
    body: JSON.stringify({
      status: 'succeeded',
      engineMode: 'one-click-60fps-factory',
      videoId: 'vid-mcp-demo',
      videoUrl: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQr/view',
      previewStreamUrl: streamUrl,
      coverUrl: 'https://work.suishouji.wang/api/media/gdrive-thumb/1CoverId',
      durationSec: 28.4,
      qaScore: 95,
      qaSummaryText: '自评 95/100 · PASS'
    })
  }), env);
  assert.equal(delivRes.status, 200);

  // 4. MCP video_job_status returns delivered previewStreamUrl & qaScore
  const mcpStatus = await worker.fetch(new Request('https://suishouji.wang/mcp/video', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${adminKey}` },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: { name: 'video_job_status', arguments: { jobId } }
    })
  }), env);
  assert.equal(mcpStatus.status, 200);
  const statusPayload = JSON.parse((await mcpStatus.json()).result.content[0].text);
  assert.equal(statusPayload.engineMode, 'one-click-60fps-factory');
  assert.equal(statusPayload.output.previewStreamUrl, streamUrl);
  assert.equal(statusPayload.output.qaScore, 95);
});
