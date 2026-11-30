/** Converts one EveryInfra page into source-linked facts without inventing views. */
export function normalizeDouyinPosts(payload) {
  if (!payload || !Array.isArray(payload.results)) throw new TypeError('采集结果缺少作品列表');
  const seen=new Set(), items=[];
  for(const raw of payload.results) {
    if(!raw || typeof raw!=='object' || typeof raw.id!=='string' || !raw.id || typeof raw.url!=='string') continue;
    if(seen.has(raw.id))continue;
    let source;try{source=new URL(raw.url);}catch{continue;}
    if(source.protocol!=='https:' || !['www.douyin.com','douyin.com'].includes(source.hostname) || !/^\/video\/\d+\/?$/.test(source.pathname))continue;
    seen.add(raw.id);
    const metric=k=>Number.isSafeInteger(raw[k])&&raw[k]>=0?raw[k]:null;
    items.push({platform:'douyin',platformPostId:raw.id,sourceUrl:source.origin+source.pathname,title:typeof raw.title==='string'?raw.title:'',description:typeof raw.text==='string'?raw.text:'',publishedAt:typeof raw.posted_at==='string'?raw.posted_at:null,metrics:{views:null,likes:metric('like_count'),comments:metric('comment_count'),shares:metric('share_count'),favorites:metric('collect_count')},raw});
  }
  return {items,nextPageToken:typeof payload.next_page_token==='string'?payload.next_page_token:null};
}
