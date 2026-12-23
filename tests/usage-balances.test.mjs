import assert from 'node:assert/strict';
import test from 'node:test';
import { readUsageBalances } from '../src/server/usage-balances.mjs';

const key = 'test-only-account-query-token';
const canReadAccount = async () => true;

for (const amount of [12.34, 0]) {
  test(`TikHub official account lookup preserves balance ${amount} and returns no account identifiers`, async () => {
    const result = await readUsageBalances({
      tikhubKey: key, canReadAccount,
      fetcher: async (url, options) => {
        assert.equal(url, 'https://api.tikhub.io/api/v1/tikhub/user/get_user_info');
        assert.equal(options.method, 'GET');
        assert.equal(options.redirect, 'error');
        assert.equal(options.headers.Authorization, 'Bearer ' + key);
        assert.ok(options.signal instanceof AbortSignal);
        return Response.json({ code: 200, api_key_data: { api_key_name: 'private' }, user_data: { balance: amount, email: 'private' } });
      }
    });
    assert.deepEqual(result.tikhub, { status: 'available', currency: 'USD', amount });
    assert.equal(JSON.stringify(result).includes('private'), false);
    assert.match(result.minimax.reason, /语音代理只提供合成/);
    assert.equal('amount' in result.minimax, false);
  });
}

test('missing credentials and unprivileged sessions cannot trigger an upstream wallet call', async () => {
  let calls = 0;
  const fetcher = async () => { calls++; };
  const missing = await readUsageBalances({ tikhubKey: ' ', canReadAccount, fetcher });
  const restricted = await readUsageBalances({ tikhubKey: key, canReadAccount: async () => false, fetcher });
  const authError = await readUsageBalances({ tikhubKey: key, canReadAccount: async () => { throw new Error(key); }, fetcher });
  assert.match(missing.tikhub.reason, /尚未配置/);
  assert.equal(restricted.tikhub.status, 'restricted');
  assert.equal(authError.tikhub.status, 'error');
  assert.equal(calls, 0);
  for (const balances of [missing, restricted, authError]) {
    assert.equal('amount' in balances.tikhub, false);
    assert.equal(JSON.stringify(balances).includes(key), false);
  }
});

test('missing balance, permission denial, unavailable upstream and malformed responses remain distinct from zero', async () => {
  const upstream = [
    [() => Response.json({ code: 200, user_data: { balance: null } }), /未返回有效余额/],
    [() => Response.json({ code: 200, user_data: { balance: '' } }), /未返回有效余额/],
    [() => Response.json({ error: key }, { status: 403 }), /拒绝/],
    [() => Response.json({ code: 401 }), /拒绝/],
    [() => Response.json({ error: key }, { status: 503 }), /暂不可用/],
    [() => new Response('invalid JSON'), /连接或解析失败/],
    [() => { throw new Error(key); }, /连接或解析失败/]
  ];
  for (const [fetcher, expected] of upstream) {
    const { tikhub } = await readUsageBalances({ tikhubKey: key, canReadAccount, fetcher });
    assert.match(tikhub.reason, expected);
    assert.equal('amount' in tikhub, false);
    assert.equal(JSON.stringify(tikhub).includes(key), false);
  }
});
