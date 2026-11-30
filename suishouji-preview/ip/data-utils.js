/* Shared by the data workbench and its focused behavioral tests. */
globalThis.DataWorkbenchUtils = (() => {
  function safeURL(value) {
    try {
      const url = new URL(String(value).trim());
      if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null;
      if ([...url.searchParams.keys()].some(k => /token|secret|password|credential|api[_-]?key/i.test(k))) return null;
      return url.href;
    } catch { return null; }
  }
  function filterPosts(rows, filter = {}) {
    const query = String(filter.query || '').trim().toLocaleLowerCase();
    const minimum = filter.minimum === '' || filter.minimum == null ? null : Number(filter.minimum);
    return rows.filter(row => {
      const measured = Number.isSafeInteger(row.likes) && row.likes >= 0;
      return (!query || [row.title,row.account,row.platform].some(v => String(v || '').toLocaleLowerCase().includes(query))) &&
        (!filter.platform || row.platform === filter.platform) && (!filter.account || row.account === filter.account) &&
        (filter.metric !== 'measured' || measured) && (filter.metric !== 'unknown' || !measured) &&
        (minimum === null || (measured && Number.isSafeInteger(minimum) && minimum >= 0 && row.likes >= minimum));
    }).slice().sort((a,b) => filter.sort === 'likes'
      ? ((Number.isSafeInteger(b.likes) ? b.likes : -1) - (Number.isSafeInteger(a.likes) ? a.likes : -1))
      : String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  }
  function toCSV(rows) {
    const cell = value => {
      let text = String(value ?? '');
      if (/^[\s]*[=+@-]/.test(text)) text = "'" + text;
      return '"' + text.replaceAll('"','""') + '"';
    };
    const keys = ['title','platform','account','likes','comments','shares','sourceUrl','updatedAt'];
    return '\ufeff' + [['作品标题','平台','账号','点赞','评论','分享','来源链接','记录时间'],...rows.map(row => keys.map(k => row[k]))].map(row => row.map(cell).join(',')).join('\r\n');
  }
  const referenceAccounts = rows => rows.filter(row => row.type === '对标账号');
  const postCount = (rows, account) => rows.filter(row => row.account === account.name && row.platform === account.platform).length;
  return {safeURL,filterPosts,toCSV,referenceAccounts,postCount};
})();
