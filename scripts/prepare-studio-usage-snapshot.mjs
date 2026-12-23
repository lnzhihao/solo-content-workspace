import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

export function prepareUsageSnapshot(baseline, fresh) {
  const oldByDate = new Map(baseline.dailySeries.map(day => [day.date, day]));
  for (const day of fresh.dailySeries) {
    const old = oldByDate.get(day.date);
    const agTokens = day.agTokens ?? old?.agTokens ?? null;
    const codexTokens = day.codexTokens ?? old?.codexTokens ?? null;
    oldByDate.set(day.date, {
      date: day.date, agTokens, codexTokens,
      totalTokens: agTokens === null && codexTokens === null ? null : (agTokens ?? 0) + (codexTokens ?? 0),
      flowCredits: old?.flowCredits ?? (day.flowCredits > 0 ? day.flowCredits : null),
      apiCashCny: old?.apiCashCny ?? null
    });
  }
  const dailySeries = [...oldByDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  return {
    format: fresh.format, generatedAt: fresh.generatedAt,
    source: '本机 OpenToken、Codex 会话与 Orca 用量采集',
    providers: fresh.providers, modelBreakdown: fresh.modelBreakdown,
    dailyRange: { ...fresh.dailyRange, seriesStartDate: dailySeries[0]?.date, days: dailySeries.length },
    coverage: fresh.coverage, auditMeta: fresh.auditMeta,
    dailySeries, orcaReadings: fresh.orcaReadings
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [baselinePath, freshPath, outputPath] = process.argv.slice(2);
  const [baseline, fresh] = await Promise.all([baselinePath, freshPath].map(async file => JSON.parse(await readFile(file))));
  await writeFile(outputPath, JSON.stringify(prepareUsageSnapshot(baseline, fresh)), { mode: 0o600 });
}
