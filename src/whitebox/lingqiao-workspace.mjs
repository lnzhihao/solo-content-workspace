function lingqiaoBenchmarkCover(value) {
  const url = lingqiaoHttps(value);
  if (!url || !/(?:^|\.)(?:xhscdn\.com|douyinpic\.com|douyincdn\.com|huoshanstatic\.com|hdslb\.com|bilivideo\.com|ytimg\.com|tiktokcdn\.com|tiktokcdn-us\.com|tiktokcdn-eu\.com|sinaimg\.cn|byteimg\.com)$/.test(url.hostname)) return '';
  return url.href;
}

async function lingqiaoBenchmarks(request, env, ctx) {
  const url = new URL(request.url);
  const query = new URLSearchParams({ page: String(Math.max(1, Math.trunc(Number(url.searchParams.get('page'))) || 1)), limit: '24' });
  for (const key of ['q', 'platform', 'sort', 'recommended']) {
    const value = url.searchParams.get(key);
    if (value) query.set(key, value.slice(0, key === 'q' ? 80 : 32));
  }
  const path = '/api/benchmarks?' + query;
  const upstream = env.LINGQIAO_BENCHMARK_REPLAY === 'production-readonly' ? null
    : await lingqiaoLegacyWorker.fetch(new Request(new URL(path, url.origin)), env, ctx).catch(() => null);
  let data = upstream?.ok ? await upstream.json().catch(() => null) : null;
  if (!Array.isArray(data?.items)) {
    const shared = await fetch('https://work.suishouji.wang' + path, { signal: AbortSignal.timeout(15000) }).catch(() => null);
    data = shared?.ok ? await shared.json().catch(() => null) : null;
  }
  if (!Array.isArray(data?.items)) return lingqiaoJson({ error: 'BENCHMARKS_UNAVAILABLE' }, 503);
  return lingqiaoJson({ ...lingqiaoFields(data, [], ['page', 'total', 'totalPages']), items: array(data.items).map(row => ({
    ...lingqiaoFields(row, ['title', 'author', 'platform', 'replicationDifficultyLabel', 'businessCategory'], ['likes', 'collects']),
    cover: lingqiaoBenchmarkCover(row.coverUrl || row.cover),
    url: lingqiaoHttps(row.sourceUrl || row.url)?.href || '',
  })) });
}

async function lingqiaoEvolution(request, env, url) {
  const [state, scope, publicProjects] = await Promise.all([
    studioV2ReadState(env), studioWhiteboxScope(request, env, url), lingqiaoAccess(env, url),
  ]);
  const categories = ['V1', 'V2', 'V3'];
  const batches = categories.map(batch => {
    const projects = publicProjects.items.filter(item => item.row.batchTag === batch);
    const ratings = projects.map(item => item.row.bossReview?.rating).filter(value => Number.isFinite(value) && value >= 1 && value <= 5);
    return { batch, total: projects.length, completed: projects.filter(item => item.row.status === 'completed').length,
      reviewed: ratings.length, average: ratings.length ? ratings.reduce((sum, value) => sum + value, 0) / ratings.length : null };
  });
  const rules = array(state.playbook);
  return lingqiaoJson({
    batches, ruleCount: rules.length, activeRules: rules.filter(rule => rule.enabled === true).length,
    manageRules: scope.historical && ['admin_session', 'admin_gate', 'admin_key'].includes(scope.auth?.mode),
    rules: scope.historical ? rules.map(rule => ({ ...lingqiaoFields(rule, ['id', 'title', 'rule', 'summary', 'description', 'category']), enabled: rule.enabled === true })) : [],
  });
}

async function lingqiaoDeviceStatus(env) {
  const status = await readWhiteboxIndex(env, 'studio_v2_device_status_v1');
  const seen = Date.parse(status.observedAt);
  const fresh = Number.isFinite(seen) && Date.now() - seen >= 0 && Date.now() - seen <= 5 * 60_000;
  return lingqiaoJson({ observedAt: lingqiaoIso(status.observedAt), connected: fresh ? lingqiaoNum(status.connected) : null,
    android: fresh ? lingqiaoNum(status.android) : null, ios: fresh ? lingqiaoNum(status.ios) : null });
}
