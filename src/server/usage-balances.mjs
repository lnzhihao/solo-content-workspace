const TIKHUB_ACCOUNT_URL = 'https://api.tikhub.io/api/v1/tikhub/user/get_user_info';

export async function readUsageBalances({ tikhubKey, canReadAccount = async () => false, fetcher = fetch } = {}) {
  const minimax = { status: 'unavailable', reason: '语音代理只提供合成，查看官网钱包需账户登录' };
  const missing = (reason, status = 'unavailable') => ({ minimax, tikhub: { status, reason } });
  if (typeof tikhubKey !== 'string' || !tikhubKey.trim()) return missing('服务端尚未配置 TikHub 账户查询令牌');
  try {
    if (!(await canReadAccount())) return missing('请使用工作台管理员账号查看余额', 'restricted');
  } catch {
    return missing('工作台管理员权限暂时无法核验', 'error');
  }

  try {
    const response = await fetcher(TIKHUB_ACCOUNT_URL, {
      method: 'GET',
      headers: { Authorization: 'Bearer ' + tikhubKey.trim(), Accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(5000)
    });
    if (response.status === 401 || response.status === 403) return missing('TikHub 拒绝账户查询令牌', 'error');
    if (!response.ok) return missing('TikHub 账户接口暂不可用', 'error');
    const payload = await response.json();
    if (payload?.code === 401 || payload?.code === 403) return missing('TikHub 拒绝账户查询令牌', 'error');
    if (payload?.code !== 200) return missing('TikHub 账户接口暂不可用', 'error');
    const amount = payload.user_data?.balance;
    if (typeof amount !== 'number' || !Number.isFinite(amount)) return missing('TikHub 账户接口未返回有效余额');
    return { minimax, tikhub: { status: 'available', amount, currency: 'USD' } };
  } catch {
    return missing('TikHub 账户接口连接或解析失败', 'error');
  }
}

export function readStudioUsageBalances(request, env) {
  return readUsageBalances({
    tikhubKey: env.TIKHUB_API_KEY,
    canReadAccount: async () => (await cReadSessionUser(request, env))?.user?.role === 'admin'
  });
}
