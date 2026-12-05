import test from 'node:test';
import assert from 'node:assert/strict';
import '../suishouji-preview/ip/portfolio-utils.js';

const U = globalThis.PortfolioUtils;

test('default bio and works include Lin Zhihao identity and featured works first', () => {
  const bio = U.normalizeBio(U.DEFAULT_BIO);
  assert.equal(bio.name, '林志豪');
  assert.ok(bio.experiences.length >= 2);
  const works = U.filterWorks(U.DEFAULT_WORKS);
  assert.ok(works.length >= 4);
  assert.equal(works[0].featured, true);
});

test('filterWorks filters by category and search query without mutating input', () => {
  const snapshot = JSON.stringify(U.DEFAULT_WORKS);
  const byCat = U.filterWorks(U.DEFAULT_WORKS, '增长与数据看板', '');
  assert.equal(byCat.length, 1);
  assert.match(byCat[0].title, /小红书素人数据矩阵/);
  const byQuery = U.filterWorks(U.DEFAULT_WORKS, '', 'Cloudflare');
  assert.equal(byQuery.length, 1);
  assert.match(byQuery[0].title, /个人助理工作台/);
  assert.equal(JSON.stringify(U.DEFAULT_WORKS), snapshot);
});

test('normalizeWork strips unsafe URLs and buildIntroCopy formats clean markdown summary', () => {
  const work = U.normalizeWork({
    title: '测试作品',
    category: 'AI 产品与工具',
    summary: '作品简介',
    url: 'javascript:evil()',
    repoUrl: 'https://github.com/lnzhihao/solo-content-workspace',
    stack: 'Node.js, SQLite'
  });
  assert.equal(work.url, '');
  assert.equal(work.repoUrl, 'https://github.com/lnzhihao/solo-content-workspace');
  assert.deepEqual(work.stack, ['Node.js', 'SQLite']);
  const copy = U.buildIntroCopy(U.DEFAULT_BIO, U.DEFAULT_WORKS);
  assert.match(copy, /# 林志豪/);
  assert.match(copy, /## 核心履历/);
  assert.match(copy, /## 代表作品/);
});
