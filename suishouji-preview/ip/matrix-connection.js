const DouyinPublish = (() => {
  const creator = 'https://creator.douyin.com/creator-micro/content/upload';
  const maxBytes = 12 * 1024 * 1024;

  async function request(action, options) {
    const response = await fetch('/api/distribution/douyin/' + action, {
      credentials: 'same-origin', cache: 'no-store', ...options
    });
    let data;
    try { data = await response.json(); }
    catch { throw Error('发布服务暂时无法连接，请刷新状态。'); }
    if (!response.ok || data.error) throw Error(data.message || (typeof data.error === 'string' ? data.error : '发布服务暂时无法连接，请刷新状态。'));
    return data;
  }

  function tags(value) {
    return Array.from(new Set(value.split(/[\s#＃,，、]+/u).filter(Boolean)), word => '#' + word).join(' ');
  }

  function caption(title, description, topics) {
    return [title.trim(), description.trim(), tags(topics)].filter(Boolean).join('\n');
  }

  function videoError(file, limit = maxBytes) {
    if (!file || !file.size) return '请选择 MP4 视频。';
    if (!/\.mp4$/i.test(file.name) || (file.type && file.type !== 'video/mp4')) return '网站直发支持 MP4 格式。';
    if (file.size > limit) return '网站直发的视频需在 ' + (limit / 1024 / 1024) + ' MB 以内。';
    return '';
  }

  function officialAuthorization(raw) {
    try {
      const url = new URL(raw);
      if (url.origin === 'https://open.douyin.com' && !url.username && !url.password) return url.href;
    } catch {}
    throw Error('未取得抖音官方授权地址，请刷新状态。');
  }

  function callbackReceipt(event, popup, origin) {
    if (!popup || event.source !== popup || event.origin !== origin || event.data?.type !== 'douyin:authorization') return '';
    return typeof event.data.receipt === 'string' ? event.data.receipt : '';
  }

  return {request, creator, maxBytes, tags, caption, videoError, officialAuthorization, callbackReceipt};
})();
