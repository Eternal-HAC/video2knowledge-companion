# PRD.md

## v0.10.0 本地任务进度与读取恢复

用户能区分连接检查、提交任务、后台处理和读取结果。检查时停止或超时，明确提示未提交任务。提交开始后继续提示后台任务可能运行。读取暂时失败时，提供 30 秒单次重读窗口，通知与单任务状态栏显示剩余时间。倒计时不重建按钮，不显示路径、任务 ID 或服务端自由文本。休眠恢复后，超期点击不得触发重读。禁止自动重提任务。

## v0.9.0 写入确认

用户在同一个 URL 窗口内能确认目标笔记、操作和受影响的区域。仅摘要流程提示第三方处理与潜在费用。取消、空输入、输入法选词和按键自动重复不得提交。确认时发现目标或内容与启动时不一致，应中止并保留编辑结果。侧栏只读操作保留原入口。

## 产品目标

Video2Knowledge Companion 帮助用户把 YouTube 或公开 Bilibili 视频的字幕、时间戳和可选摘要安全写入当前 Obsidian 笔记。

## 核心原则

- 官方 Obsidian Web Clipper 负责网页剪藏，本项目不重写浏览器剪藏器。
- 以 obsidian-yt-transcript 作为字幕、时间戳和 Obsidian 插件基础。
- 原始 transcript 必须保留；LLM 失败不能导致 transcript 丢失。
- 不得静默覆盖用户内容；不得泄露凭据。

## v0.1 范围

- 首选读取当前笔记 Frontmatter 中的 source/url 字段作为视频来源，并将其作为 PromptModal 的初始值。
- 若 Frontmatter 未指定，再以上游已有的 URL 检测作为兼容回退（选中文本、剪贴板）；检测到的 URL 同样作为 PromptModal 初始值。
- PromptModal 中用户实际提交的值可以覆盖预填的检测值。
- 保留上游选中文本、剪贴板回退与 Prompt 最终确认。
- 获取可用字幕（优先用户指定语言，回退可用语言）；无字幕时向用户明确提示，不静默失败。
- 将 transcript 与时间戳写入受控 transcript 区域（或等价非覆盖机制），重复执行不得静默覆盖用户正文。
- 保持原有侧栏命令与面板功能不变。

## v0.2 范围

- 提供官方 Obsidian Web Clipper 可导入的 YouTube companion note 模板。
- 模板将原始页面 URL 写入 `source` 属性，供插件读取。
- 模板负责元数据、描述和笔记骨架；transcript 由 Obsidian 插件写入受控区域。
- 不使用 Web Clipper Interpreter、`{{transcript}}` 或自定义浏览器脚本。
- Frontmatter、并发 key 和 editor 绑定 editorCallback 的 ctx.file；缺失目标文件时明确提示并停止。
- URL 确认后保存内容快照；字幕返回时目标文件或内容变化则拒绝写入并提示。
- 区域 marker 仅允许 column 0 独占行且不得带首尾空白；缩进或带尾随空白的近失 marker 一律 fail closed，不追加新区域。只使用上下文检查得到的安全坐标。

## v0.3 范围

- 桌面端通过显式命令调用本机 loopback Video2Knowledge 服务，不在普通字幕失败后自动触发下载或 ASR。
- 只传视频 URL、复用策略、字幕优先、Whisper 模型和 GPU 开关，不传凭据。
- 等待期间绑定 `ctx.file`、目标路径与正文快照；本地停止等待不宣称已经取消后端任务。
- 后端返回的原始带时间戳 Markdown 仍写入受控 transcript 区域。

## v0.4 范围

- 提供显式 DeepSeek 摘要命令，复用本机 Video2Knowledge 服务已保存的 DeepSeek 配置；插件不接收、不保存 API Key。
- 固定生成 detailed 摘要，不在本阶段提供自由提示词、改写或多风格选择。
- 摘要写入当前笔记独立 `YSummary` 受控区域，默认位于 transcript 区域之后。
- 摘要失败、取消或目标变化不得修改原始 transcript 和用户正文。

## v0.5 范围

- Bilibili 只通过本机 loopback Video2Knowledge 服务接入，不扩展上游 YouTube 直连字幕命令。
- 首版只保证公开、无需登录的 `bilibili.com/video`、BV/av 分享文本与 `b23.tv` 链接；私有、会员、地区限制和必须登录的字幕不属于保证范围。
- 插件不接收、保存或发送 SESSDATA、bili_jct、buvid3 等 Bilibili 凭据；无 Cookie 不可用时显示稳定错误并停止。
- Phase A 提供平台中立的本地转录命令，同时保留现有 YouTube 命令和命令 ID；Phase B 让现有 DeepSeek 摘要命令接受公开 Bilibili 视频并复用同一套分 P 预览与显式选择。
- 平台中立命令固定为 `insert-video-transcript-local`（Insert video transcript using local service）；YouTube 请求保持原五字段，Bilibili 先调用 `/api/bili-pages`，转录时只额外发送明确选择的 `bilibili_pages`。
- Bilibili 多 P 必须先调用本地后端预览页清单，并由用户显式选择至少一个分 P；上次明确选择优先，其次采用 URL 的 `?p=N`，其余情况默认不选择。
- 后端返回的带时间戳 Markdown 继续写入现有 `YTranscript` 受控区域，沿用目标快照、并发保护和 fail closed 规则。
- Bilibili 摘要继续写入独立 `YSummary` 区域，只向 `/api/summarize` 额外发送明确选择的 `bilibili_pages`；不增加 Cookie、Key、自由提示词或自动重试。
- Bilibili 网页接口属于可能变化的非发布契约；插件只依赖本地后端稳定 JSON 契约，不直接调用 Bilibili API 或复制 yt-dlp 逻辑。

## v0.7 Beta Hardening 范围

- 设置页提供显式本地服务连接测试，只验证 loopback 地址、服务身份和版本，不启动转录、不读取凭据。
- 本地转录和 DeepSeek 摘要显示持久进度提示；只显示有限状态与合法百分比，不展示后端自由文本、任务 ID、路径或凭据。
- 桌面状态栏同步显示当前本地任务；并发任务只显示任务数量，单任务恢复显示其有限状态，任一任务结束不得误隐藏仍在运行的任务。
- 提供“停止等待”入口；该操作只停止插件轮询，必须明确提示后端任务可能继续运行。
- 为插件命令注册、设置迁移、设置保存、连接按钮和卸载清理增加自动化测试。
- 文档给出可复现的 Windows 后端安装、兼容版本、首次模型下载和故障排查路径。
- 本阶段不改变后端任务、不新增凭据字段、不自动重试付费摘要、不创建正式 Release。

## v0.7.1 稳定性范围

- 设置页与字幕面板只接受正整数间隔。搜索、显示和复制使用同一分组，复制成功提示以系统实际写入结果为准。
- 更新或禁用插件时由 Obsidian 保留面板布局。旧请求失效，重载后用户笔记保持完整。
- 移动端保留直接字幕功能，桌面端提供本地服务设置和任务状态栏。

## v0.8.0 首次使用与失败恢复

- 第一次使用时，设置页直接说明当前笔记如何插入公开 YouTube 字幕。桌面用户还可查看本机服务启动与 DeepSeek 费用提示。打开页面不发请求，移动端不显示本机配置。
- 点击 Test connection 后只读取本机健康端点。八秒内给出版本或可采取的下一步，结果保留到离开设置页或修改地址。过期响应不得覆盖新结果。
- 同一笔记一次只接受一个本地任务，其他笔记可同时运行。先检查受控区域，写入前复核编辑器、文件、正文、任务和停止状态。超时或停止后不再继续提交、下载或写入。
- 已确认任务的查询或下载暂时失败时，用户可在进度提示中选择 Retry read 一次，只重复该次 GET。任务 ID 不落盘，禁止自动重提转录或付费摘要。提交结果不明时先检查后端。
- 字幕搜索可清空，在匹配段之间循环跳转，保持筛选复制行为。恢复空面板时显示打开字幕的指引。

## 后续阶段

1. [社区收录](https://community.obsidian.md/plugins/video-to-knowledge-companion)已确认。0.10.3 在隔离库验证了新 ID `video-to-knowledge-companion` 启用、重载和从旧 ID 手动迁移。客户端从目录直接安装另行验证。后端模型名页脚修复随对应后端版本交付。
2. 已更新安装说明并完成[社区反馈本地复核](docs/community/0.10.2-remediation.md)。按[收录记录](docs/community/0.10.2-review.md)核对目录贡献者字段，跟进下一发行版的来源证明和扫描结果。保留既有公开条目，无需重复提交。
3. Web Clipper 手工验收暂缓。

## 明确不做

- 抖音登录、小鹅通、Cookie 自动管理。
- 自研下载器、自研 ASR 框架。
- Agent/MCP、完整浏览器扩展。
- 重写 Obsidian Web Clipper。
