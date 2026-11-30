# 生财内容蒸馏：本地增量交接

后续更新见[第 03 批](scys-batch-20261201-03.md)。项目 Skill 已落在 [.agents/skills/dashboard-distillation](../.agents/skills/dashboard-distillation/SKILL.md)，版本 v2。下文保留对应批次交付时的状态。

## 当前状态：第二批真实研究已完成取样

2026-12-01 主流程在 Windows 完成 OAuth，当前官方工具已刷新。本会话已实际调用四次 searchTopic 和五次 topicDetail。第二批编号 SCYS-20261201-02，32 条返回、26 篇去重、5 篇选读；详细参数、出处和落地映射见 scys-batch-20261201-02.md。下方早期授权阻塞和重试记录仅为历史，不代表当前认证状态。没有再开 OAuth，没有处理苹果连接。

最终挂载顺序：scys-data.js → data-workbench.js → scys-batches.js → scys-actions.js → scys-workbench.js。独立 CSS 为 scys-workbench.css。scys-batches.js 仅有五条自写方法及必要出处，不含会员全文。

方法卡支持转工作待办/复制实施任务。转待办使用已有 state.notes/save/renderNotes，沿用 GET/POST /api/workspace，不新增 API；只有来源笔记编辑状态使用独立 localStorage，不包含在工作区云备份。待办用稳定 ID 去重，保留来源和验收条件。新增来源数据/动作待主流程做最终 UI 验收；基础深链接和筛选已验。

早期 Python 命令入口是 WindowsApps 占位程序，未实际应用替换，后改用有断言的 Node 文件编辑并检查产物；最终字段与回调脚本已实际存在。OAuth 等待修订没有再次运行；本会话专用进程均已退出，主流程后续授权成功。本页仍保留历史记录供追踪。

## 挂载与整合

- 独立副本：D:/Applications/PersonalAssistantModules/scys；不部署。
- 资源：suishouji-preview/ip/scys-data.js、scys-workbench.js、scys-workbench.css。
- index.html 引入 CSS；scys-data.js 必须在 data-workbench.js **之前**，scys-workbench.js 紧接其后。后者向 #data > .data-tabs 加入第四个标签，挂载 #data-scys。无需改动 data-workbench.js。
- 深链接：/ip/index.html?view=data&dataTab=scys（view 使用现有页面导航机制；主页面抓取入口内点击标签也可）。
- 共享文件只改 index.html 和 handoff-releases.js，整合时按挂载点合入，避免覆盖其他模块。
- 无新增服务 API、数据库字段、迁移或外部调用；build-online.mjs 自动打包 HTML 引用的资源。
- 来源笔记使用专用 localStorage key personal-assistant.scys.public-notes.v1；不进入 /api/workspace，云端备份不包含它，网页有明确说明。导出当前筛选 JSON。跨电脑仍需人工保留导出文件，本轮未实现导入/云端同步。

## SCYS-20261201-01 认证与研究实况

2026-12-01 实测 codex mcp list --json，只记录 scys-mcp 的非敏感元数据：enabled=true、auth_status=not_logged_in。官方地址为 https://mcp.scys.com/shengcai-web/mcp；当前会话工具列表无生财检索/正文工具。插件目录查询“生财 scys”无结果，不据此推断原生 MCP 未安装。未读取/导出凭据，未另行发起 OAuth，避免和主流程的授权冲突。

实际检索日期：无，尚未执行检索；认证核实日期：2026-12-01。原文标题、链接、日期：均未取得。结果数未知，不能写成零命中。四类主题覆盖均为待检索，页面明确区分本地产品假设和来源研究结论。

计划窗口：2026-11-01 至 2026-12-01；必要时补查近 90 天。按原文日期排序，记录检索词、排序、页数、命中数、实际阅读数与补查范围，不声称覆盖全部生财文章或绝对最新。

1. 整体个人助手看板：个人助手 看板 / 一人公司 工作台 / 个人知识管理 自动化。
2. 最新 AI 视频看板：AI 视频 工作流 / 视频 看板 / 短视频 批量制作。
3. 最新 AI 生成工作流：AI 生成 工作流 / 智能体 自动化 / 多模态 内容生产。
4. 最新 AI 用法与功能：AI 新功能 / AI 用法 实战 / 模型 功能 更新。

取得授权并刷新当前会话工具后再执行：逐项检索→按链接去重→读相关正文→记录标题/链接/原文日期/实际检索日期→以自写短摘要提炼方法、证据强度和反例→与现有功能差距对应→写改进和验收条件→标记待验证/实施中/已验证/不采用。模型/产品新功能用官方文档复核，不把帖子日期当功能发布日期。会员全文不得进入静态站、Git 或公共导出；只保存自写方法与必要出处。

## 与抓取/生成模块的接口

抓取负责人可沿同一原文链接记录账号、作品样本与指标覆盖；生成负责人可把已验证方法用于来源卡→个人差异→原创冲突→可编辑草稿，并把验收结果回填实施状态。本轮没有真实来源，不输出假标题、假链接或捏造已完成的研究结论。

## 尚待完成

- 主流程完成官方 OAuth，刷新会话后执行四主题检索与正文验证。
- 真正的历史批次数据需研究产生；当前批次与主题筛选可操作，首批有四项待检索计划。
- 来源笔记录入后可筛选、调整实施状态、刷新重读及导出；数据仅本机，云同步和导入留给后续独立改动。

## 验证和授权交接补充

- 已通过原有 64 项项目测试；新增两项构建/批次诚实状态检查，合计 66 项。
- EgoLite TaskSpace 17 实测初始深链接打开本标签；主题筛选为视频后仅显示一项；状态选“已验证”显示明确空状态，改“待检索”恢复一项。
- 后续新增的目标模块、Skill、证据状态、验证结果、笔记编辑/删除及保存持久化尚未 UI 验收。用户控制空间未交还，不能继续操控；不要把测试通过写成全部 UI 验收通过。
- 标签记录的状态可回填；“已验证”要求证据状态“已复现”；编辑已有已验证记录会回到待验证，避免内容变更保留旧结论。
- 当前 OAuth：原 TaskSpace 15 微信登录页对应等待进程已结束；本轮在 TaskSpace 17 生成新页并 handOff 后回执异常，等待程序提前退出。已告知用户不要继续旧链接，回复“继续授权”后才接管同一空间重新生成。
- 本轮等待脚本 scys-oauth-flow.mjs 已把 SCYS_READY 输出移至 handOff 之前，且浏览器非零退出不再自动 kill 官方 OAuth 子进程；需用户交还控制后实际复验。脚本不读取凭据，仅调用 codex mcp login --no-browser，授权 URL 只在内存中传给 EgoLite。未正式验证授权成功，不声称已修复 OAuth。
- 主流程对应 Skill 的正式名称/版本尚未交付，页面写明待创建，不捏造版本。
- 用户提供生财管理页证据：Windows 两条连接已收到授权但客户端未取回凭据；苹果连接使用中。未修改任何既有连接。
- 后台诊断官方 codex mcp login --no-browser：它打印“Callback URL (input hidden)”并接受回调 URL，同时本机 redirect_uri 的随机端口 TCP 探测为 listening。诊断流程未打开浏览器、未收取凭据，在诊断后停止。问题不能简单归因为“没有监听”；现有证据直接证明本轮交接错误路径提前 kill 官方子进程。
- 修订等待脚本已增加实际回调 TCP readiness 检查；只有监听存在且官方子进程未退出时才允许打开 EgoLite。浏览器回执失败保留官方进程等待，浏览器控制权交接与凭据取回解耦。尚需用户回复“继续授权”后在同一任务页端到端复验，不声称凭据已经取回。
