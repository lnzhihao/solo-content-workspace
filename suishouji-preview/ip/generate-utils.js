globalThis.GenerateWorkspace = {
 validate(draft) {
  if(typeof draft?.topic!=='string'||!draft.topic.trim())throw Error('EMPTY_TOPIC');
  if(draft.topic.length>80)throw Error('TOPIC_LIMIT');
  if(typeof draft.content!=='string'||!draft.content.trim())throw Error('EMPTY_DRAFT');
  if(draft.content.length>10000)throw Error('CONTENT_LIMIT');
 },
 save(rows,draft) {this.validate(draft);DraftEditing.save(rows,{...draft,topic:draft.topic.trim()});},
 handoff({draft,accounts,time,id,now=new Date()}) {
  this.validate(draft);
  const account=accounts.find(a=>a.id===draft.accountId);if(!account)throw Error('MISSING_ACCOUNT');
  const m=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(time||'');
  if(!m)throw Error('INVALID_TIME');
  const date=new Date(time+':00+08:00');
  if(!Number.isFinite(date.getTime())||new Date(date.getTime()+8*3600000).toISOString().slice(0,16)!==time)throw Error('INVALID_TIME');
  if(date<=now)throw Error('PAST_TIME');
  return {id,draftId:draft.id,accountId:account.id,account:account.name,platform:account.platform,topic:draft.topic,time,scheduledAt:time+':00+08:00',status:'blocked',content:draft.content,scene:draft.scene};
 },
 template({topic,scene,persona}) {
  const dialogue={
   '街坊日常':['主角：唔该，啲零钱好似唔啱数喎。','对方：你睇清楚先，我冇计错呀。','主角：原来有个银仔跌咗落张单下面，唔好意思呀。'],
   '职场冲突':['主角：临收工先话要改，今晚又要开夜车呀？','对方：唔使急住改，你睇埋封邮件先啦。','主角：原来听朝先交，吓得我丫！'],
   '情侣相处':['主角：你又话随便，我拣咗你又唔钟意。','对方：我话随便食，冇话随便揀日子喎。','主角：今日系我哋纪念日？畀我补返餐好嘅啦。'],
   '消费纠纷':['主角：张单写住减价，点解仲收原价嘅？','对方：个优惠听日先开始，你睇下日期先。','主角：睇漏咗添，咁我听日再嚟啦。']
  };
  const gloss={
   '街坊日常':'主角：麻烦你，零钱好像不对。\n对方：你先看清楚，我没有算错。\n主角：原来有枚硬币掉到账单下面，不好意思。',
   '职场冲突':'主角：快下班才说要改，今晚又要加班？\n对方：先别急着改，你把邮件看完。\n主角：原来明天早上才交，吓我一跳。',
   '情侣相处':'主角：你说随便，我选了你又不喜欢。\n对方：我说随便吃，可没说随便选日子。\n主角：今天是我们的纪念日？让我补一顿好的。',
   '消费纠纷':'主角：账单写着降价，怎么还收原价？\n对方：优惠明天才开始，你先看看日期。\n主角：看漏了，那我明天再来。'
  };
  const chosen=dialogue[scene]?scene:'街坊日常';
  return `【事件】${topic}\n【场景】${scene}\n【主角】${persona}\n\n【开场钩子】\n围绕「${topic}」，主角先指出一个看起来不合理的细节。\n\n【剧情推进】\n先用一句追问建立冲突，再让对方出示关键线索，主角重新核对事实。\n\n【粤语对白】\n${dialogue[chosen].join('\n')}\n\n【普通话释义】\n${gloss[chosen]}\n\n【结尾反转】\n主角发现自己漏看线索，嘴上要面子，行动上补救。\n\n【分镜建议】\n1. 场景全景与事件道具\n2. 主角追问近景\n3. 对方展示关键线索\n4. 主角反应特写与补救动作\n\n【发布标题】\n遇到「${topic}」，原来系咁！\n\n注：模板初稿，未调用 AI、未分析对标视频。对白为场景示例，请按事件改写并人工校对粤语。`;
 }
};
