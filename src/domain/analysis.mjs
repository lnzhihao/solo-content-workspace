/** Like-based comparison only; a score is omitted when sample evidence is weak. */
export function compareLikes(target, accountPosts) {
  const likes=accountPosts.map(p=>p?.metrics?.likes).filter(n=>Number.isSafeInteger(n)&&n>=0).sort((a,b)=>a-b);
  if(likes.length<5 || !Number.isSafeInteger(target?.metrics?.likes) || target.metrics.likes<0) return {baseline:null,ratio:null,sampleSize:likes.length,reason:'样本不足或缺少点赞数据'};
  const midpoint=Math.floor(likes.length/2),baseline=likes.length%2?likes[midpoint]:(likes[midpoint-1]+likes[midpoint])/2;
  return {baseline,ratio:baseline>0?target.metrics.likes/baseline:null,sampleSize:likes.length,reason:baseline===0?'基线为零，无法计算倍数':null};
}
