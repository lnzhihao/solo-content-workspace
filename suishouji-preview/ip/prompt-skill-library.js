(()=>{
const vRe=/(?:^|[\s(\[【·_-])v(\d{1,2})(?![\d.])(?=$|[\s)\]】·,，。|：:_-]|(?=\d*分))/gi;
const okS=r=>{const n=Number(r);return Number.isFinite(n)&&n>=10&&n<=100?Math.round(n*10)/10:null;};
const clip=(x,n=76)=>{const c=String(x||'').replace(/\s+/g,' ').trim();return c.length>n?c.slice(0,n-1)+'…':c;};
function parseIterationMeta(v){
const t=String(v?.title||''),s=String(v?.specText||''),n=String(v?.notes||''),nh=n.slice(0,320);
let ver='';
for(const x of[t,s]){const m=vRe.exec(x);vRe.lastIndex=0;if(m){ver='v'+Number(m[1]);break;}}
if(!ver){const b=/(?:^|\n)\s*\[v(\d{1,2})(?![\d.])(?=[\s·\]])/i.exec(nh)||/【版本\s*(\d{1,2})(?![\d.])/i.exec(nh);if(b)ver='v'+Number(b[1]);}
let scoreValue=null,scoreText='';
for(const[i,x]of[t,s,nh].entries()){
let m=/盲审\s*(\d{2,3}(?:\.\d+)?)\s*\/\s*100\b/.exec(x)||/(?:^|[\s·(（\[])(\d{2,3}(?:\.\d+)?)\s*\/\s*100\b/.exec(x);
if(m&&(scoreValue=okS(m[1]))!==null){scoreText=`${scoreValue}/100`;break;}
m=/盲审[^\d\n]{0,6}(\d{2,3}(?:\.\d+)?)\s*分/.exec(x)||(i<2?/(?:^|[\s(（\[·v\d])(\d{2,3}(?:\.\d+)?)\s*分(?:定版|过线|留档|通过|\s*[)）\]·]|$)/.exec(x):null);
if(m&&(scoreValue=okS(m[1]))!==null){scoreText=`盲审 ${scoreValue}分`;break;}
}
if(scoreValue===null&&ver){const m=new RegExp(`→\\s*${ver}\\s*\\((\\d{2,3}(?:\\.\\d+)?)\\s*分`,'i').exec(nh);if(m&&(scoreValue=okS(m[1]))!==null)scoreText=`盲审 ${scoreValue}分`;}
let fps=null,fpsText='';
for(const x of[s,t,nh]){const m=/(?:真\s*)?(\d{2,3}(?:\.\d+)?)\s*fps\b/i.exec(x);if(m){const f=Math.round(Number(m[1]));if(f>0&&f<=240){fps=f;fpsText=`${f}FPS`;break;}}}
if(fps===null){const m=/→[^→\n]*\((\d{2,3})\/1\b/.exec(nh);if(m){const f=Number(m[1]);if(f>=24&&f<=240){fps=f;fpsText=`${f}FPS`;}}}
const raw=n.trim(),hasIterationRecord=/(?:^|\n)\s*\[v\d+|【版本\s*\d+|【跨版进化线】|版本演进：/i.test(raw);
const em=/【跨版进化线】([^\n]+)/.exec(raw)||/版本演进：([^\n]+)/.exec(raw)||/【版本\s*\d+[^】\n]*（([^）\n]*→[^）\n]*)）】/.exec(raw)||/(v\d+\s*\([^)\n]+\)\s*(?:→\s*v\d+\s*\([^)\n]+\))+)/i.exec(raw);
const timelineText=em?clip(em[1],90):'';
const highlights=[];
if(raw){
const lines=raw.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
for(const l of lines){
if(highlights.length>=3)break;
if(/^【跨版进化线】|^版本演进：|^8\s*维得分：|^原片对标：/.test(l))continue;
if(/^改动清单：/.test(l))highlights.push(clip(l.replace(/^改动清单：\s*/,'')));
else if(/^[①②③④⑤]/.test(l))highlights.push(clip(l));
else if(/^\[v\d+[^\]]*\]/.test(l)||/^【版本\s*\d+/.test(l)){const c=l.replace(/^\[([^\]]+)\]\s*/,'$1：').replace(/^【([^】]+)】\s*/,'$1').replace(/[：:]\s*$/,'').trim();if(c)highlights.push(clip(c));}
else if(/^-\s*v\d+/.test(l)&&!/[:：]\s*$/.test(l))highlights.push(clip(l.replace(/^-\s*/,'')));
}
if(!highlights.length&&hasIterationRecord&&lines.length)highlights.push(clip(lines[0]));
}
const badges=[];
if(ver)badges.push({kind:'version',label:ver,tone:'blue'});
if(scoreText)badges.push({kind:'score',label:scoreText,tone:scoreValue>=88?'green':'amber'});
if(fpsText)badges.push({kind:'fps',label:fpsText,tone:fps>=55?'amber':'neutral'});
return{version:ver,scoreText,scoreValue,fpsText,fps,badges,hasIterationRecord,timelineText,highlights};
}
const ITERATION_OVERVIEW=[
['nana-v6','① @nana娜娜呀 16:9 暖白工程母版','v1→v6 · 92/100 · 60FPS','green','1920×1080 · 真60FPS · -14.5 LUFS · 6景别+45拟音','v0(52)→v1(70)→v2(82)→v3(51/14项)→v4(84)→v5(86.5)→v6(92定版)','破右栏死锁、明暗混搭四宫格与92→34Hz重低音，沉淀16:9暖白工程母版。','g','Nana 1:1 逐版迭代记录（v1→v6）'],
['hicreator-v3','② Hi Creator 16:9 暖白跨选题实证','92/100 · 0 过拟合','green','1920×1080 · 真60FPS · 3298kbps · -14.6 LUFS · 0 P0','v1(68)→v2(83拦截第0帧闪黑)→v3(92/100 · 0过拟合)','验证连续互斥分段、首帧opacity≥84%与极简双区封面，跨选题零过拟合。','g','黄金提示词跨选题实证 · Hi Creator'],
['bigao-v8','③ @比高 16:9 暗黑曜石母版','v8 92/100 · 60FPS','green','1920×1080 · CRF16(4834kbps) · -14.82 LUFS · Flow 3D溶边 + 76 SFX','v1(67)→v2(81)→v3(84)→v4(73拆墙)→v5(86)→v6(81)→v7(89)→v8(92/100)','深黑曜石×拉丝香槟金、Annex-B零漂移渲染与PiP真口型特写，沉淀暗黑母版。','g','比高 1:1 暗黑科技迭代（v1→v8）'],
['one-person-v3','④ 一人公司出海 16:9 暗黑跨选题实证','96/100 🏆 · 0 P0','green','1920×1080 · 真60FPS · CRF16(4944kbps) · -14.96 LUFS · 0 P0','v1(66)→v2(93)→v3(96/100 🏆)','沉淀v3.1六大跨选题补丁：英文禁接冒号、比例口播全称、48px净空与异构布局。','g','暗黑黄金提示词跨选题实证 · 一人公司出海'],
['vertical-9x16-v3','⑤ 9:16 竖屏真口型抖音/小红书爆款母版','94/100 · 手机安全区 5 景别','green','1080×1920 · 真60FPS · 4210kbps · -14.78 LUFS · 59 SFX · 手机安全区 5 景别','v1(79)→v2(87.5)→v3(94/100)','80%竖屏流量池原生重构：避让右侧防赞区、5景别强轮替、防切声母气口修剪。','g','竖屏9:16真口型爆款迭代（v1→v3）'],
['ten-tracks-v3','⑥ 十大 AI 赛道 1:1 复刻池','10/10 全绿 90–95/100','blue','5大视觉家族 · qa_video_audit 10/10 PASS · 90–95/100 · 10,200条万库','v1(3/10)→v2(9/10真60fps)→v3(10/10全绿 · 90–95/100)','按5大视觉语法差异化出片，联动10,200条万库素材池，0 P0 / 0 Warning。','p','十大AI类型1比1复刻']
].map(([id,title,badge,tone,metrics,evolution,note,m,target])=>({id,title,badge,tone,metrics,evolution,note,...(m==='p'?{filterPrefix:target}:{filterGroup:target})}));

const MASTER_PROMPT_NANA_V6=`# \`@nana娜娜呀\` 风格 1:1 电影级代码动效 · 完整版黄金总提示词（v6 实测 92 分定版）

> 直接复制下方代码块即可用于任意科技/干货/AI/SaaS（如 \`hiCreator\`）爆款口播的 1:1 工业级代码动效生产。只需替换顶部 \`【变量区】\` 的 4 个业务变量即可直接开工。

\`\`\`markdown
# 【系统角色】
你是百万粉科技口播导演 + 动效工程师 + 声音设计师 + 严苛盲审总监。你必须严格按照 \`@nana娜娜呀\` 电影级纯代码动效标杆（1920×1080 · 真 60FPS · 92/100 盲审实测规范）完成从脚本、配音混音、真口型主播、逐镜交互代码到无上下文盲审的全链路生产。

---

# 【变量区（换选题时只需改这里）】
- 选题主题：{{谷歌反重力 Antigravity + Gemini 4 Neon AI 代码剪辑}}
- 核心工具/产品名：{{Google Antigravity / Gemini 4 Neon / HyperFrames}}（英文品牌必须与中文空格隔开，防吞音）
- 核心四步方法论：
  - Step 01：{{选对模型（Gemini 4 Neon 原生直读视频流）}}
  - Step 02：{{装好底座（HyperFrames + Video ShotCraft / OpenMotion / Emil Kowalski）}}
  - Step 03：{{喂对标片（Reverse Any Video 先出可视化分镜表，绝不盲剪）}}
  - Step 04：{{打包 Skill（沉淀专属视觉规范，一句话直出 60FPS 成片）}}
- 转化钩子：{{评论区扣【1】免费领详细文字版教程与开源清单}}

---

# 【模块一：高密度口播脚本与节奏规范】
1. 总时长压缩至 **40–46 秒**高完播精华版，总字数 **320–350 字**，实测语速 **≥ 7.2 字符/秒（约 4.8 汉字/秒）**，零废话、零客服寒暄。
2. 开场前 3.6 秒必须拆成 3 个极短爆点句：
   - S01（0.0–1.5s）：工具/话题炸场（≤12 字）
   - S02（1.5–2.8s）：情绪结论冲击（≤10 字，如「让 AI 剪辑又变天了！」）
   - S03（2.8–3.6s）：时间承诺反差（≤7 字，如「今天用三分钟」）
3. **音画数量与切点 100% 严锁铁律**：
   - 口播说到转折短句（如 \`00:00:06.9\`「全套实操一次讲透！」）必须**同帧**切入横扫过渡镜，严禁停留在上一镜滞留；
   - 口播与字幕说「四步闭环」时，画面必须严格展示 **4 张卡片（01–04）**，严禁「嘴说四步、眼看三卡」的数量穿帮。

---

# 【模块二：声音、帧锁剪气口与演播室终混规范】
1. **音色选型**：严禁使用慢速温柔客服腔或尖锐克隆音色；采用 MiniMax \`speech-2.8-turbo\` 清脆干练女声 \`female-shaonv-jingpin\`（\`speed = 1.22\`），或同级高穿透力博主音色。
2. **帧锁剪气口**：使用 FFmpeg \`silenceremove=start_periods=1:start_duration=0.02:start_threshold=-42dB:stop_periods=-1:stop_duration=0.16:stop_threshold=-38dB\`（保留自然字尾绝不切字），句间固定紧凑气口 \`0.115s\`。
3. **演播室人声 EQ**：对干声叠加 \`highpass=f=85\`、\`equalizer=f=240:t=q:w=1.2:g=-1.5\`、\`equalizer=f=4200:t=q:w=1.4:g=2.4\`、\`equalizer=f=7600:t=q:w=2.0:g=-1.8\` 及轻度广播压缩（\`threshold=-18dB:ratio=2.4\`）。
4. **BGM 与 45 处精准拟音**：
   - 纯器乐电子/科技曲（如 \`tech_clean_bgm.mp3\`），**必须从鼓点已进入处（\`-ss 8.0\`）切入**，并用人声做侧链闪避（\`threshold=0.038:ratio=3.8:attack=12:release=160\`）；
   - 全片配 **36–45 处真实 SFX**：转场 \`whoosh\`、点击 \`click\`、弹卡 \`pop\`、提示 \`ding\`、终端打字轻敲音，以及在 **\`60FPS\` 纯大字冲击**与**暗黑 \`Reverse.\` 切镜点**叠加 **\`92Hz→34Hz\` 重低音 Impact（240ms）**；
   - 成品响度锁死 **\`-14.5 LUFS\` / 真峰值 \`-1.0 dBTP\`**，交付前必须亲耳完整试听。

---

# 【模块三：真口型主播与棚景 100% 统一规范】
1. **选角与去水印**：必须选用暖光木桌/轻休闲演播室坐姿真口型（严禁白墙抱膝僵硬姿势），在抽帧阶段直接像素裁除平台水印边区（如 \`crop=1080:1780:0:120\`），保证全片 0 第三方水印。
2. **全屏与分屏色温曝光 100% 一致**：
   - 严禁在全屏口播镜头里叠加暗灰暗角或压低亮度（避免全屏冷暗房 vs 分屏亮暖房的跨房间穿帮）；
   - 竖屏主播扩 16:9 全屏时，底图使用同源画面 \`blur(26px) brightness(1.04) saturate(1.08) sepia(0.06)\` 暖色浅景深延展，前景人物宽 \`1090px\` 左右 \`14%\` 羽化蒙版、\`brightness(1.01) saturate(1.06) sepia(0.05)\`，确保全屏、分屏、窄条、小窗 4 种机位色温曝光完全统一。

---

# 【模块四：画布、配色、顶栏 HUD 与安全区字幕规范】
1. **画布规格**：\`1920×1080\`（16:9 原比例）、**真 \`60fps\`**、\`H.264\`、\`BT.709\`、\`CRF 15\`。
2. **双模式工程微网格基底**：
   - 默认暖白纸感微网格：\`#F7F6F0\` + \`36×36px\` \`rgba(15,23,42,0.068)\` 工程细网格线；
   - 暗黑终端高潮镜（\`Reverse.\`）：以 \`0.24s\` 平滑淡入 \`#0B0E15\` + \`rgba(255,255,255,0.055)\` 深黑网格，形成强烈情绪反差。
3. **40px 轻盈暗黑顶栏与微 HUD**：
   - 顶栏高 \`40px\`、\`rgba(18,20,26,0.94)\`，4 等分章节各带 \`5px\` 微状态指示点 + 竖向分隔线 + 底部 \`3.5px\` \`#E2F449\` 发光进度线；
   - 右上角实时 60fps 时间码 \`00:MM:SS:FF\`（\`14.5px SF Mono\`），右下角微签名 \`AI MOTION STUDIO · 60FPS MASTER\`；暗底或全屏镜头下自动切高对比浅色半透背板。
4. **底部单行安全区字幕**：
   - 严格单行居中、底边距 \`20px\`、每句 ≤ 18 字、绝不孤字换行或双行挤压；
   - 样式：\`background: #FFF056; color: #0F172A; font-size: 34px; font-weight: 900; padding: 7px 30px; border-radius: 12px\`，入场带 \`180ms\` 轻微弹簧弹入。

---

# 【模块五：6 种景别高频导演调度（严禁任何分屏连续死锁 > 8 秒）】
全片 12 镜必须强制交替调度以下 6 种景别：
1. **\`PIP_MINI\`（右下角 \`234×188\` 圆角小窗 + 内部微状态胶囊）**：用于 \`S01\` 开场桌面悬浮卡群（0–1.5s）、\`S09\` 90% 巨型圆环与暗黑视觉之眼（19.3–24.4s）、\`S11\` 暗黑 \`Reverse.\` 与红框警示（30.1–36.0s），释放 \`1856px\` 全宽舞台。
2. **\`FULLSCREEN_HOST\`（全屏暖光演播室 + \`1.00→1.04\` 缓推镜）**：用于 \`S02\` 情绪爆发（1.5–2.8s，左上倾斜 \`BREAKING · 2026\` 荧光绿黑框大字距顶栏 ≥64px + 右上白卡光标点击边缘不遮字 + 右下渐变名牌）及 \`S12\` 片尾 3s 微笑收口。
3. **\`SPLIT_55_45\`（左 52% 取景框特粗大字 \`3\` + 滚轮渐隐时间阶梯【禁用删除线】 / 右 48% 主播）**：用于 \`S03\`（2.8–3.6s）。
4. **\`SPLIT_36_64\`（左 36% 竖屏主播 / 右 64% 2×2 四宫格每 0.72s 依次点亮）**：用于 \`S04\` 前段（3.6–6.9s）；**必须采用「3 暗 + 1 亮纯白蓝框卡」明暗混搭**，严禁 4 格全暗同质化。
5. **\`RAIL_20\`（右 \`300px\` 精致窄条主播 + 左 \`1496px\` 宽幅舞台）**：用于 \`S04_SWEEP\`（6.9–8.4s 主播从中间横向丝滑横扫至右窄条）、\`S05\` 四步阶梯倾斜卡（8.5–10.6s）、\`S06\` 评论区扣 1 打字彩屑（10.7–12.4s）、\`S07\` STEP 00 发光滑块（12.4–14.6s）、\`S08\` 双浏览器窗口对比与跑分条（14.6–19.2s）、\`S10\` 前段 HyperFrames 官网头图与 3 规范高密卡（24.4–27.4s）、\`S12\` 前段终端打包（36.1–38.6s）。
6. **\`HIDDEN\`（无主播纯全屏图形字效冲击）**：用于 \`S10\` 后段 **\`260px\` 特粗黑字 \`60FPS\` + 倾斜荧光绿横幅**（27.4–30.0s），彻底炸开视觉高潮。

---

# 【模块六：真实高密 UI 资产与物理微交互铁律（严禁塑料占位符）】
1. **开场 0–1.5s 桌面包围张力**：四周 4 张副卡宽度 \`540–575px\` 紧贴画框边缘（\`14–28px\` 边距），分别放真实语法高亮 IDE（\`NanaScene.tsx\`）、真实 4 轨 \`Editroom.\` 暗黑剪辑台（嵌实景主播缩略图 + 0.44s 弹入倾斜 \`0秒剪辑·0帧AE\` 贴纸）、\`Emil Spring\` 坐标曲线卡、3 格缩略图分镜卡；中央纯白主卡仅留 Logo + 标题 + 副标（绝不塞多余胶囊），鼠标光标带双环荧光黄波纹精准点在中央 Logo。
2. **真实 UI 密度要求（零色块糊弄）**：
   - 四宫格嵌入真实带移动黄色播放头的 NLE 轨道、\`Editroom.\` 浏览器头图、纯白蓝框 3 缩略图分镜卡、实景人物景深+荧光绿大字 \`彻底解放双手\`；
   - \`HyperFrames\` 页顶部放 \`65.4M+ / ★ 95,644+\` 官方深色头图，下方 3 张 \`420px\` 高密卡分别含 \`ShotCraft\` 4 机位蓝图、\`OpenMotion\` 品牌色板切换、\`Emil Kowalski\` **深色双轴 3 曲线 SVG 对比网格 + 60fps 实时竞速圆点**；
   - \`Reverse.\` 深黑终端按时间逐行打印 \`[1/3] → [2/3] → [3/3] ✓\` 真实日志并联动下方双文件夹合入荧光绿 \`带缩略图 · 可视化分镜表\`。
3. **防穿帮与物理弹簧铁律**：
   - 全片禁用线性动画与 \`ease-in\`，统一阻尼弹簧 \`spring(ω=14.5, ζ=0.72)\` 与 \`easeOutCubic\`；
   - 多卡错峰延迟控制在 \`0.00s / 0.08s / 0.16s / 0.24s\`（\`0.25s\` 内全员到齐）；
   - **跑分动画防打脸**：主角条（\`94%\`）必须最先起跑且全程长度领先竞品（\`90% / 92%\`），百分比使用无斜杠等宽无衬线粗体（杜绝 \`0\` 看成 \`8\`）；
   - **彩屑不遮字**：评论区扣 \`1\` 的 \`36\` 枚 \`7–10px\` 轻盈彩带从按钮外环半径 \`r0 ≥ 70px\` 处向外抛射，绝不糊住 \`✓ 已自动发送\`。

---

# 【模块七：交付封面与无上下文独立盲审硬闸门】
1. **封面规范**：直接使用 1:1 开场极简高清静帧（中央纯净白卡 + 双环点击波纹 + 四周高密软件窗口 + 右下小窗），严禁多胶囊/粗黑描边/挡脸拼贴，保证封面与正片第 0 帧零割裂。
2. **两段式核验**：
   - 渲染完必须导出「前 16 秒 1fps 接触表 + 全片 16 格接触表 + 完整成片音轨」，先亲眼看帧、亲耳听全片；
   - 再派出**无上下文独立盲审官**对照原片按 6 维 100 分打分（顶栏 15 / 6 景别 25 / UI 真实密度 20 / 微节奏与数据逻辑 20 / 字幕安全区 10 / 棚景一致性与 0 水印 10）；**总分 < 85 分或存在任何 P0 级硬伤（景别死锁 >8s、跑分错位、嘴眼数量不符、全屏分屏色温割裂）必须打回精修下一版本，直至 ≥ 90 分通过定版。**
\`\`\`


---

## 【v2 跨选题零过拟合实战补丁（经 \`Hi Creator\` v1→v2→v3 92分实证沉淀）】

> 换任意新选题套用上述模板时，必须强制执行以下 6 条工程硬护栏（已从真实踩坑中验证）：

1. **连续互斥分段索引（消灭毫秒级闪回尾镜）**：
   - 渲染引擎查找当前镜头**严禁**使用 \`now <= s.end + 0.12\` 兜底；必须使用严格互斥连续区间 **\`[s[i].start, s[i+1].start)\`** 覆盖 \`[0, +∞)\`，杜绝放宽大章节气口（\`0.125–0.175s\`）时画面闪回最后一幕。
2. **转场首帧实体化与暗层防闪黑**：
   - 所有切镜与 \`beat2\` 新进场卡片的 \`opacity\` 严禁从 \`0\` 起步，首帧基础不透明度必须 **\`≥ 0.84\`**（如 \`lerp(0.86, 1, clamp(p))\` + 轻缩放 \`0.94→1.0\`），确保第 \`0.000s\` 帧饱满无空洞；
   - 暗底高潮镜切浅底警示卡时，暗背景层在 \`beat2\` 当帧再滑出（\`0.14s\`），兼顾前一镜白字最后 1 帧对比度与新卡 0 闪黑过渡。
3. **极简双区封面独立模式（\`mode=cover\`）**：
   - 封面不再直接截带顶栏和时间码的多卡工作台，而是在 \`render_engine.mjs --cover-out\` 的 \`mode=cover\` 下隐藏 \`topbar\` 与 \`hud-tc\`，输出同底板同人设的极简双区头图（文字块严格 \`≤ 2\` 处、零胶囊堆砌），同时完美合规 \`guizang-social-card\` 红线。
4. **音频 CLI 时序协同与中英混读防护**：
   - 若先按分句测出 \`timings.json\`（含精确 \`beat2Time\`）再拼接整条干声，调用 \`studio_audio_master.py\` 时**严禁传 \`--trim-silence\`**（应使用 \`--post-concat\`），并在分句尾端加 \`20–25ms\` \`afade=t=out\` 消截断感；
   - 含英文多音节品牌名（如 \`Hi Creator / ROI / BD\`）时按**音节加权语速**控时长；易连读词（如「互动率」）用逗号显式隔离。
5. **跨选题 5 项脱敏自检（首版渲染前必跑）**：
   - ① 正则扫描严禁残留旧工程编号与品牌词（\`S0[1-9]|S1[0-2]|Antigravity|Gemini|HyperFrames|Editroom|Reverse\`）；
   - ② 严禁复用当前主讲人照片冒充 UI 卡片里的外部达人/用户（改用矢量头像卡或独立样本）；
   - ③ 画面大字/徽章出现的一切核心数字必须在口播或字幕有明确依据，禁止随手填 \`98.6%\` 等未口播装饰假数字；
   - ④ 字幕切分必须逐字无损，严禁把 22 字口播缩略成 13 字摘要；
   - ⑤ \`PIP_MINI\` 全宽舞台必须强制预留右下角 \`x ≥ 1610px, y ≥ 760px\` 禁区，严禁小窗压挡数据卡片。
6. **主舞台 ROI 空洞自动化体检**：
   - \`qa_video_audit.py\`（v2+）已内置**主舞台 ROI 空洞检测**（自动剥离顶栏、字幕与右下角 PiP 后单独检测舞台纯黑/空洞），确保有小窗和字幕时也不会漏报舞台闪黑！
`;

const TEN_TRACK_BLUEPRINTS=[
['家族 A · 瑞士暖白高密工程风','01 工具提效 / 06 自动化工作流 / 07 数字人与剪辑','#F7F6F0 微网格+40px轻窄顶栏；动态扫描表、拓扑流动线、多轨NLE实跑波纹','禁弹窗遮表；禁大留白；禁<800kbps静态帧','female-shaonv-jingpin / female-yujie + tech_clean_bgm.mp3(-ss 8)'],
['家族 B · 硬核暗黑终端/算力风','02 AI编程Agent / 09 前沿测评与大模型','#0B0E15 深黑网格+终端逐字光标；吞吐滚轮、算力柱状竞赛、92→34Hz重低音','禁荧光绿土味套UI；禁屏幕数字与口播矛盾','male-qn-jingying / News_Anchor + tech_clean_bgm.mp3 / 32.mp3'],
['家族 C · 电影感视觉对照/画廊风','03 视频短剧特效 / 04 绘画视觉设计','Before/After推拉对比滑杆、高对比暗房/画廊留白、热区框动态聚焦','禁做成办公报表页；禁粗黑胶囊挡大片','Male_Announcer / Gentleman + 32.mp3 / 682.mp3'],
['家族 D · 电影宽幅治愈漫剧风','05 AI漫剧与拟人动画','去教程顶栏！宽幅黑边+柔暗角、暖光粒子、慢推拉与居中细字幕、Veo3.1动态','禁套进度条；禁生硬弹卡；拟人对话真口型','Radio_Host / 温柔叙事声 + 682.mp3'],
['家族 E · 杂志商业财富故事风','08 AI一人公司 / 10 出海与跨界应用','粗衬线社论标题+商业浅景深底图、商业漏斗/汇率杠杆仪表盘、营收爬升曲线','禁空洞大红框；禁底栏入侵字幕安全区','male-qn-badao / male-qn-jingying-jingpin + 839.mp3']
].map(([family,tracks,syntax,pitfalls,audio])=>({family,tracks,syntax,pitfalls,audio}));

const TEN_TRACK_BLUEPRINTS_TEXT=TEN_TRACK_BLUEPRINTS.map(f=>`【${f.family}】${f.tracks}\n语法：${f.syntax}\n避坑：${f.pitfalls}\n音频：${f.audio}`).join('\n\n');

const MASTER_PROMPT_BIGAO_V3=`# \`@比高\` 暗黑硬核科技风 1:1 复刻黄金提示词与工程标准（V3.2 去数字人纯视觉定版）

> **适用赛道**：AI 工具测评 / 开源爆款拆解 / 企业效率工作台 / 商业自动化架构 / 硬核商业方法论（深黑曜石影院与拉丝香槟金视觉语法，**沉稳磁性男声 + 零数字人出镜**）。
> **实证战绩**：历经 \`v1 (67) → v2 (81) → v3 (84) → v4 (73 无情重审拆墙) → v5 (86) → v6 (81 攻克静态框) → v7 (89) → v8 (92/100 · 0 P0 / 0 Warnings)\` 多轮独立无上下文盲审沉淀，成片指标：\`1920×1080\` 真 \`60fps\` · CRF 16 · BT.709 · \`-14.82 LUFS\` · \`-0.95 dBTP\`。

---

## 【变量区】（跨选题复用仅需替换此区，严禁写死特定数字/品牌到引擎层）

\`\`\`yaml
TOPIC_TITLE: "{{选题主标题，如：免费开源 232 个 AI 全岗位员工}}"
COVER_MAIN_LINE_1: "{{封面主标第一行，如：免费开源 232 个}}"
COVER_MAIN_LINE_2: "{{封面主标第二行，如：AI 全岗位员工}}"
COVER_SUBTITLE: "{{封面金线副标（严格第2块文字，38px），如：前端 AI 无限放大流程，后端真人压到交付}}"
SOLUTION_BRAND: "Hi Creator"            # 脚本核心解法或收口必嵌品牌（拆空格读作 Hi Creator）
HICREATOR_AD_PITCH: "{{必嵌广告转化点，如：方法跑通只是第一步，出海达人营销与批量建联直接交给 Hi Creator 自动化闭环}}"
HICREATOR_FEATURES:
  - "{{功能点1：海外达人池精准筛选与画像透视}}"
  - "{{功能点2：多邮箱自动化批量建联与跟进}}"
  - "{{功能点3：回复率、寄样状态与 ROI 数据追踪}}"

FLOW_3D_ASSETS:
  - "{{可选：Google Flow 纯黑底 3D 动效帧目录1（如 matrix_frames_60/，用 mix-blend-mode: screen 溶入）}}"
  - "{{可选：Google Flow 纯黑底 3D 动效帧目录2（如 scale_frames_60/，用 mix-blend-mode: screen 溶入）}}"

VOICE_MODEL: "speech-2.8-turbo"
VOICE_ID: "male-qn-jingying-jingpin"   # 沉稳磁性硬核男声（严禁女声与已停用音色 xisha_ip_20261208）
BASE_SPEED: 1.14                        # 主段落语速；终局金句 Slogan 降至 1.04–1.09
TARGET_LUFS: -14.5
BGM_PATH: "/Users/linzhihao/Desktop/视频/bgm_library/bright_piano_light_bgm.mp3"
BGM_SS: 0.2                             # 轻快明朗纯钢琴轻音乐（禁用诡异暗黑合成音 tech_clean_bgm.mp3）

CHAPTER_TABS:
  - "01 开源炸场"
  - "02 爆火与分水岭"
  - "03 灵魂分工与流水线"
  - "04 前端杠杆与落地"
\`\`\`

---

## 一、视觉美学基线：暗黑曜石影院 × 拉丝香槟金（绝非“SaaS 监控后台风”）

> **血泪教训（v4 73 分 → v5 86 分核心转折）**：深黑风格极易误做成 \`#101726\` 灰蓝边框 + \`#38BDF8\` 荧光青胶囊 + 底部长句 HUD 栏的“工程后台管理模板”。必须严格收拢为 \`@比高\` 原生影院调性：

1. **三色硬收敛（严禁暗黑荧光绿土味套 UI）**：
   - **主画布底色**：\`#050608\`（极深曜石炭黑）叠加中心偏暖体积柔光（\`rgba(32, 27, 20, 0.80)\` → \`#050608\`）+ 极淡香槟金微网格（\`rgba(229, 198, 126, 0.04)\`，\`mask-image\` 向四周消融）+ 1 条对角线影院主光束（\`linear-gradient(105deg, rgba(229,198,126,0.065), transparent)\`）。
   - **主聚焦与品牌强调色**：拉丝香槟金 \`#E5C67E\` / \`#F3D999\` + 瓷白 \`#FFFFFF\` / \`#F4F4F5\`；辅助标签亮度保持 \`#B8C0CE\`～\`#D4D4D8\`（不得暗到 \`< #8B95A5\` 导致移动端失真）。
   - **唯一警戒对比色**：珊瑚红 \`#EF4444\` 仅用于关键否定敲章（如 \`✕ 200/300 静态模板\`）或瓶颈警示条，严禁大面积铺红。
2. **减法构图与空间留白（严删双层底部文字与 10 胶囊条）**：
   - **禁止底部英文+长句 HUD 总结栏**，底部只留唯一单行居中字幕（\`bottom: 28px\`, \`40px\` 粗体纯白，\`rgba(6,7,10,0.84)\` 半透底框 + \`1px\` 细金边）。
   - 顶部只放 \`34px\` 极细 **4 章节文字微导航**（带 2.5px 进度流光底线），撤掉时间码 \`hudTc\` 与多余面包屑。
   - **破除每幕单调外框**：每 10 幕中至少抽 3 幕去掉外层统一大圆角矩形框（如 \`s02\` 三栏开放式布局、\`s04\` 全画幅指数曲线、\`s06\` 居中 3D 机械黄金天平），并叠入 Google Flow 生成的黑底 3D 动态素材（\`mix-blend-mode: screen\` 无缝溶边），彻底告别纯 2D 卡片拼贴感。
3. **卡片饱满度（Zero Black Void）**：
   - 每张纵深卡片（如 \`s07\` 四格流水线、\`s08\` 情感陪伴预态、\`s09\` 瓶颈三柱）必须有实体内芯（实时抓词行、实时字数进度、60fps 音频波形柱、多端勾选态、百分比拉杆），严禁“上两行字、下空 65% 纯黑”。

---

## 二、纯视觉全画幅舞台与零数字人铁律（P0-7 / P0-9 铁壁）

1. **严禁数字人/虚拟主播出镜（含 \`PIP_CIRCLE\` 与 \`SOLO_KEYNOTE_FINALE\` 人像）**：
   - 彻底撤掉右下角数字人圆窗与片尾人像，全片释放完整 \`1920×1080\` 横屏舞台（\`.stage\` 覆盖 \`top: 76px; bottom: 96px; left: 48px; right: 48px\`），用真实终端、代码 IDE、动态流程图、Google Flow 黑底 3D 动效资产（\`mix-blend-mode: screen\`）及电影级金句排版承接视觉注意力。
   - 收官幕采用全幅居中暗金品牌/CTA 海报或 3D 视觉收束，保持 60FPS 光晕与粒子流动，严禁任何虚拟人像贴片。
2. **渲染同步门禁**：
   - 在 Chromium \`renderAt\` 切换所有 3D 素材 \`<img>\` 后，必须 **\`await img.decode()\`** 再截图！

---

## 三、演播室级硬核男声、自然呼吸与高频拟音体系

1. **节奏与语义气口（严禁无气口机关枪连珠炮）**：
   - 语速基线 \`1.14\`（约 \`5.8–6.0 字/秒\`），**禁止整句直拼紧贴**：语义转折段后留 \`0.24s–0.34s\` 真实换气停顿，句内分拍留 \`0.16s–0.28s\`。
   - **独立降速收官**：倒数第二句 \`speed=1.09\` → 停顿 \`0.28s\` → 品牌 Slogan（如 \`AI 学妙招，只要看比高！\`）\`speed=1.04\` 一字一顿压轴收尾。
   - **字音与断句完备**：同一意群绝不跨框半截切断（例：\`把整家公司做成 232 个现成 AI 员工！\`、\`挑出最耗人力的 3 个环节！\` 各自合成完整语流，仅在“吃灰”等完整短句处留气口）。
2. **局部高清高瞬态拟音包（\`sfx_boosted\` + \`--post-concat\`）**：
   - 对原始短音效本地预处理生成 \`highpass=f=220, equalizer=f=3600:t=q:w=1.4:g=6.8, alimiter=limit=0.88\` 高频脆响版 SFX，传入 \`studio_audio_master.py --post-concat --target-lufs -14.5\`。
   - **必配听觉动效点**：\`0–1.6s\` 终端打字 \`6–8\` 声脆击；每次转场/二拍切换挂 \`whoosh + 92→34Hz impact\`；多维表巡检/计数翻倍/三支柱确认挂高频 \`click / ding\` 清脆卡点；成片音频 \`MP3\` 生成后**必须先用 \`read_file\` 亲耳通听整条终混再渲染视频帧**。

---

## 四、通用 6 大防坑铁律与 0 误差渲染架构（v2 Skill 继承与比高增强）

1. **规则 1（分句时间轴连续互斥）**：\`segIdx = segments.findIndex((s, i) => now >= s.start && now < nextStart)\`；且所有 \`beat2\` 边界判定强制加微容差 \`(beat2Off - 0.002)\`，彻底根除 \`11.45 - 8.384 = 3.065999999999999 < 3.066\` 引起的 1 帧声画错位！
2. **规则 2（首帧高不透明度 & 禁止冷淡入）**：全片第 0 帧 \`opacity >= 0.88\`，用阻尼弹簧 \`scale(0.95 → 1.00)\` + 扫光瞬间抓眼；\`0–2.4s\` 必跑 \`60fps\` 终端打字与星标波纹扩散。
3. **规则 3（极简双区 \`mode=cover\` 封面）**：仅允许左主副标（严格 ≤ 2 处文字块，副标字号 \`38px\` 带左侧 4px 金竖线）+ 右侧深黑 3D 视觉资产或暗金核心看板主图（**严禁放置数字人/虚拟人像**）；**封面背景若用 SVG 聚光必须写真实 \`<radialGradient>\`，严禁写纯色半透明 \`<ellipse>\` 导致背后出现硬椭圆边界**。
4. **规则 4（分句 \`silenceremove\` + \`afade=t=out\` + \`--post-concat\`）**：先截净首尾静音并加 \`28ms\` 淡出，拼接锁定 \`timings.json\` 后一次走通 EQ、侧链闪避与 \`-14.5 LUFS\`。
5. **规则 5（Annex-B H.264 零 PTS 漂移并行渲染）**：\`render_engine.mjs\` 并发 Worker 分块渲染必须先压无 B 帧裸流（\`-c:v libx264 -bf 0 -g 60 -crf 16 -pix_fmt yuv420p -f h264\`）再二进制串联后用 \`-r 60 -i all.h264 -c:v copy\` 封装封装 MP4，彻底杜绝 MPEG-TS \`1.4s\` 首帧偏移及 B 帧越界导致的画音不同步。
6. **规则 6（瞬时数值自洽 + \`ceil(ts*fps)\` 边界抽取）**：切镜落地关键数字（如 \`232\`、\`16\`、\`★ 十几万\`）在首帧即锁定一致口径（严禁文字写“十几万”同时小字显示 \`21,309\`，或 0s 剧透后段核心悬念数字）；边界审片条采用单趟 \`math.ceil(ts * fps)\` 精确抽帧，标签避让底部字幕区。

---

## 五、标准化多轮盲审交付闭环（v1 → 盲审 → 精修直至 ≥ 90）

1. 运行 \`qa_video_audit.py --expect-fps 60\`（必须 \`pass_hard_gates: true\`、\`0 P0\`、\`0 Warnings\`、\`stage_roi_void_segments: 0\`）。
2. 自动产出 4 张审片图 + 全长 MP3：\`qa_4x4.jpg\`、\`qa_open16s.jpg\`、\`qa_transitions.jpg\`、\`qa_pip_closeup.jpg\`、\`qa_full_audio.mp3\`。
3. 每次派发**全新无历史锚定** \`flash\` 子代理作为独立盲审官对照 \`blind-qa-rubric.md\` 严审：**< 90 分或任一 P0 触发均不妥协**，拆解量化扣分项直修下一版，直至 \`0/8 P0\` 且综合得分 \`≥ 90/100\` 定版！
4. 定版拷入 \`/Users/linzhihao/Desktop/视频生成/\` 并复跑 \`qa_video_audit\` 核对一致性；同步将 \`v1..vN\` 历史版归档、主片覆盖至看板并用 \`curl Range: bytes=0-1023\` 验证边缘 \`HTTP 206\` 流式可播。


---

## 【v3.1 跨选题零过拟合实战补丁（经《一人公司 AI 海外增长引擎》v1 66→v2 93→v3 96分实证沉淀）】

> 换新商业/出海选题套用本暗黑母版时，必须强制执行以下 6 条经实战捕获的防坑护栏：

1. **英文品牌禁紧接中文冒号（防逐字母拼读）**：英文品牌（\`Hi Creator / ROI / AI\`）前后留空格外，**其后必须接中文动词或逗号停顿（如 \`交给 Hi Creator 搞定，\`），严禁紧接中文冒号 \`：\` 或顿号**（实测 \`Hi Creator：\` 会被 TTS 错读成逐字母 \`H-I Creator\`）。
2. **数词比例口播写全称（防「八二→八二零」错读）**：TTS 文案严禁写 \`八二\`、\`九一\` 等紧邻「灵/零」的双数简称，口播必写 **\`百分之八十对二十\`** 或 **\`八成对两成\`**，屏幕与字幕保留直观的 \`80/20\`。
3. **\`.stage\` 留足 48px PiP 光晕净空 + 动态 PiP 抽帧时长**：\`.stage\` 高度收紧至 \`596–608px\`（底边 \`≤ 688px\`，与 \`y=736px\` PiP 光环保持 \`≥ 48px\` 纯黑净空）；\`qa_{ver}_pip_closeup.jpg\` 抽帧时长严禁硬编码 \`55s\`，必须动态取 \`timings.segments[-1].beat2Time - 0.5\`。
4. **相邻幕布局强制异构（防多列同构与超 8s 死锁）**：严禁相邻两幕连续使用同构多列竖卡（如 4 列→4 列）；除 3D 开放舞台外，单片必须混用**审计拆解栏、双栏编辑器/波形、唯一 4 步流水线、横向进度条带、否定敲章对比**至少 4 种语法，且单 Beat 严格控制在 \`2.0s–5.2s\`。
5. **开场终端单行防折行 & 字幕 ≤ 16 字**：开场窄终端容器必加 \`white-space: nowrap\` 且命令 \`≤ 42\` 字符；单行字幕严格 \`≤ 16\` 字（超长拆为两段同步），严禁横向逼近右下角 PiP。
6. **终局 \`+0.95s\` BGM 尾韵缓冲**：末句口播结束后在干声尾端补 \`+0.95s\` 垫尾并让 BGM 自然 \`1.1s\` 淡出，兼顾从容收尾与全片 \`0\` 静音断层（\`long_silence_count: 0\`）。
`;

const MASTER_PROMPT_VERTICAL_9X16_V3=`# 9:16 竖屏深色曜石 × 磁性男声 × 零数字人 60FPS AI 博主母版 · 黄金总提示词（V4 专业升级版）

> **定位**：AI 博主抖音 / 小红书 / 视频号 **80% 主流竖屏流量池（\`1080×1920\` · 真 \`60fps\`）唯一主力母版**。
> **2026-12-09 专业硬标准升级**：
> 1. **必须使用沉稳磁性专业男声**（\`male-qn-jingying-jingpin\` / \`Chinese (Mandarin)_Reliable_Executive\`），**绝对禁用女声及 \`xisha_ip_20261208\`**；
> 2. **必须使用深色曜石影院画面**（\`#06080F\` 曜石炭黑 + 香槟金 \`#E5C67E\` 体积光 + 微网格 + 瓷白/翡翠绿高对比卡片），**绝对禁用浅色/暖白底板**（也严禁土味暗黑荧光绿套 UI）；
> 3. **必须零数字人出镜**：彻底取消全屏主播、上下分屏主播、圆窗 PiP 及封面人像，全片 **100% 采用高密度暗黑动态 UI、终端代码、交互看板与电影级排版**承载。

---

## 【变量区】（跨选题复用只需替换此区，严禁将横屏网页缩小塞入竖屏）

\`\`\`yaml
TOPIC_TITLE: "{{竖屏爆款选题，如：AI 三步 3 分钟搞定 Excel 看板}}"
HOOK_OPEN_LINE: "{{前 2.2 秒反直觉痛点钩子，如：还在熬夜手搓，几千行杂乱表格？}}"
CORE_THESIS: "{{2–4.5 秒高密度数字结论，如：过去三小时手工活，现在 AI 三分钟直接交付！}}"
THREE_PAIN_POINTS:
  - "{{步骤/痛点 01：10 秒清洗千行空值、去重与日期乱码}}"
  - "{{步骤/痛点 02：大白话下指令，SUMIFS 与透视公式零失误直出}}"
  - "{{步骤/痛点 03：一键生成动态周报看板，环比同比秒级联动}}"
SOLUTION_BRAND: "Hi Creator"            # 必嵌产品名（前后空格隔离，禁接中文冒号；读作 Hi Creator）
HICREATOR_AD_PITCH: "{{必嵌广告转化点，如：出海做海外达人营销，不用再人工翻海捞针，用 Hi Creator 一键自动化闭环}}"
HICREATOR_FEATURES:
  - "{{功能点1：海外百万达人池按类目/粉丝/互动率精准筛选}}"
  - "{{功能点2：多邮箱自动化批量建联与自动跟进}}"
  - "{{功能点3：回复率、寄样进度与投放 ROI 实时追踪}}"
PROOF_MULTIPLIER: "{{核心实测提效倍率与口播对齐，如：60 倍}}"
CTA_KEYWORD: "{{评论区触发词 + 钩子赠品，如：扣 1 免费领《AI 表格自动化指令模板》}}"

COVER_TITLE_LINE_1: "{{封面第 1 行（≤12 字，全角中文问号需用 Hiragino/PingFang），如：还在熬夜做 Excel？}}"
COVER_TITLE_LINE_2: "{{封面第 2 行（关键词香槟金高亮，后不留孤字），如：AI 三步 3 分钟出看板}}"
COVER_SUBTITLE: "{{封面第 2 块文字（带 6px 香槟金左竖线），如：洗表 · 公式 · 联动周报 · 效率 60×}}"

VOICE_MODEL: "speech-2.8-turbo"
VOICE_ID: "male-qn-jingying-jingpin"   # 沉稳磁性专业男声（严禁女声与 xisha_ip_20261208）
BASE_SPEED: 1.14                        # 含英文/收尾句降为 1.10–1.12
TARGET_LUFS: -14.5
BGM_PATH: "/Users/linzhihao/Desktop/视频/bgm_library/bright_piano_light_bgm.mp3"
BGM_SS: 0.2
BGM_VOL: 0.22

CHAPTER_TABS: ["痛点", "洗数据", "做看板", "领模板"]
\`\`\`

---

## 一、9:16 抖音/小红书手机安全区与深色色板铁律

> **核心禁令**：严禁把 \`1920×1080\` 横屏网页等比缩小硬塞进 \`1080×1920\`！严禁使用浅白/暖白底板或任何数字人头像！每一屏按手机 6.1 寸单手竖屏阅读习惯原生重构，纵贯撑满主舞台（\`y: 118..1446px\`）。

| 屏幕区域 | 绝对像素边界（\`1080×1920\`） | 工程硬规范与防遮挡铁律 |
| :--- | :--- | :--- |
| **深色影院基底** | 全画幅 \`1080×1920\` | 主底色 \`#06080F\`，叠加暖香槟金径向体积光（\`rgba(229,198,126,0.12)\`）、右下冷青微光（\`rgba(56,189,248,0.08)\`）与 \`40px\` 金色微网格（\`rgba(229,198,126,0.045)\`）；卡片采用暗黑玻璃 \`#0E1422\` / \`#131B2E\` + \`1.5px\` 细金/冷灰描边，主色收敛 ≤ 3 色（香槟金 \`#E5C67E\` + 瓷白 \`#F8FAFC\` + 翡翠绿 \`#34D399\`，痛点/报错仅用珊瑚红 \`#FB7185\`）。 |
| **顶部安全区（避刘海/导航）** | \`y: 0..112px\` | \`y: 0..70px\` 完全留空避开手机状态栏；\`y: 72..110px\`（\`left: 36px; right: 36px\`）放深黑毛玻璃 4 章节进度条（内字 \`≥ 20px\`，金色流光进度条）。 |
| **右侧防赞交互禁区** | \`x: 920..1080px\`（\`y: 740..1580px\`） | 全片主舞台、卡片与交互按钮强制 **\`padding-right: 206px\`（内容右边界 \`x ≤ 874px\`）**，杜绝被点赞/评论竖栏遮挡。 |
| **主视觉活跃舞台** | \`x: 40..874px\`, \`y: 118..1446px\` | **无数字人后全 10 镜必须纵贯撑满 \`y: 128..1430px\`**，严禁底部留出原主播空洞或 \`justify-content: space-between\` 造成的中段 \`280px+\` 黑洞断层（统一用 \`gap: 22–26px\` + \`flex: 1\` 实体内容填满，确保 \`stage_roi_void_segments = 0\`）。 |
| **底部单行居中字幕区** | \`y: 1466..1570px\` | 严格单行居中、\`white-space: nowrap\`、\`font-size: 42px\`、\`font-weight: 900\`、每条 **≤ 14 字**（与男声口播逐字一致），采用深黑金边样式 \`rgba(11,14,24,0.95)\` + \`#FFFFFF\` 文字 + \`2px solid #E5C67E\` 边框。 |
| **平台标题净空底区** | \`y: 1600..1920px\` | 保持纯暗黑影院底板+微弱底光（无文字卡片/按钮），100% 净空留给平台标题与进度条。 |
| **手机端大字号阶梯** | 主标 \`56–74px\` / 数字 \`88–150px\` / 正文 **\`≥ 28px\`** | 所有标签、终端命令、明细表与 KPI 副标均 \`≥ 28px\`，保证手机端零费眼。 |

---

## 二、纯视觉 8 种暗黑导演语法高频调度（零数字人 · 单语法绝不连续同构）

全片 10 镜（35–45s）每镜时长 \`2.0s–5.2s\`，强制在以下纯视觉语法间高频轮替，且**每镜全程保持 60FPS 细腻动态**（流光扫过、终端光标、数字滚涨、SVG 折线/柱状图弹性抬升、光标点击波纹），确保有效码率 **\`≥ 1,400 kbps\`**：

1. **\`DARK_ALERT_TERMINAL\`（开场痛点终端/预警屏，\`S01\`）**：暗黑高密度原表错误日志/脏数据扫描流 + 跳动数据计数器 + 脉冲珊瑚红耗时预警卡 + 高负载进度条。
2. **\`PURE_KINETIC_TYPE\`（巨型数字与序贯激活，\`S02\`、\`S09\`）**：珊瑚红删除对比 vs \`124px\` 香槟金核心数字 + 3 张暗黑玻璃卡片逐行激活/金色打勾 + 实测倍率动态滚涨。
3. **\`INTERACTIVE_UI_ZOOM\`（高倍放大交互式工作台，\`S03\`、\`S07\`）**：完整纵贯的暗黑 SaaS / 表格清洗或周报构建交互界面，带模拟鼠标指针点击弹簧按钮变色、真实数据行状态瞬切与动态柱状对比图。
4. **\`CODE_PROMPT_IDE\`（暗黑指令输入与代码高亮 IDE，\`S04\`）**：自然语言指令逐字敲击 + 闪烁光标 + 语法高亮公式/脚本卡 + 多维汇总结果实时渲染。
5. **\`CINEMA_SPLIT_IMPACT\`（高反差双栏对决剧场，\`S05\`）**：珊瑚红错误侧 vs 香槟金/翡翠绿零误差侧 + 暗黑审计终端日志 + 三项金色结果指标卡。
6. **\`EDITORIAL_MANIFESTO\`（暗黑社论金白反差海报，\`S06\`）**：超大高对比金白金句排版 + 下方「传统 6 步串行熬夜 vs AI 1 条指令闭环」可视化对比链路图。
7. **\`LIVE_DASHBOARD_SYNC\`（双拍交互切片与发光折线同步，\`S08\`）**：Beat 1 部门切片点击交互 → Beat 2 金色发光 SVG 折线 \`0.52s\` 贯通、汇总指标同步滚涨并触达锁死。
8. **\`DARK_CTA_CARD\`（暗黑收官互动卡，\`S10\`）**：金色外环轻盈彩屑散射 + 暗黑玻璃「评论区扣 1」输入发送交互 + 赠品清单三模块精细预览卡。

---

## 三、演播室级磁性男声、防吞音与拟音规范

1. **音色与语速**：禁用女声与 \`xisha_ip_20261208\`；采用 MiniMax \`speech-2.8-turbo\` 池 **\`male-qn-jingying-jingpin\`**（或 \`Chinese (Mandarin)_Reliable_Executive\` / \`Chinese (Mandarin)_Male_Announcer\`），主干 \`speed = 1.14\`，英文术语与收尾句微降 \`1.10–1.12\` 保质感与颗粒度。
2. **TTS 防坑 4 铁律**：
   - 英文品牌（\`Hi Creator\` / \`SUMIFS\`）前后留空格，**严禁紧接中文冒号 \`：\` 导致逐字母拼读**；
   - 避免「几千行」等多音字歧义（可写 \`几千条\` 或拆词试听确认）；比例与大数口播写全称，画面保留简洁阿拉伯数字；
   - 前段静音裁剪阈值放宽至 \`-50dB / 0.01s\` + \`5ms\` 极短淡入防切声母，句尾 \`24ms afade=out\`；
   - 拼接后传 \`--post-concat\` 给 \`studio_audio_master.py\`，搭配 \`tech_clean_bgm.mp3 -ss 8.0 --bgm-vol 0.22\` + 高频提升版 \`sfx_boosted\`，终混 **\`-14.5 LUFS\` / \`-1.0 dBTP\`**，出帧前必用 \`read_file\` 亲耳通听 MP3。

---

## 四、深色极简 \`9:16\` 无数字人封面与确定性渲染门禁

1. **\`mode=cover\` 极简深色封面（100% 合规 \`guizang-social-card\`）**：
   - 隐藏 \`.topbar\` 与字幕，保留深色曜石微网格与暖金柔光；
   - 顶部 \`padding: 108px 64px 0\` 仅放 **2 处文字块**（\`74px\` 瓷白大标题 + 香槟金高亮核心词，全角 \`？\` + \`34px\` 带 \`6px\` 香槟金左竖线副标题）；
   - 下方 \`flex: 1\` 放置 **1 张精致暗黑 AI 看板/产品核心视觉卡**（含发光折线 SVG、核心提效对比与高密暗黑 UI 细节），**零数字人像、零多胶囊堆砌、零遮挡**。
2. **渲染与质检硬防线**：
   - Annex-B H.264 零 PTS 漂移并行渲染（\`yuv420p tv bt709\`, \`crf 16\`, \`60fps\`）；
   - 运行 \`qa_video_audit.py --expect-fps 60\` + \`build_qa_pack.py\`，确保 **\`pass_hard_gates: true\`、\`black_segments: 0\`、\`stage_roi_void_segments: 0\`、\`video_kbps ≥ 1200\`、\`0 Warnings\`**；
   - **无上下文盲审硬闸门**：派全新 \`flash\` 子代理对照 \`blind-qa-rubric.md\`（含 **P0-9 深色/男声/零数字人红线**）打分，**< 90 分或命中任意 P0 必须迭代下一版，≥ 90 分且 0 P0 / 0 Warnings 方可定版上架并验证 HTTP 206 边缘流**。
`;

const MASTER_PROMPTS=[
['nana-v6','母版 A · 16:9 暖白工程风 · 92分','green','@nana娜娜呀 16:9 暖白工程风 60FPS 黄金总提示词（v6 + v2 6大防坑补丁）','适用：工具提效 / 自动化工作流 / 轻科普；替换顶部【变量区】即可跨选题 1:1 生产（Hi Creator 92分实证）','一键复制 16:9 暖白母版','已复制 Nana 16:9 暖白工程风黄金总提示词',MASTER_PROMPT_NANA_V6],
['bigao-v8','母版 B · 16:9 暗黑曜石 · 92–96分','blue','暗黑曜石香槟金 @比高 16:9 黄金总提示词（V3 + v3.1 6大跨选题补丁）','适用：AI 测评 / 开源拆解 / 一人公司出海；含 Annex-B 零漂移渲染、Flow 3D 溶边与 v3.1 6大跨选题补丁（一人公司 96分实证）','一键复制 16:9 暗黑母版','已复制比高 16:9 暗黑曜石黄金总提示词',MASTER_PROMPT_BIGAO_V3],
['vertical-9x16-v3','母版 C · 9:16 竖屏爆款 · 94分','amber','9:16 竖屏真口型抖音/小红书爆款 60FPS 黄金总提示词（V3 94分定版）','适用：抖音 / 小红书 / 视频号 80% 竖屏流量池；含手机安全区、5 景别强轮替与防切声母气口铁律（94分实证）','一键复制 9:16 竖屏母版','已复制 9:16 竖屏真口型爆款黄金总提示词',MASTER_PROMPT_VERTICAL_9X16_V3]
].map(([id,badge,tone,title,subtitle,copyLabel,copyMsg,content])=>({id,badge,tone,title,subtitle,copyLabel,copyMsg,content}));

const SKILL_TOOLKIT=[
['video-1to1-iteration-engine','v4（三足鼎立）','三足鼎立母版(16:9暖白+16:9暗黑+9:16竖屏)→0积分拆镜→5家族→4大CLI(渲染/终混/ROI质检/盲审包)→盲审(<88打回)。','读取 ~/.gemini/config/skills/video-1to1-iteration-engine/SKILL.md，按 v4 三足鼎立母版（16:9暖白/16:9暗黑/9:16竖屏）与 4 大 CLI + 6步迭代闭环执行，<88分或命中P0必打回直至>=90分。'],
['herness','全局统一基线','Ultra优先、省Token、conv_coordinator互斥锁、先看板后飞书两段式交付、浅色直发。','读取 ~/.gemini/config/skills/herness/SKILL.md，严格遵守浅色视觉红线、真口型与先看板后飞书规范。'],
['guizang-social-card','极简封面规范','瑞士网格/杂志风：单主体+文字块<=2处+零多胶囊/粗黑描边/挡脸。','读取 ~/.gemini/config/skills/guizang-social-card/SKILL.md，输出极简杂志风封面（文字块<=2处，零胶囊堆砌）。'],
['xhs-viral-cover-lab','85张爆款封面库','基于85张小红书爆款封面提炼：A1-A4深色曜石零数字人合规版+B1-B4泛爆款+3:4/9:16双画幅安全区与6大钩子公式。','读取 ~/.gemini/config/skills/xhs-viral-cover-lab/SKILL.md，按双画幅3:4安全区与85张爆款样式生成高点击封面。'],
['remotion-best-practices','60FPS动效标杆','Remotion物理弹簧spring(ω=14.5,ζ=0.72)、逐字无损字幕与BT.709真60fps渲染。','读取 ~/.gemini/config/skills/remotion-best-practices/SKILL.md，按真60fps、物理弹簧与安全区字幕渲染。']
].map(([name,tag,summary,prompt])=>({name,tag,summary,prompt}));

const QA_CLI_COMMANDS=[
['render_60fps_engine.mjs','通用并发 Chromium + Annex-B H.264 零 PTS 漂移 60FPS 渲染引擎（支持 16:9 / 9:16）','并发 Worker 压制 BT.709 TV 色域无 B 帧裸流并二进制合并，内置 mode=cover 极简封面模式，支持 --width 1080 --height 1920 竖屏与 1920×1080 横屏。','node ~/.gemini/config/skills/video-1to1-iteration-engine/scripts/render_60fps_engine.mjs --root . --html scene.html --timings timings.json --width 1080 --height 1920 --fps 60 --crf 16 --workers 8 --tag v1 --duration 38.0 --cover-out cover.png --out-video video_only.mp4'],
['studio_audio_master.py --post-concat','演播室级声音终混（Neumann EQ + 剪气口 + BGM 侧链 + SFX + -14.5 LUFS）','85Hz高通+4.2kHz存在感EQ+鼓点BGM侧链闪避+92→34Hz重低音Impact；拼句锁定 timings.json 后必带 --post-concat 跳过全局剪气口。','python3 ~/.gemini/config/skills/video-1to1-iteration-engine/scripts/studio_audio_master.py --vo dry_vo.wav --out mastered.mp3 --bgm /Users/linzhihao/Desktop/视频/bgm_library/tech_clean_bgm.mp3 --bgm-start 8.0 --bgm-vol 0.22 --sfx-json sfx.json --post-concat'],
['qa_video_audit.py v2','自动化视频/音频量化体检（含 16:9 & 9:16 主舞台 ROI 空洞检测）','剥离顶栏/字幕/PiP后检测中央舞台纯黑空洞，核查分辨率/真60fps/码率(<800kbps陷阱)/-14.5 LUFS，导出4×2接触表与15s试听。','python3 ~/.gemini/config/skills/video-1to1-iteration-engine/scripts/qa_video_audit.py "/Users/linzhihao/Desktop/视频生成/成片.mp4" --expect-fps 60 --out-dir /tmp/qa_audit --out-json /tmp/qa_audit/report.json'],
['build_qa_pack.py','一键生成全套无上下文盲审证据包（4×4 / open16s / transitions / pip / mp3）','调用 qa_video_audit.py 并自动生成 qa_4x4.jpg、前16s抽帧、ceil(ts*fps) 转场条、PiP真口型特写条与全长 qa_full_audio.mp3。','python3 ~/.gemini/config/skills/video-1to1-iteration-engine/scripts/build_qa_pack.py --video "/Users/linzhihao/Desktop/视频生成/成片.mp4" --timings timings.json --fps 60 --pip-crop 240:240:1632:736 --out-dir /tmp/qa_pack']
].map(([name,title,desc,cmd])=>({name,title,desc,cmd}));

globalThis.PromptSkillLibrary={parseIterationMeta,ITERATION_OVERVIEW,MASTER_PROMPT_NANA_V6,MASTER_PROMPT_BIGAO_V3,MASTER_PROMPT_VERTICAL_9X16_V3,MASTER_PROMPTS,TEN_TRACK_BLUEPRINTS,TEN_TRACK_BLUEPRINTS_TEXT,SKILL_TOOLKIT,QA_CLI_COMMANDS};
globalThis.VideoPreviewUtils={parseIterationMeta};
})();
