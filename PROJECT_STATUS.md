# PROJECT_STATUS.md

## 当前阶段

### 2026-12-20 0.10.3 发布前验收通过

- 对照[社区整改表](docs/community/0.10.2-remediation.csv)完成修复。0.10.3 候选包的 25 套 679 项测试、lint、格式、构建、发行校验和差异检查均通过。保留最低 Obsidian 版本 1.7.2。
- Windows 上用独立配置和隔离 Vault 启动 Obsidian 1.15.0。备份后保留并停用旧 ID 0.10.0，仅启用新 ID 的候选包，重新配置测试地址和快捷键。旧版文件哈希未变。设置搜索定位 Test local service，连接测试通过。
- 首次服务不可达时笔记未变。切换到主机 loopback 模拟服务后，摘要一次提交、两次读取，仅摘要区更新。转录停止等待后收到迟到响应，原笔记未变。分离窗口转录成功，主窗口同步，冷启动重跑后笔记 SHA-256 一致。
- 实机使用本地候选包和模拟服务。直连字幕确认窗测试到取消为止。未使用真实视频提供方、付费模型或私人 Vault。客户端目录自动安装、真实中文输入法选词与正式发布后的社区复扫分别跟进。

### 2026-12-19 社区反馈已逐项复核，修正版仅在本地

- 本地 main 已从 0835ceb 快进到远端 5e0d839。七份未提交记录在同步前已备份，同步后逐一验过哈希。原始收录记录与评分卡内容保持不变。
- [逐项处理表](docs/community/0.10.2-remediation.csv)与[复核说明](docs/community/0.10.2-remediation.md)对应原 101 个编号。95 条警告均有本地修正。两项构建证明已配置待签发。两处输入法兼容、手动 ZIP 和剪贴板功能有意保留。README 已更新收录、安装、迁移与隐私说明，另补贡献指南。
- 新增 lint 规则复现原版 72 条命中，工作区为 0。25 套 679 项测试、lint、格式、构建和发行元数据检查通过。工作区构建的模拟服务验收通过，摘要只提交一次，取消后迟到转录未写入。未升级版本，未发布。官网仍为原 0.10.2，客户端实测、GitHub 签发、社区复扫待完成。

### 2026-12-19 社区已上架，公开版本 0.10.2

- 在 [Obsidian Community](https://community.obsidian.md/plugins/video-to-knowledge-companion) 搜索 Video2Knowledge 已命中目标插件，公开页面提供 Add to Obsidian。当前 ID 为 `video-to-knowledge-companion`，最低版本为 Obsidian 1.7.2。下方未受理、未获回复等记录仅代表当日状态。
- 原作者已于 12 月 17 日[公开同意独立收录](https://github.com/lstrzepek/obsidian-yt-transcript/issues/93#issuecomment-7799496394)。[PR #1](https://github.com/Eternal-HAC/video2knowledge-companion/pull/1) 完成 ID 变更，[PR #2](https://github.com/Eternal-HAC/video2knowledge-companion/pull/2) 修正设置标题、状态栏样式及兼容版本。两次均已合并并发布。
- 对 [0.10.2](https://github.com/Eternal-HAC/video2knowledge-companion/releases/tag/0.10.2) 对应提交 `5e0d839` 独立复验，647 项测试、lint、格式、构建和发行校验通过。四项下载摘要与 GitHub 一致，ZIP、独立文件和本地构建三方一致。
- [问题记录与提交证据](docs/community/0.10.2-review.md) 包括历史阻塞和五次失败 CI 的修复链。[评分卡逐项清单](docs/community/0.10.2-scorecard.csv) 保存了 95 条警告和 6 条其他发现，未当作已解决。公开页显示 Health Excellent、Review Caution。
- 仍待核对目录贡献署名、开发者后台历史记录、客户端目录安装和旧 ID 升级。复核时官网仍展示 README 中过时的未收录文案。Web Clipper 暂缓。

### 2026-12-17 [0.10.0 发行版](https://github.com/Eternal-HAC/video2knowledge-companion/releases/tag/0.10.0)

本版改进本地任务进度提示、停止等待和失败重读倒计时。最低 Obsidian 版本保持 0.16.0。

### 2026-12-16 0.10.0 本地候选版

- [正式版 0.9.0](https://github.com/Eternal-HAC/video2knowledge-companion/releases/tag/0.9.0) 已发布，远端提交 c41f63c，四个资产已回下载核验。下方 RC1 记录为发布前快照。
- 开发依赖只更新两份 semver 6.3.1 至 6.3.2 和一份 7.7.4 至 7.8.6。生产和含开发依赖两次 npm audit 均为零告警。未新增依赖。
- 自动化通过 22 套 647 项，含倒计时、休眠后过期、停止与超时。lint、格式、构建与发布元数据通过。ZIP 三文件哈希与隔离库部署一致。模拟环境实包测试首次缺少定时器接口，补齐测试环境后通过。
- Windows Obsidian 1.15.0 独立测试库使用本机模拟服务。检查阶段停止时任务数为零。摘要首次下载返回 503，状态栏和通知同步显示 30 秒与 22 秒，按钮保持原位。重读成功，1 次摘要提交、2 次读取。转录读取期间停止，22 秒后迟到响应未改变笔记 SHA-256。未请求真实模型。证据位于 .runtime/v010-20261216/desktop/evidence.json 和 verified/smoke-result.json。
- [上游申请 #93](https://github.com/lstrzepek/obsidian-yt-transcript/issues/93) 仍开放且未收到评论。按 ID 与仓库名核对社区目录，未找到本插件。未重复提交申请。

### 2026-12-16

#### 0.9.0 本地候选版

- 三个写入流程共用原有 URL 确认框，显示目标路径、新增或替换范围、操作按钮和取消入口。摘要附带 DeepSeek 数据与费用提示。
- 自动化验证通过。22 套 637 项测试，包含 4 项命令回归和 6 项弹窗测试。lint、格式、类型检查、构建和发布元数据检查通过。ZIP 解包后三个文件逐一通过 SHA-256 比对。
- 0.9.0 ZIP 实包测试通过。加载解压后的 main.js，模拟 Obsidian 并连接本机 HTTP 测试服务。11 个场景覆盖取消、正文变化、目标切换、首次写入和替换。转录与摘要各提交两次，交叉替换未改变另一区域，正文与 Frontmatter 保留。另测失败重读和停止等待，迟到响应未写入。证据保存在本地 .runtime/e2e-090-20261216-102338 的 preview-final/reports.json 与 smoke/smoke-result.json。
- Windows Obsidian 1.15.0 隔离库实机验收通过。长路径换行、摘要费用、取消、空地址、中文输入法选词与组合回车正常。确认时编辑或移走原笔记均未提交。模拟服务转录和摘要各两次，替换仅修改目标区域。另一次转录等待期间切换笔记，32 秒后服务返回，两篇笔记均无迟到结果。原笔记哈希未变，切换笔记离开后仅 CRLF 变为 LF，首次写入时混合换行也统一为 LF。证据见本地 .runtime/e2e-090-20261216-102338/desktop-1234。未请求真实 YouTube 或 DeepSeek。
- 0.9.0 RC1 已修正提交前提示。640 项测试、lint、格式、构建及发布校验通过。修正后 ZIP 在模拟 Obsidian 与本机 HTTP 服务上通过 11 个操作场景和 4 个提交阶段检查。未重新执行整套桌面验收。生产依赖零告警，开发依赖 semver 一项中危 GHSA-rfgr-cjwv-66j6，未触发高危门槛。候选包、哈希、说明和日志保存在 .runtime/release-090-20261216-rc1。本地 0.9.0 标签指向上游 YTranscript 4e9fd65，禁止将该标签作为本项目版本推送。尚未发布。
- [公开发行版](https://github.com/Eternal-HAC/video2knowledge-companion/releases/tag/0.8.0)仍为 0.8.0。按仓库和插件 ID 查询[社区目录](https://github.com/obsidianmd/obsidian-releases/blob/master/community-plugins.json)未命中。[上游授权请求](https://github.com/lstrzepek/obsidian-yt-transcript/issues/93)仍开放，评论数为零。本轮未重新提交申请，未核实面板账号绑定状态。

### 2026-12-13

#### 0.8.0 发布

- [0.8.0 发行页](https://github.com/Eternal-HAC/video2knowledge-companion/releases/tag/0.8.0)提供安装包及说明。请以本项目远端标签为准。本地继承的上游同名标签指向 YTranscript 的 `9325170`，不用于本项目发布。
- 0.8.0 修复了 0.7.1 在下载期间停止等待后仍可能写入的问题。最低 Obsidian 版本保持 0.16.0。审核和发布记录见 [CI](https://github.com/Eternal-HAC/video2knowledge-companion/actions/workflows/test.yml) 与[发布工作流](https://github.com/Eternal-HAC/video2knowledge-companion/actions/workflows/release.yml)。

### 2026-12-12

#### 0.8.0 本地验收

- **桌面验收通过**。在 Windows 的 Obsidian 1.15.0 隔离库中，编辑笔记时可见六条命令。空面板和设置页显示使用说明及费用提示，打开设置未触发请求。点击连接测试后显示服务版本，短提示消失后诊断结果仍保留。关闭模拟服务后，转录命令显示服务不可达，笔记保持原样。
- **真实字幕与输入法**。通过 Obsidian 打开公开 YouTube 视频，每两行分成 31 段。搜索 `you` 命中 30 段，改为四行分组后命中 16 段并回到第一条。中文输入法组合期间未提前筛选，回车确认后仍在第一条。键盘和按钮可双向循环，无结果时禁用上下按钮，清空后恢复全部字幕和输入焦点。
- **重载与侧栏修复**。原包在重载后重新打开视频，标签数从 1 增至 2、3。修复后同侧空字幕页得到复用，三页状态下未出现第四页。手动关闭本轮产生的两个空测试页后，再次重载和取字幕，侧栏仍只有一页。最终保留原有两行分组、一个字幕页和合成测试笔记。
- **开发依赖和自动化**。在 Windows、Node 24.2.0、npm 11.18.0 下，隔离副本通过严格引擎和 peer 依赖检查，禁用安装脚本后全新安装 362 个包。直接开发依赖版本不变，锁文件条目从 453 减至 411。全量审计从 27 项中危、1 项严重降至 0，生产审计仍为 0。常规 CI 增加开发工具链检查，远端 CI 和 Dependabot 未复验。
- **本地验证**。干净副本和原仓库分别通过 21 套 Jest 共 627 项、lint、格式、构建和发布元数据检查，新增 12 项侧栏测试。干净副本行覆盖率为 85.88%。用 0.16.0 历史 API 对 33 个源码文件做类型检查，诊断为 0。仓库、干净副本、新候选 ZIP 和隔离库的三个插件资产 SHA-256 一致。
- **真实 Obsidian 与本机模拟服务**。原包和修复包各验证一轮。每轮摘要仅提交一次，首次下载返回 503，同笔记转录命令被拦截，点击重读后只重复下载。随后单独启动转录，在下载阶段停止等待，22 秒后返回的结果未写入。两轮都核对了 `Acceptance 080.md`，仅摘要区内容变化，Frontmatter、原始字幕与正文完全保留。没有调用真实 DeepSeek 或 ASR 模型。
- **补充验证**。此前通过 Node HTTP 适配器取得 61 条非空带时间戳字幕，并用内置浏览器、模拟 Obsidian API 和合成字幕检查了 232 和 300 像素侧栏，两种宽度均未出现横向溢出。

#### 0.7.1 发布与社区目录

- **公开版本** [0.7.1](https://github.com/Eternal-HAC/video2knowledge-companion/releases/tag/0.7.1) 已发布。[CI](https://github.com/Eternal-HAC/video2knowledge-companion/actions/runs/48905455825) 和[发布工作流](https://github.com/Eternal-HAC/video2knowledge-companion/actions/runs/48905458384) 通过。远端 main 和 0.7.1 标签均为 `0f3eaf0`。四项下载的 SHA-256 与 GitHub 一致，ZIP 内三个文件与独立资产、隔离验收包逐一相同。本地旧标签 0.7.1 属于上游 `07977d5`，核对本项目请使用提交号或远端引用。
- **已知限制** 0.7.1 下载期间停止等待后仍可能写入，已在发布说明披露，列为 0.8.0 优先回归项。生产依赖审计通过，开发依赖仍有告警，依赖升级另行评估。

- **上一版本** [0.7.0](https://github.com/Eternal-HAC/video2knowledge-companion/releases/tag/0.7.0) 对应 `5e6d0bc`。三个独立资产逐一匹配发布 ZIP 内文件的 SHA-256。
- **社区目录**尚未受理。上次提交时 GitHub 账号未关联，仓库所有权校验失败。已向原作者提交[公开许可请求 #93](https://github.com/lstrzepek/obsidian-yt-transcript/issues/93)。GitHub 贡献者列表已包含 `lstrzepek`，本地 README 明确标注原作者及其贡献来源，LICENSE 保留原版权声明。再次提交前核实账号关联和原作者许可。Web Clipper 实机剪藏暂缓。
- **0.7.1 改动**包括间隔校验、设置写入顺序、侧栏搜索分组、时间戳链接、剪贴板反馈和卸载后的过期回调。移动端隐藏桌面本地服务设置，跳过桌面状态栏。
- **验证**通过 20 套 Jest 共 501 项、lint、格式检查、构建、发布校验和生产依赖审计。0.16.0 历史 API 类型检查通过，0.15.0 缺少两个 `getLeaf` 重载。解压候选 ZIP 后用模拟 Obsidian 接口验证六个命令、设置保存和重载。旧版客户端与移动端尚无实机验证。
- **桌面实机**在 Obsidian 1.15.0 的独立配置和隔离 Vault 中启用候选 ZIP 内的三个文件。应用重载两次后，六个命令仍可见，右侧保留一个 Transcript 面板，面板 ID 未变。间隔从 7 改为 11，输入 `2x` 和 `0` 均触发提示并回退至 11，重载后设置页和磁盘值均为 11。
- **数据完整性**退出隔离实例后，`Reload check.md` 的 SHA-256 仍为 `0941AAE94563B77474CF72DA2D5C1F84680DE7091C746AD83068780BF7300740`，Frontmatter、两段受控区域和首尾校验文本均未变。实机验证覆盖侧栏布局恢复，本轮未请求真实字幕、转录或摘要，剪贴板异常由自动化测试覆盖。

### 2026-11-18

后端模型名页脚已在独立工作区修复并通过离线 pytest（951 passed、3 skipped），该修复随对应后端版本交付。

### 2026-10-23 验收时状态

v0.6 公开仓库基线已建立并推送。v0.7 Beta Hardening 的实现仍在未提交工作区；真实后端与隔离 Obsidian 已通过 YouTube 字幕、YouTube base CPU ASR、Bilibili 多 P 显式选择、DeepSeek 摘要、目标切换拒写、歧义 marker 保持原样、幂等更新、插件重载、双任务并发状态栏及失败场景原生 UI 验收。Web Clipper 扩展 UI 仍受自动化安全策略阻塞。

## 上游基线

- 仓库：https://github.com/lstrzepek/obsidian-yt-transcript
- 当前 HEAD：24cebbcefab5ea3d320cfa8826e0070a44f487ce
- 标签：1.4.0
- License：MIT
- 原作者：Łukasz Strzępek

## 已完成

- [x] 目标目录为空，已完整克隆上游 Git 历史。
- [x] origin 已重命名为 upstream。
- [x] 只读检查 README、LICENSE、package.json、测试配置、源码结构、Git 状态。
- [x] 新增最小项目文档（AGENTS.md、PRD.md、ROADMAP.md、PROJECT_STATUS.md、DECISIONS.md、UPSTREAM.md）。
- [x] 文档已明确 v0.1 输入策略（Frontmatter source/url 优先）与写入策略（受控 transcript 区域）。
- [x] 实现 src/obsidian/frontmatter.ts 读取 Frontmatter source/url。
- [x] 实现 src/obsidian/transcript-region.ts 管理受控 transcript 区域。
- [x] 修改 src/obsidian/commands/insert-transcript.ts：Frontmatter 优先、受控区域写入、保持上游回退。
- [x] 新增测试：tests/obsidian/frontmatter.test.ts、tests/obsidian/transcript-region.test.ts、tests/obsidian/commands/insert-transcript.test.ts。
- [x] 新增 tests/**mocks**/obsidian.ts 与 jest moduleNameMapper 以支持 Obsidian API mock。
- [x] v0.1 安全返工后的 npm test、npm run lint、npm run build、git diff --check 和局部 prettier --check 全部通过。
- [x] 新增官方 Web Clipper 可导入的 YouTube companion note 模板与导入说明。
- [x] 模板写入 `source={{url}}`，并把 transcript 写入责任保留给 Obsidian 插件。
- [x] 新增 Web Clipper 模板契约测试。
- [x] v0.2 完成后 9 个测试套件、134 个测试全部通过；lint、build、diff-check 和本阶段文件格式检查通过。
- [x] marker 上下文补强：把带尾随空白的近失 marker 也纳入 fail closed，避免误判为缺失而追加第二个 transcript 区域；新增回归测试后 9 个测试套件、136 个测试全部通过。
- [x] 代码围栏边界补强：关闭围栏要求同字符、长度不少于开启围栏且其后仅允许空格/Tab，避免带语言名或正文的伪关闭行提前结束围栏而暴露块内 marker；新增敌对回归测试后 9 个测试套件、151 个测试全部通过。
- [x] v0.3 Phase A：新增 src/video2knowledge/types.ts、client.ts 与 tests/video2knowledge/client.test.ts，固定 loopback-only 客户端、四 endpoint 最小契约与错误模型；并完成安全返工（health 身份校验、transport 异常不回显原文、JSON 风格敏感字段脱敏、空白 transcript 拒绝）。10 个测试套件、228 个测试全部通过；lint、build、diff-check 和本阶段文件格式检查通过。
- [x] v0.3 Phase B1：新增 src/obsidian/video2knowledge-transport.ts 与 src/video2knowledge/transcription-runner.ts 及对应测试，固定 requestUrl 保留 status/text、编排器 health→start→轮询→transcript 流程与错误模型；12 个测试套件、267 个测试全部通过；lint、build、diff-check 和本阶段文件格式检查通过。
- [x] v0.3 Phase B2：新增命令 insert-youtube-transcript-local-asr（Insert YouTube transcript using local ASR）与四个设置项，桌面限制、URL 优先级、目标快照与并发保护、稳定错误映射与受控区域写入；13 个测试套件、306 个测试全部通过；lint、build、diff-check 和本阶段文件格式检查通过。
- [x] v0.3 真实后端联调：VideoToNo 1.4.2 health 身份校验通过；公开 YouTube 平台字幕路径完成 61 段转录，强制 `prefer_subtitles=false` 的 Whisper base 路径完成 4 段 faster-whisper 转录，两者均返回非空带时间戳 Markdown。
- [x] v0.4 Phase A：新增 `/api/summarize` 固定 DeepSeek 请求、`/api/download/{task_id}` Markdown 读取、SummaryRunner、显式摘要命令与独立 YSummary 受控区域；双区域交叉校验、目标快照、并发与错误脱敏均有回归测试。15 个测试套件、353 个测试全部通过；lint、build 与本阶段文件格式检查通过。
- [x] 隔离 Vault 注册与部署：备份 Obsidian Vault 注册表后只新增 `Video2Knowledge-Obsidian-E2E-20261019-001`，部署当前构建并通过 URI 打开 `Video E2E.md`；窗口标题、workspace 与插件清单均指向隔离 Vault，未读取或修改现有 Vault 内容。
- [x] DeepSeek 缺配置黑盒：`VideoToNo 1.4.2` 健康检查通过，安全存储为 DPAPI；脱敏接口报告 `api.deepseek.com` 没有已保存 Key。固定 detailed/note/reuse 请求在本地任务的“生成笔记”阶段稳定失败，未产生摘要，错误检查未发现 secret marker，未调用外部 DeepSeek。
- [x] Web Clipper 安装核验：Chrome Default Profile 安装官方扩展 ID `cnjifjpddelmedmihgijeibhnjfabmlf`，版本 1.7.1；浏览器安全策略禁止控制扩展页面，因此未执行模板导入或三类 URL 剪藏。
- [x] v0.5 Bilibili 调研：后端已覆盖 BV/av/b23.tv 识别、分 P 预览、AI 字幕、缺字幕逐 P ASR、统一时间轴合并和风控回退；插件首版不得接入 Bilibili Cookie，且多 P 必须显式选择。
- [x] v0.5 Bilibili 真实黑盒：公开视频 `BV1DKbxzjEz9` 在无 Cookie 下识别为单 P、61 秒；`/api/transcribe` 以 base CPU 完成，本地 ASR 返回非空带时间戳 Markdown，任务来源为 `bilibili_multi_page`。
- [x] v0.5 Phase A 离线实现：新增 `insert-video-transcript-local`，支持 YouTube 与公开 Bilibili URL/BV/av/b23.tv；客户端增加 `/api/bili-pages` 严格响应校验和可选 `bilibili_pages`，不发送 Cookie。单 P 自动选择，多 P 通过显式 Modal 选择，默认 previous_pages → URL `?p=N` → 空；沿用目标快照、请求 ID 和受控区域 fail closed。16 个测试套件、402 个测试通过。
- [x] v0.5 Phase B：保留现有 DeepSeek 摘要命令 ID，并扩展为支持公开 YouTube/Bilibili。Bilibili 复用 Phase A 分 P 预览、默认项和显式选择；单 P 自动选择，只向 `/api/summarize` 增加校验后的 `bilibili_pages`。预览/选择期间目标或正文变化会在摘要提交前停止；预览错误使用独立脱敏文案，不误报 DeepSeek 配置。全量 19 suites、444 tests、lint、build、本阶段 Prettier 与 `git diff --check` 通过。
- [x] v0.5 多 P 后端真实验收：公开视频 `BV1LpD3YsETa` 识别为 2 P；无 Cookie 显式只选 P2 后 base CPU 任务完成，返回 373 字符非空 Markdown 和 7 个时间戳，manifest 记录 `bili_selected_pages=[2]`、`bili_total_pages=2`。另一个 5 P 样本验证了 `previous_pages=[2,4]` 复用默认；其中无音轨或无可转写文字的分 P 明确失败，未被误报为成功。
- [x] 后端边界保护：先前发现的外部并发修改已由外部流程形成提交；2026-10-20 Phase A 实现前刷新为干净的 `main@8f1d9ab`。本项目未修改、格式化、暂存或提交后端文件。
- [x] v0.6 发布前审计：官方社区清单已存在上游 `ytranscript`，衍生项目不能沿用该 ID 独立发布；当前暂定名称含 `Obsidian`，不符合社区命名规则。README、manifest、package 与 package-lock 仍保留上游身份或版本，需在产品身份确定后统一迁移。Prompt 输入框的 JavaScript 内联样式已改为作用域 CSS。
- [x] v0.6 产品身份迁移：名称改为 `Video2Knowledge Companion`，ID/package 改为 `video2knowledge-companion`，版本统一为 `0.6.0`，作者使用可验证的本地 Git 署名 `Eternal-HAC`；`versions.json` 与上游发布历史分离，README 补充功能、数据流、网络、剪贴板、loopback 后端、DeepSeek 凭据和上游归属说明。
- [x] v0.6 身份迁移验证：元数据一致性检查、16 个 Jest 套件/402 个测试、lint 和 build 通过；隔离 Vault 已启用新 ID，发布三件套部署哈希一致。旧 `ytranscript` 测试目录保留但不再启用，未执行删除。
- [x] 创建公开仓库 `https://github.com/Eternal-HAC/video2knowledge-companion`；创建时保持空仓库，未自动生成 README、License 或 Git 历史。
- [x] 本地 Git 已配置 `origin` 指向项目仓库，分支从上游 `master` 迁移为本项目 `main`，提交邮箱使用 GitHub noreply；`upstream` 保持只读且 push URL 继续为 `DISABLED`。
- [x] v0.6 发布工程基线：秘密扫描未发现个人密钥、GitHub token、私钥或 AWS 凭据；生产依赖审计为 0 漏洞。Release workflow 不再自动改版本、提交或推送，改为人工触发并先执行完整验证。
- [x] v0.6 依赖审计：在现有版本范围内刷新 lockfile 并以 `npm ci` 验证；critical/high/low 已清零，运行时依赖 0 漏洞。剩余 20 个 moderate 均来自 Jest/ts-jest 开发覆盖率链，未采用会破坏当前测试栈的 `npm audit fix --force`。
- [x] v0.6 发布候选静态验收：构建包只含 `main.js`、`manifest.json`、`styles.css`，三个文件与仓库构建产物 SHA-256 一致；ZIP 内容无多余文件。
- [x] 首个本项目公开基线 `7263ec7` 已推送到 `origin/main`；GitHub CI run `39459466784` 的依赖安装、生产依赖审计、402 项测试、lint、格式、build 和发行校验全部通过。
- [x] GitHub secret scanning 当前为 0 告警；已启用仓库 vulnerability alerts，未启用自动安全修复或自动建 PR。
- [x] Dependabot 告警 #1 已复核：`sprintf-js@1.0.3` 仅由 Jest/ts-jest 开发覆盖率链间接引入，严重度为 moderate，GitHub 当前没有可用修复版本。告警保持开放，未降级测试栈、未关闭或误标告警；生产依赖审计仍为 0。
- [x] 文档证据提交 `b34de40` 的 GitHub CI run `39459806935` 已完成，402 项测试、lint、格式、build、生产依赖审计和发行校验全部通过。
- [x] v0.7 本地服务诊断：设置页增加 Test connection，复用 loopback health 客户端验证服务身份和版本；非法地址、不可达、HTTP 错误和协议不兼容只显示有限脱敏结果，不启动任务、不读取凭据。
- [x] v0.7 长任务交互：本地转录和 DeepSeek 摘要显示持久状态与合法百分比，并提供 Stop waiting；按钮只停止插件轮询，不发送后端取消，进度 UI 不显示 progress_message、step_name、task ID 或错误正文。
- [x] v0.7 同类产品调研与状态栏优化：核对 Media Extended、SpeechKit、LexVoice、YTExtract 和 Audio Timestamp Player 的当前仓库、许可、发布与交互做法；实现共享状态栏摘要，单任务显示有限进度，并发时显示任务数，关闭顺序不会误隐藏其他任务。
- [x] v0.7 兼容性与测试：进度 Notice 不依赖 Obsidian 1.8.7 才公开的 containerEl，保留 minAppVersion 0.15.0；新增插件生命周期、设置迁移/保存、连接按钮、真实 Notice DOM 重绘、进度、取消和状态栏并发测试。全量 19 suites、429 tests 通过，语句覆盖率 72.90%、行覆盖率 73.93%，plugin.ts 行覆盖率为 70.73%，local-task-progress.ts 行覆盖率为 100%。
- [x] v0.7 本地验证：lint、全仓库源码/测试格式检查、build、release metadata 校验、文档格式检查、git diff --check 和生产依赖审计全部通过；生产依赖 0 漏洞。
- [x] v0.7 安装文档：README 指向 Video2Knowledge-next v1.4.2-v2k.1 Windows 便携版，记录已验证兼容矩阵、端口变化、首次 Whisper 下载、停止等待语义和稳定故障排查。

## 待确认

### 2026-10-22 隔离 Vault 真实 UI 验收进展

- 当前 Windows Computer Use 已能定位并操作隔离 Vault 的 Obsidian 1.14.4 窗口；此前原生窗口不可用的阻塞已解除。本轮重新构建并部署 94.5kb 插件，未操作私人 Vault。
- 真实 YouTube 直连命令：六个插件命令正常注册，Frontmatter URL 正确预填，字幕写入成功，生成 13 个时间戳链接，前后正文 canary 与 source 保留。重复执行前后文件 SHA-256 一致：`094068C2BCF6387ABF6BEA66E3E873797B4A2A4D154E74B9676F5D9F82CABF40`。真实字幕产物另存保留。
- 真实插件界面 + 独立 loopback 模拟服务：连接成功提示、转录提交/轮询/写入、摘要独立区域写入、42% 进度 Notice 与状态栏、结束清理均实测通过；后端自由文本测试标记未显示。摘要请求确认 detailed/note/reuse 且 api_key 为空。
- Stop waiting 实测：停止轮询、不发送后端取消、不下载未完成摘要，提示后端可能继续；取消前后笔记 SHA-256 一致：`5AEA3E248EA0D0496CE82FE74C71F795DE508BB455A1B6EB17157856930D45E1`。
- 本轮后端仓库存在外部未提交源码改动，因此未启动或修改该后端；模拟服务已停止，隔离插件地址已恢复 `http://127.0.0.1:8000`。以上模拟路径不计入真实 ASR、Bilibili 或 DeepSeek 服务验收。
- 该日记录的真实后端、多 P、目标切换、歧义 marker、并发状态栏和插件重载缺口已在 2026-10-23 后续验收中关闭；Web Clipper 仍保留外部人工闸门。

### 2026-10-23 真实后端与隔离 Vault 验收补充

- 后端外部脏工作区在测试前后关键文件 SHA-256 保持一致，未检测到并发写入；只读定向回归 75 项通过，完整 pytest 为 796 passed、3 skipped，`git diff --check` 通过。本项目没有修改、格式化、暂存或提交后端源码。
- loopback 服务只监听 `127.0.0.1:8000`。真实 YouTube 平台字幕返回 61 段，强制 `prefer_subtitles=false` 的 base CPU ASR 返回 4 段；两条路径均生成非空带时间戳 Markdown。
- 真实 Bilibili 多 P：`BV1LpD3YsETa` 预览返回 2 P，隔离 Vault Modal 按 URL `?p=2` 只默认勾选 P2；提交后生成 7 行时间戳转录，保留 Frontmatter 与正文 canary。重复执行文件 SHA-256 保持 `225B792FF0A0388E3B578EAB31C2D88DED7033AD4C707B80DF9A09098FB7FBC1`。
- 旧 `Insert YouTube transcript using local ASR` 兼容命令通过真实后端复用 base CPU 产物，写入 4 行时间戳，保留 Frontmatter、正文 canary 和唯一一组 transcript marker。
- 请求中切换笔记显示固定停止提示，目标 A/B 当时哈希均保持原值；重复 transcript marker 的测试笔记保持原哈希 `EF714353CFF8C45C515E9C78FBFC31AE242A2916A44989798DF7EEBE02E9F337`，未覆盖任一区域。
- Obsidian `Ctrl+R` 重载后仍能唯一识别隔离 Vault，六个插件命令全部重新注册。真实任务 Notice 与状态栏显示固定 100% 收尾状态。
- 真实 DeepSeek：脱敏接口确认 DPAPI 安全存储、`api.deepseek.com`、`deepseek-flash` 与已保存 Key，不读取原文；真实连接测试成功，延迟 629 ms。隔离 Vault 仅提交一次 detailed/note/reuse 摘要任务并完成，生成 1105 字符的唯一 YSummary 区域，位于 Transcript 之后。
- 摘要写入后，移除新增 Summary 区域可逐字节重建提交前 SHA-256 `15A5B241BBD3CF08DA9A040F54B4DC73CBB91BBAF494F52EC26DB6F2C89893DB`，证明 Frontmatter、正文 canary 与完整 Transcript 未改变；笔记未发现 Key 形态文本。生成笔记页脚当前显示“deepseek · 未指定模型”，属于结果元数据显示缺口，不影响本次真实链路通过。只读定位确认后端先以空请求字段 `model` 构造 `LLMSummarizer`，构造器已解析为默认模型，但页脚仍使用原空字段；最小修复应改用 `summarizer.model` 并增加默认模型回归测试。目标 `backend/main.py` 与 `tests/test_api.py` 当前均有外部未提交改动，本项目未叠加写入。
- Bilibili Phase B 真实联合验收：隔离 Vault 使用 `BV1LpD3YsETa?p=2`，Modal 明确选择 P2 后仅提交任务 `3703e39a-386b-4d10-ab28-a191754ef9d8` 一次；任务完成且来源为 `bilibili_multi_page`，笔记新增唯一非空 YSummary。写入后 SHA-256 为 `AD7C29330A01C3031456156C2F11ADB12320AEB183D943D3F53BFA2AB39A3D28`；移除该 Summary 区域可重建提交前哈希 `6C6503925CDBCDBA9FEF70AEB0E6D27A4B2C190DDA178DD3B66F6FD20661C4A1`。
- 真实验收发现摘要流程复用的 Modal 按钮仍写成 `Transcribe selected parts`。现已让 Modal 接受调用方文案，摘要流程显示 `Summarize selected parts`；完整退出并重启隔离 Vault 后通过原生 UI 确认，随后点击 Cancel，没有创建第二个付费任务。
- v0.7 双任务状态栏原生 UI 验收：隔离 Vault 同一笔记通过 `127.0.0.1:18765` 独立模拟服务同时保持一条转录和一条摘要任务。状态栏显示 `Video2Knowledge: 2 local tasks running.`；停止转录本地等待后恢复为单条 `DeepSeek summary: processing (42%).`，再停止摘要后状态栏隐藏。模拟服务记录 1 次 `/api/transcribe`、1 次 `/api/summarize`、32/23 次各自轮询，取消/删除/停止路由为 0。
- 双任务停止前后测试笔记保持完整且未生成受控区域，最终 SHA-256 为 `5C673FB98A3B3BAFD7729D7654D8ADE3F78557D65B4610AC95AEE95703B32FC5`。模拟服务已停止，`8000` 与 `18765` 均无监听，隔离插件地址恢复为 `http://127.0.0.1:8000`。
- v0.3 无可转写文字原生 UI 重放：独立模拟任务在首次轮询返回 failed，并携带仅用于验证泄露防护的后端阶段、错误和敏感标记；Obsidian 只显示固定 `Local ASR transcription failed.`。没有请求 transcript 下载，测试笔记 SHA-256 前后均为 `C7D051E7E5CC8F8378331BA847BEB219420E5A305F91D7B19C8D21C0C5555806`。
- v0.5 Bilibili 风控失败原生 UI 重放：`/api/bili-pages` 返回带敏感模拟 detail 的 HTTP 412；Obsidian 只显示 `Local ASR service request failed (HTTP 412).`，没有提交 `/api/transcribe` 或打开分 P Modal。测试笔记 SHA-256 前后均为 `F6C99D32A0AA16183F9CE8AD4CCB607701820613E56B73D253D1A3EE64C53E68`。
- 两类失败场景合计只有 1 次 health、1 次 YouTube transcribe、1 次任务轮询和 1 次 Bilibili preview；没有 transcript/summary 下载。模拟服务已停止，端口恢复为无监听，隔离插件地址恢复 `http://127.0.0.1:8000`。该证据验证真实插件 UI 与失败不写入语义，不扩写为真实后端再次复现风控。
- 隔离 Vault 与验收笔记保留。Chrome Default Profile 确认安装 Web Clipper 1.7.1；扩展 manifest 确认入口为 `popup.html`，快捷键为 `Ctrl+Shift+O`。在新建 YouTube 测试标签页中，页面自动化无法触发该 Chrome 扩展命令；随后对确定的 `chrome-extension://cnjifjpddelmedmihgijeibhnjfabmlf/popup.html` 入口进行一次直接访问，浏览器安全策略明确拒绝并禁止使用其他自动化通道绕过。因此模板导入和三类 URL 剪藏仍是外部人工闸门。

- 真实浏览器中的 Web Clipper 模板导入和三类 YouTube URL 手工验收；扩展已安装，但当前自动化不能控制扩展页面。
- 真实 Obsidian 命令交互已覆盖真实字幕、真实 ASR、Bilibili 多 P、目标切换、歧义 marker、幂等更新、插件重载与模拟后端双任务并发状态栏。
- DeepSeek 重复执行的受控区域幂等性仍由自动化和模拟后端证明；本轮遵守“最多一次真实摘要”约束，没有为重复 UI 验收再次计费。
- Bilibili DeepSeek 摘要真实联合验收已通过；真实重复执行仍受“一次付费提交”边界限制，其幂等性继续由自动化和模拟后端证明。
- v0.5 Phase A 隔离 Vault 已通过多 P Modal、受控区域幂等写入、无可转写文字任务失败和风控预览失败的原生 UI 验收；后两项使用独立模拟服务验证插件行为，真实后端失败证据仍采用既有黑盒结果。
- `Video2Knowledge-next` 后续联调前仍需重新冻结 HEAD、状态和接口契约；插件侧不得覆盖外部后端工作。
- 当时待办的 GitHub 发布与社区目录收录进度见本文顶部。
