# 视频 Skill 路由命令行

Node.js 22 或更新版本，运行无需安装依赖。需要本机可读的真实 Skill 文件。路由只读取输入数据和技能目录。

```sh
node bin/skill-router.mjs --version
node bin/skill-router.mjs --in diagnosis.json --audio audio_profile.json --out skill_route.json
node bin/skill-router.mjs --check skill_route.json --audio audio_profile.json
node bin/skill-router.mjs --check skill_route.json --stage 6 --evidence mix_audit.json
node bin/skill-router.mjs --check skill_route.json --stage 7 --evidence qa_report.json
node --test test/*.test.mjs
```

诊断文件覆盖七项分类，选填细分赛道。可以直接内嵌 `audioProfile`，也可以通过 `--audio` 提供。两者同时出现时必须相同。完整原片的曲风与 BPM 须经实际核验，封面重构须说明取源失败位置、实际可用素材和重构边界。

`--check` 重新计算路由、校验文件及底层技能路径。第 3 至 5 步核对已提供的计划和预算约束。第 6、7 步必须提交同片号的成片证据，含旁白开关、实测旁白和人声类型、有效镜长与原素材慢播复核、每个源动作对应的成片画面触发秒数与 Foley 起点、曲风和 BPM 对照试听结论以及人声闪避。测量字段见 `engine.mjs` 中的 `assertRouteGate` 和测试的 `measured` 示例。任一门禁失败以非零退出。制作入口须先等此次校验成功。

`examples/` 的 #25 校验应返回 `ERR_MISSING_SOURCE_BGM_BPM`。真实取证发现本地原片下载缺音轨，老板实审只确认了无旁白，精确 BPM 和 Foley 锚点待补采。规则集中包含用于规则回归的标注向量。其假定值不可填入真实项目的取证文件。

```sh
node bin/skill-router.mjs --in examples/case25-diagnosis.json --audio examples/case25-audio_profile.json
```

`video-mold-*` 是模具 ID。执行路径始终指向注册表中的真实底层 Skill。未补齐重构披露与动作锚点的两组原始扩展向量仍验证规则命中，并在正式运行路径断言拒绝。
