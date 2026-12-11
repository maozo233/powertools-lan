# AGENTS.md — Agy Pulse (powertools-lan)

## 1. 项目定位与技术栈
本项目产品名为 **Agy Pulse**（GitHub 仓库路径保持 `maozo233/powertools-lan` 不变，可执行文件为 `Agy-Pulse.exe`，发布包为 `Agy-Pulse-win-x64.zip`），是 **Agy Powertools** 的独立、轻量、严格只读的桌面悬浮伴侣与局域网实时看板，支持 Windows 桌面端、iPad（横/竖屏）与手机（竖屏）实时查看任务进度、额度与统计总览，并提供任务完成推送提醒。

- **后端与局域网服务**：Node.js（`>= 20`，ESM，**零第三方 npm 依赖**），使用内置 `node:http`、`node:fs`、`node:sqlite`（`DatabaseSync` 只读模式）、SSE 增量推送。
- **前端界面**：原生 HTML / CSS / ESM JS（`public/`），1:1 移植 Powertools 128 粒子 3D 状态球（`public/orb.js`），零前端构建步骤。
- **桌面端宿主**：`.NET 10 + Microsoft.Web.WebView2` 单文件 WinForms 原生宿主（`desktop/WebViewHost/` → `Agy-Pulse.exe`），复用 Windows 10/11 系统自带 WebView2 Runtime，不依赖 Edge `--app` 浏览器窗口进程。
- **设计基准**：Figma `peipei projects` → `experimental` 文件夹内设计稿（`IeAUfHMcb2PiULHG2r2qor`，含 `Components — All Tabs & States` 三级复用组件库）。

## 2. 目录结构
- `bin/powertools-lan.mjs`：CLI 启动入口（支持 `--port`、`--host`、`--no-auth`、`--setup` 等）。
- `src/config.mjs`：跨平台 Powertools 路径自动探测、局域网真实网卡优先级排序、本地配置读写（仅写本项目 `agy-pulse.config.json`，兼容自动迁移旧 `powertools-lan.config.json`）。
- `src/powertools-bridge.mjs`：严格只读桥接层，复用 `agy-powertools/lib/*`、读取 `conversation_summaries.db`、`quota-samples.json`，并实时提取 `native-sidebar-monitor.js` 样式表（`getPowertoolsLiveCss()`）。
- `src/watcher.mjs`：监听 `plugin_data/agy-powertools`（`settings.json`、`custom.css`、`quota-samples.json`）、`agy-powertools/lib/` 与 `public/*.css`，通过 SSE 推送 `sessions`、`session`、`quota`、`settings`、`overview`、`pt-live-css`、`css-reload`。
- `src/server.mjs`：HTTP + SSE 服务、`/api/powertools-live.css`、6 位配对码 / `?token=` Cookie 鉴权、本机独占 `/api/local/*` 接口。
- `src/qr.mjs`：零依赖 ISO/IEC 18004 标准 QR 码生成器。
- `src/notify.mjs`：服务端任务完成推送（Bark / ntfy / 飞书 / 钉钉 / 企业微信 / 通用 Webhook）。
- `public/`：前端静态资源（`index.html`、`styles.css`、`app.js`、`orb.js`、`i18n.js`、`favicon.svg`）。
- `desktop/WebViewHost/`：原生嵌入 WebView2 桌面宿主源码（`PowertoolsLan.csproj`、`Program.cs`）与构建脚本 `desktop/build-exe.ps1`。

## 3. 核心规范与实时同步约定
- **Powertools 样式与配置 1:1 实时同步**：
  - 侧栏运行光环样式严禁手写近似 CSS 替代，必须直接通过 `/api/powertools-live.css` 加载自 `agy-powertools/lib/native-sidebar-monitor.js` 提取的原生样式，并保持原生 `.agy-sb-beam-layer` 3 光斑双层 DOM 与 `html[data-agy-sb-palette|style|quota-tone|hide-spinner]`、`--agy-sb-beam-speed`、`html.dark` 属性完全一致。
  - 前端必须通过 SSE `settings` / `pt-live-css` 实时响应 Powertools（已对齐 `v2.20.1` + Antigravity `2.39.0`）的配置变更（光环开关/样式/色板/速度/隐藏绿点/运行分组、`progressOrb`、`overviewQuota`、`hideClaudeQuota`、`overviewRange`、`toolDetails`、`timing`、`compact`、`customFont`、`customFontWeight`、`customCssEnabled` + `customCssTheme` 多主题、`language`、`currency`、`tokenUnit`），桥接层同步使用 `walFileStamp` 校验 SQLite WAL 缓存并优先对齐 `phaseStartedAtMs` 阶段起始时间锚点。
  - **Powertools `v2.20.1` + Antigravity `2.39.0` 同步约定**：
    - Bridge & watcher support `customCssTheme` multi-theme read-only loading via `custom-css-themes.mjs` (`loadThemeCss(..., { materialize: false })`) and watch `plugin_data/agy-powertools/themes/` for live CSS updates.
    - Overview usage aggregation forwards multi-source settings (`includeCliUsage`, `includeSafetyMonitor`, `includeT3Acp`, `includeOrcaAcp`, `includeExternalAcp`, `extraAcpDirs`, `disabledAcpSourceIds`) into `analytics.mjs`.
    - Active child subagent rows are queried read-only from `conversation_summaries.db` with `raw_summary` protobuf role decoding (`field 17 -> 8 -> 2`, root `17 -> 6`) and injected into `execution.activeSubagents` so `Subagent running: <role>` matches Powertools 1:1.
    - `Task progress` card matches Powertools `v2.20.1` 1:1: `Tool calls N >` defaults to collapsed and toggles on click with or without checklist tasks; header count badge is hidden when expanded without tasks; supports `progress.focus`, `retrySummary`, 90s stall warning subtitles, and `paused`/`failed`/`skipped` task step states.
  - **Antigravity 主题与 `custom.css` 零冲突层级**：明暗模式与主题配色种子只读跟随 `~/.gemini/config/config.json`（`userSettings.themeMode` 与 `customThemeSeedsLight`/`customThemeSeedsDark`，兜底 `app_storage.json`），实时监听 `config.json` 变更；默认主题与 Antigravity 种子样式统一采用零权重 `:where()` 并桥接 `--font-sans`/`--sidebar`/`--radius`/`--success`/`--warning`/`--error`/`--destructive` 等原生变量，确保 Powertools `custom.css`（含符号链接）在明暗模式下无需 `!important` 即可优先覆写。
- **UI 与窗口框架规范**：
  - 桌面端采用**无边框逐像素透明悬浮卡片形态**（`DwmExtendFrameIntoClientArea(-1)` + WebView2 `DefaultBackgroundColor = Transparent`，正常模式 `ZoomFactor = 0.95`、四周统一 `48px` 透明边距、默认逻辑尺寸 `496×611`、默认自适应高度上限 `636px`、手动拉伸上限 `776px`，小窗模式 `ZoomFactor = 1.0`、上下 `48px` / 左右 `92px` 透明边距）：卡片外围与间距全透明，**启用透明区域精准点击穿透**（前端 `collectInteractiveHitRects` 按可见卡片/顶栏/Toast/展开侧栏与悬停可见的悬浮钮及窄过渡桥上报 CSS 热区，小窗上下外扩 `0px`，宿主以 `16ms` 60Hz 按 DPI/缩放/贴底偏移比对光标坐标动态切换 `WS_EX_LAYERED | WS_EX_TRANSPARENT`，移出时派发 `pointerOutside` 同步悬停退出，拖动与缩放期自动锁定且不裁切 DWM 阴影）；拖动采用宿主 120Hz `SetBounds` 自定义位移（全域 `5px` 拖动阈值防误触，替代系统 `WM_NCLBUTTONDOWN(HTCAPTION)`），允许透明上边距越过 `WorkingArea.Top` 最多 `48px` 使可见卡片稳贴状态栏下缘；缩放热区对齐可见卡片真实四边（`+7px / -5px`），并在 `WM_SIZING` 拖拽期按真实内容高度封顶杜绝隐形空白窗；窗口缩小时裁切边缘采用 Alpha `mask-image` 动态渐变淡出（未滚动时不加顶部遮罩）；垂直滚轮采用浮点累积半距离缓动（`0.5x` + `rAF 0.16`）；`html/body` 锁定 `overflow: hidden` 防退场缩放闪出滚动条；**禁用默认右键菜单与非输入区文本拖拽高亮选择**。
  - **全模式可见内容自适应、四边磁吸与贴底零闪动**：正常窗口与小窗统一与工作区四边（含顶部状态栏与底部任务栏）保留 `10px` 逻辑呼吸间距；`Projects`、`Progress`、`Overview` 及折叠卡片均紧贴真实可见内容高度；拖动松手距任意边 `28px` 内以 `190ms` 三次缓出自动磁吸（支持单边与四角）。可折叠标题与按钮采用 `9px` 拖动阈值（空白卡片区 `5px`），且 `fitHeight` 调整前避让 `_isDragging` 并停止 `_bounceTimer`，防止贴左上角展开 Tab 时从顶部吸附位置弹下。吸附底边（`pt-snap-bottom`）时，内部 WebView2 保持固定舞台高度（`776px` / 小窗 `440px`）并随外层窗口高度反向同步 `Top = ClientSize.Height - stageH`，彻底消除裁剪顶部透明画布时的 1 帧闪动；切 Tab 与开关 `Projects` 时顶栏通过 `420ms` FLIP 缓动平滑升降。
  - **顶栏、状态持久化与单实例唤醒**：顶栏精简为 `Progress` / `Overview`，左侧 `☰` 展开项目列表（点击 `Progress`/`Overview` 自动收起），右侧依次为 **`铃铛（任务提示音开关） | 极简小窗（对向内收双箭头） | 置顶（Pin） | ×（隐藏至托盘）`**，完整模式下悬停在顶栏外侧同步跟随弹出 `34×34` 官方 Antigravity 激活钮（挂载于 `.topbar` 内 1:1 随顶栏移动，hover 时图标本体呈现 Powertools `Gemini` 6 色流光渐变动画）；完整窗口最小宽度按顶栏实际内容宽度动态计算上报宿主锁定（保底 `472px` CSS 宽，随 DPI/缩放/语言/字体适配）；深浅色与主题色板自动只读跟随 Antigravity 实时同步。窗口位置、宽度、吸附边、置顶状态、声音开关、`Projects`/`Progress` 各面板展开状态及 `"DevTools": false`（构建版默认关闭 `F12` 及全部 WebView2 浏览器快捷键/右键/缩放/手势，仅本地开发可手动改 `true`）统一持久化暴露于项目根目录 `agy-pulse.config.json`（多屏自动防越界、小窗临时状态不覆盖普通模式偏好、自更新时明确保留并自动迁移旧 `powertools-lan.config.json`）。单实例重复启动 `.exe` 时通过 `AllowSetForegroundWindow` + `ForceForeground()` 强制拉至前台并恢复 WebView2 键盘焦点；首次启动亦强制前台并内置 WebView2 初始化/导航 3 次自动重试与渲染崩溃自动重载。
  - **小窗模式（Mini Mode）**：进入/退出小窗采用两段式模糊缩放过渡（`165ms` 淡出 → 透明帧切换几何 → `320ms` 聚焦淡入，未拖动小窗时退出 100% 精确还原进入前原位零漂移）；进入时快照完整窗口宽高与展开态、自动开启置顶、隐藏顶栏、通过 Win32 `ShowWindow + WS_EX_TOOLWINDOW` 排除出任务栏与 `Alt+Tab`（严禁切换 WinForms `ShowInTaskbar` 重建 HWND 导致白边）、缩至 `264px` 卡片宽（含左右 `92px` 透明画布共 `448px` 逻辑宽，最小 `428px`）；小窗卡片与按钮统一 `10px` 圆角、`6px` 间距、单行 `Active Tasks`/`Toast` 均为 `34px` 高；手动点击可展开任意卡片（最大逻辑高度 `440px`），鼠标离开或失焦 **2 秒** 原位切换类名平滑播放 `380ms` 收起动画（带 `holdShrinkUntil` 防 `ResizeObserver` 打断，未拖动时回归展开前原位，拖动后按就近屏边收起），**5 秒** 后保持文字 `100%` 不透明、仅卡片背景与内部填充色平滑过渡至 **`90%` 不透明**并柔和降饱和（Toast 永不置灰且严格对齐小窗宽度）；鼠标在窗口内时按 **`右侧 → 左侧 → 上方 → 下方`** 优先级避让屏幕边缘、以两段式横向级联动画弹出 **`34×34` 横排双悬浮钮组 `#mini-float-actions`**（右侧 `[退出小窗][Antigravity]`、左侧/上/下 `[Antigravity][退出小窗]`，对齐最顶部可见卡片；未找到 `Antigravity` 进程时弹出独立无边框圆角浅/深色自适应提示窗 `FloatingNoticeForm`）。
  - **GitHub 上游检测更新与一键原地自更新**：启动后由 `.NET HttpClient`（原生走 Windows 系统代理）静默检测 `maozo233/powertools-lan` 最新 Release；发现新版时以流式推挤 Toast 弹在 `#toast-stack` 顶部（无独立遮罩窗、无右上角 `×`、正文内嵌可点击 `GitHub ↗` 查看 Release Notes、左下角下划线 `Skip / 跳过此版本`），点击「立即更新」走白名单地址流式下载 → `SHA256SUMS.txt` 校验 → 静默替换本地文件（明确保留 `agy-pulse.config.json` 与旧 `powertools-lan.config.json`，超时强杀旧进程与 Node，脱离父进程并优先通过 `explorer.exe` 拉起新实例）→ 自动重启。
  - **统一动效与视觉扫过过渡**：`styles.css` 统一使用 `--ease-out-expo` / `--ease-out-quart` / `--ease-vanish` 与三档时长（`180ms / 300ms / 380ms`）及全局 `260ms` 交互悬停/按压缓动；明暗模式、主题色板、自定义 CSS、语言、字体、紧凑模式与光环色板等视觉切换统一采用 **View Transitions 从窗口左上角向右下角 `520ms` 圆形扫过缓动**；定义统一 **Tab 面板消失动画**（纯原地淡出 + `blur(8px)` + `scale(1.035)`，无上下位移），应用于打开/收起 Project 面板、`Progress` ↔ `Overview` 页签切换以及点击 `×` 隐藏 App；所有推挤 Toast 统一左对齐，入场与退场动画与折叠卡片统一（`380ms` `var(--ease-out-expo)` + `300ms` `opacity`，入场前强制提交首帧布局防跳帧）；展开折叠区时预计算目标高度单次预扩透明画布、收起待动画播完再单次裁剪。
  - `Progress` 视图顶部为可折叠 `Active Tasks` 卡片（Normal 展开/收起统一 `16px 18px` 零位移，中英文标题字号字重统一，运行中点击切换、1 秒读秒、结束秒级隐藏、新任务自动切换），下方为 `Task progress` + `Quota`（中文 `额度`）卡片（3D 状态球 1:1 对齐 Powertools `native-panels.js` 全状态，统一 `16px 18px` 对称内边距与 `12px / 12px` 分隔线对称间距、Mini 为 `8px 12px` 与 `6px / 6px`；`Quota` 1:1 对齐 Powertools 原生布局：展示全部模型组含满额核心组补齐、标题带组数徽章、右侧横排带 `1px` 细边框的 `5h`/`7d` 胶囊（Normal `72px` / Mini `64px`）且底部带剩余额度进度蓝/金/红条）；详细 Weekly / 5h 额度大卡及本机 LAN 居中扫码/推送卡片放在 `Overview` 页签（顶部时间胶囊栏支持拖拽与滚轮左右滑，不含 Heatmap；LAN 页面、配对弹窗与 `/console` 严格随 Powertools `settings.language` 切换中英文，仅 `zh*` 显示中文）。
  - 项目名与置顶会话严格只读同步 `~/.gemini/config/projects/*.json` 与 `%APPDATA%\Antigravity\app_storage.json`，已置顶会话从下方项目组去重移除并隐藏空项目组，与 Antigravity 侧栏 100% 一致。
  - **Toast 与音效规范**：任务完成/出错提示及 **等待确认/提问（`waiting`）常驻置顶金色提示**（只读探测 `transcript.jsonl` 末尾 `ask_question` / `WAITING`，对齐 Powertools 金色 `--warn`，展开态放开 `overflow: visible` 防阴影裁切，回答后自动平滑消失）采用顶栏与卡片之间的等宽流式推挤 Toast；置顶/保存/提示音切换等操作类轻提示采用按触发按钮锚点定位的单条替换式浮层 Pill。音效分三路独立控制：打开/展开/启用为轻脆「咔嗒」音（增益 `0.22`），所有关闭/收起/取消/退出为轻柔带气声的低沉「咚/tong」闷音，任务开始/完成/出错/等待确认（`D5 → A5` 上扬双音）提示音由顶栏铃铛独立开关控制（不影响按键音）；Windows 托盘气泡与浏览器系统通知保持静音（手机端保留震动）。
  - **主图标、托盘、任务栏图标与隐藏**：主图标采用浅灰白底圆角（`#F5F6FA` + `#E4E7EE` 细边框）与三阶几何配色路径（`#C5CEFA` / `#3B49F6` / `#FF664B`，用于 `favicon.svg`、`app.ico`、`Agy-Pulse.exe`、`docs/assets/icon.png` 及 LAN 侧栏品牌头）；关闭桌面窗口默认仅隐藏至系统托盘（保留 WebView2 与 Node 服务端）；系统托盘（32px）与底部任务栏窗口 Tab（64px）统一采用 1:1 复刻主 Logo 几何的圆角深底白线 / 浅灰底黑线单色图标，并随 Windows 任务栏明暗（`SystemUsesLightTheme` + `UserPreferenceChanged`）实时自适应切换；托盘右键采用与 App 风格一致的浅/深色居中圆角单条目「退出」弹窗（自动对齐顶部状态栏下缘或底部任务栏上缘图标正中）。

## 4. 硬性禁令（Negative Constraints）
- **严格只读红线**：严禁修改 `agy-powertools` 插件目录下的任何文件；严禁向 `plugin_data/agy-powertools` 写入任何缓存或配置文件（不可调用会写盘的 `usageDashboard`、`createQuotaTracker` 或 `.refresh()`）；所有本地配置仅允许写入本项目目录 `agy-pulse.config.json`。
- **HTTP 只读约束**：HTTP 服务仅允许 `GET` / `HEAD` 请求，其他方法一律返回 `405`。
- **零第三方 npm 依赖**：`package.json` 不引入任何第三方 npm 包，保持解压即用、轻量分发。
- **不包裹浏览器外壳**：桌面端及设计稿均采用原生 App 窗口，严禁退回浏览器地址栏外壳或依赖外部 Edge `--app` 窗口进程。

## 5. 常用构建与验证命令
- **JS/ESM 语法校验**：
  `node --check src/powertools-bridge.mjs && node --check src/watcher.mjs && node --check src/server.mjs && node --check public/app.js`
- **重新编译原生 WebView2 桌面端**：
  `powershell -ExecutionPolicy Bypass -File desktop/build-exe.ps1 -Sign`（编译前需先退出正在运行的 `Agy-Pulse.exe` 避免文件占用；附加 `-Package` 可同步生成 `dist/Agy-Pulse-win-x64.zip`、`dist/Agy-Pulse-CodeSigning.cer` 与 `dist/SHA256SUMS.txt`）。
