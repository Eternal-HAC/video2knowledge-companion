# ROADMAP.md

## v0.1 — YouTube 有字幕视频写入当前笔记

- [x] 复用上游字幕获取逻辑，保持 domain/obsidian 分层。
- [x] 在命令中支持"插入当前笔记"作为默认输出目标。
- [x] 验证时间戳格式与链接可用性。
- [x] 本轮安全返工通过 npm test、npm run lint、npm run build、git diff --check 和局部格式检查（129 个测试）。
- [x] 明确验收：读取当前笔记 Frontmatter 的 source/url；支持中文 Unicode 字幕；保持 Frontmatter 有效；重复执行结果稳定；无可用字幕时明确提示用户。

## v0.2 — Web Clipper 模板

- [x] 调研官方 Obsidian Web Clipper 模板变量、导入方式和触发规则。
- [x] 提供可导入的 Video2Knowledge YouTube companion note 模板。
- [x] 用契约测试固定 `source={{url}}`、YouTube 触发器和单一 transcript 所有权。
- [ ] 在真实浏览器和 Obsidian 中完成导入与端到端手工验收（已确认 Chrome 安装官方 Web Clipper 1.7.1；当前自动化安全策略不能控制扩展页面）。

## v0.3 — 无字幕 ASR

- [x] 审计 Video2Knowledge-next 本地 FastAPI 契约（health / transcribe / task / task transcript）。
- [x] 确定集成方式：复用本机 loopback HTTP JSON 服务，插件侧只做纯客户端；desktop-only、显式命令、不自动回退、不传凭据。
- [x] Phase A：新增 src/video2knowledge 客户端与契约测试（不含真实联调）。
- [x] Phase B1：新增 Obsidian requestUrl transport 与转录任务编排器（依赖注入、无真实网络）。
- [x] Phase B2：接入插件显式命令、设置 UI 与受控区域笔记写入（自动化测试，无真实网络）。
- [x] 真实后端联调：平台字幕与强制 Whisper base ASR 均完成端到端验证。
- [x] 真实 Obsidian 与真实后端联合验收：隔离 Vault 中旧 YouTube 本地 ASR 命令通过 base CPU 真实产物写入 4 行时间戳，Frontmatter、正文 canary 与唯一受控区域均保持正确。

## v0.4 — 可选 DeepSeek

- [x] Phase A：新增固定 DeepSeek detailed 摘要客户端、编排器、显式命令与独立受控区域，完成离线自动化验证。
- [x] 使用本机已保存 DeepSeek 配置完成一次真实摘要验收：脱敏配置确认 DPAPI 安全存储与 `deepseek-flash` 模型，连接测试成功；隔离 Vault 仅提交一次 detailed/note/reuse 任务并生成非空 YSummary 区域，原 Transcript、Frontmatter 与正文 canary 保持不变。

## v0.5 — Bilibili

- [x] 审计后端 Bilibili URL、分 P、AI 字幕、ASR 回退、合并与无 Cookie 失败边界。
- [x] 完成公开单 P 视频的无 Cookie `/api/bili-pages` 与 transcript-only 黑盒验证，取得非空带时间戳 Markdown。
- [x] 确认官方开放平台未提供本产品所需的公开字幕下载契约；当前实现依赖可能变化的网页接口与 yt-dlp 适配。
- [x] Phase A：实现平台中立的本地转录命令、Bilibili URL 识别、分 P 预览与显式选择；不接入 Cookie。离线自动化验证 16 suites、402 tests 通过。
- [x] Phase A 后端真实契约验收：公开单 P 与公开多 P 显式选页均完成；多 P P2 返回非空 Markdown 和 7 个时间戳，任务清单记录 selected_pages=[2]、total_pages=2。
- [x] Phase A Obsidian 真实验收：隔离 Vault 已通过多 P Modal、P2 默认选择、真实写入与重复执行幂等；独立 loopback 模拟服务已在原生 UI 重放无可转写文字任务失败与 Bilibili 风控预览 HTTP 失败，固定脱敏提示正确且笔记哈希不变。
- [x] Phase B 离线实现：现有 DeepSeek 摘要命令支持公开 Bilibili URL/BV/av/b23.tv，复用分 P 预览与显式选择，并只向摘要请求附加 `bilibili_pages`；保持无 Cookie、插件侧无凭据、单次提交和独立 YSummary 写入。19 suites、444 tests 通过。
- [x] Phase B 真实联合验收：隔离 Vault 中明确选择 P2 后仅提交一次真实 DeepSeek detailed/note/reuse 任务并完成；唯一 YSummary 区域非空，Transcript、Frontmatter 和正文 canary 保持不变。完整重启后确认摘要选择按钮为 `Summarize selected parts`，随后取消，没有再次提交 provider。

## v0.6 — 发布

- [x] 完成官方发布要求与当前仓库的只读差距审计。
- [x] 移除 Prompt 输入框的 JavaScript 内联样式，改用作用域 CSS。
- [x] 确定正式插件名称、唯一插件 ID、作者署名和首个衍生版本号；仓库地址留作发布前外部闸门。
- [x] 更新 README、manifest、package、package-lock 与 versions.json，并增加完整网络、剪贴板、本地后端和隐私披露。
- [x] 创建公开 GitHub 仓库，并把 CI 改为只读最小权限验证；把 Release 改为人工触发且不自动修改源码、commit 或 push。
- [x] 增加无依赖的发布元数据/资产校验脚本，建立全仓库 Prettier 基线。
- [x] 完成发布候选静态构建、三件套哈希和 ZIP 内容验收。
- [x] 完成隔离 Vault 全部插件命令验收：覆盖直连字幕、旧 YouTube 本地 ASR、平台中立 Bilibili 多 P、本地 DeepSeek 摘要、重复执行、目标切换、歧义 marker、插件重载、失败不写入及双任务状态栏。Web Clipper 属于独立浏览器扩展人工闸门。
- [x] 发布 [GitHub Release 0.7.0](https://github.com/Eternal-HAC/video2knowledge-companion/releases/tag/0.7.0)，核实独立资产与 ZIP 一致。
- [x] 在上游仓库提交[衍生插件公开许可请求 #93](https://github.com/lstrzepek/obsidian-yt-transcript/issues/93)。
- [x] 取得[原作者公开同意](https://github.com/lstrzepek/obsidian-yt-transcript/issues/93#issuecomment-7799496394)，核实仓库贡献记录、README 与 MIT 署名。
- [x] 已提交收录，核实[公开条目](https://community.obsidian.md/plugins/video-to-knowledge-companion)、作者关联、网站搜索与安装入口。
- [ ] 核对开发者后台历史回执及目录贡献者字段。客户端目录安装验收见 0.10.2。

## v0.7 — Beta Hardening

- [x] 设置页增加 loopback 服务连接测试，返回有限、脱敏的身份和版本结果。
- [x] 本地转录与 DeepSeek 摘要接入持久进度提示和“停止等待”入口；停止等待不发送后端取消。
- [x] 借鉴同类插件的持久状态反馈，增加并发安全的 Obsidian 状态栏任务摘要；Notice 继续承担停止等待操作。
- [x] 进度 UI 不显示后端自由文本、任务 ID、路径或凭据，只显示固定状态与 0–100 的合法百分比。
- [x] 增加插件生命周期、设置迁移、设置保存、连接按钮、进度和本地取消自动化测试。
- [x] README 增加 Windows 便携后端安装、已验证兼容矩阵、首次模型下载和故障排查。
- [x] 在隔离 Vault 中以模拟后端实测连接按钮、进度更新、停止等待、转录及摘要成功写入。
- [x] 隔离 Vault 已通过真实后端联合流程、单任务状态栏和插件重载；独立 loopback 模拟服务已在原生 UI 中稳定保持转录与摘要两个并发任务，验证 2→1→0 状态栏生命周期与 Stop waiting 不发送后端取消。
- [x] 真实 DeepSeek 摘要通过保存配置、单次提交与独立 YSummary 区域完成联合验收。
- [ ] Web Clipper UI 验收仍受浏览器扩展控制策略限制，保留外部人工闸门。

## v0.7.1 稳定性

- [x] 设置和侧栏采用相同的正整数校验，处理已有异常设置和快速连续保存。
- [x] 校验搜索结果、短链接、已有时间参数和剪贴板失败反馈。
- [x] 覆盖延迟视图加载、卸载后旧回调失效及移动端设置，核实 0.16.0 API 类型兼容性。
- [x] 通过全量自动化和本地候选 ZIP 校验。
- [x] 在隔离 Vault 验证插件启用、设置保存、两次应用重载后面板位置和笔记完整性。
- [x] 已发布 [0.7.1](https://github.com/Eternal-HAC/video2knowledge-companion/releases/tag/0.7.1)，核对远端标签、三个独立文件和 ZIP。

## v0.8.0 首次使用与失败恢复

- [x] 桌面与移动端分开引导，提供限时、可复查的本机连接诊断。
- [x] 跨命令防止重复提交，提交前检查笔记，停止后拒绝迟到结果。
- [x] 在原任务上提供一次手动重读，覆盖失败、超时和目标变化。
- [x] 支持字幕搜索定位、清空、键盘导航和空面板引导。
- [x] 全量自动化、构建、旧版 API 类型检查、解压实包与本机模拟服务联调。
- [x] 隔离部署 0.8.0 原包，复核资产哈希与窗口身份。
- [x] 核对隔离库的启用清单和字幕侧栏保存状态。
- [x] 通过实包读取公开视频字幕，使用内置浏览器和合成数据补测窄栏字幕导航。
- [x] 在 Obsidian 1.15.0 验证命令、指引、诊断、防重复、重读、停止等待、真实 YouTube 字幕导航、中文输入法与重载。
- [x] 修复重载后反复新增空字幕标签的问题，在隔离库复验单页布局与迟到响应保护。
- [x] 隔离安装开发依赖并同步仓库，验证覆盖率、全量测试、构建和资产哈希，审计告警从 28 项降至 0。
- [x] 常规 CI 增加开发依赖高危及以上检查，在本地验证两条审计命令。
- [x] 确认发布 0.8.0，按仓库工作流构建。[发行页](https://github.com/Eternal-HAC/video2knowledge-companion/releases/tag/0.8.0)提供三个独立资产和 ZIP。

## v0.9.0 写入确认与误操作保护

- [x] 预览目标路径与新增或替换范围，提示摘要费用，支持取消。
- [x] 提交前检查正文和标记，回归测试输入法、重复回车及确认期间的编辑。
- [x] 在隔离 Vault 验证真实弹窗、模拟服务请求次数与写入范围。
- [x] 修正任务提交前的提示，验证健康检查与提交期间的笔记变化，准备本地候选包。
- [x] 0.9.0 已在 main 发布并回下载验证全部资产。
- [x] 分别核实上游同意、GitHub 发行和官网上架，见[收录记录](docs/community/0.10.2-review.md)。

## v0.10.0 本地任务进度与读取恢复

- [x] 更新开发工具链中的三处 semver，复查生产与开发依赖。
- [x] 区分服务检查、提交与读取，处理停止、超时和倒计时过期。
- [x] 实包与桌面验证单次重读、提交次数及迟到响应。
- [x] 确认发布 [0.10.0](https://github.com/Eternal-HAC/video2knowledge-companion/releases/tag/0.10.0)，通过 main 工作流生成发行资产。

## v0.10.1 与 v0.10.2 社区提交

- [x] [0.10.1](https://github.com/Eternal-HAC/video2knowledge-companion/releases/tag/0.10.1) 更新插件 ID、包元数据、安装目录和发行 ZIP 名称，保留 GitHub 仓库名。
- [x] [0.10.2](https://github.com/Eternal-HAC/video2knowledge-companion/releases/tag/0.10.2) 修正设置标题、状态栏样式、最低版本和回归测试，核验发行资产与构建一致。
- [x] 按提交计划复核时间戳、剪贴板和重载测试，归档[评分卡 101 项](docs/community/0.10.2-scorecard.csv)。
- [x] 对照 101 个编号完成[本地排查与修正](docs/community/0.10.2-remediation.md)，保留原始快照。新增类型检查和异常回归。
- [x] 更新 README 收录和迁移说明，补充剪贴板访问条件及贡献指南。

## v0.10.3 社区反馈修正

- [x] 在独立配置的隔离库停用旧 ID，部署并启用新 ID。实测设置搜索、连接检查、停止等待、摘要重读、分离窗口和冷启动幂等性。
- [ ] 核验正式资产和来源证明，对照[逐项处理表](docs/community/0.10.2-remediation.csv)记录社区复扫差异。
- [ ] 在干净隔离库另测客户端目录安装与真实中文输入法选词。

> 各阶段实现方式与优先级可能随审计结果调整。
