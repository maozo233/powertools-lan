# AGENTS.md — Agy Powertools LAN

## 1. 项目定位与技术栈
本项目（`powertools-lan`）是 **Agy Powertools** 的独立、轻量、严格只读的局域网实时看板与 Windows 原生桌面应用，支持桌面端、iPad（横/竖屏）与手机（竖屏）实时查看任务进度、额度与统计总览，并提供任务完成推送提醒。

- **后端与局域网服务**：Node.js（`>= 20`，ESM，**零第三方 npm 依赖**），使用内置 `node:http`、`node:fs`、`node:sqlite`（`DatabaseSync` 只读模式）、SSE 增量推送。
- **前端界面**：原生 HTML / CSS / ESM JS（`public/`），1:1 移植 Powertools 128 粒子 3D 状态球（`public/orb.js`），零前端构建步骤。
- **桌面端宿主**：`.NET 10 + Microsoft.Web.WebView2` 单文件 WinForms 原生宿主（`desktop/WebViewHost/` → `Powertools-LAN.exe`），复用 Windows 10/11 系统自带 WebView2 Runtime，不依赖 Edge `--app` 浏览器窗口进程。
- **设计基准**：Figma `peipei projects` → `experimental` 文件夹内原生 App 设计稿（`IeAUfHMcb2PiULHG2r2qor`）。

## 2. 目录结构
- `bin/powertools-lan.mjs`：CLI 启动入口（支持 `--port`、`--host`、`--no-auth`、`--setup` 等）。
- `src/config.mjs`：跨平台 Powertools 路径自动探测、局域网真实网卡优先级排序、本地配置读写（仅写本项目 `powertools-lan.config.json`）。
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
  - 前端必须通过 SSE `settings` / `pt-live-css` 实时响应 Powertools 的配置变更（光环开关/样式/色板/速度/隐藏绿点/运行分组、`progressOrb`、`overviewQuota`、`toolDetails`、`timing`、`compact`、`customFont`、`customFontWeight`、`customCssEnabled` + `custom.css`、`language`、`currency`、`tokenUnit`）。
- **UI 与窗口框架规范**：
  - 桌面端采用**无边框逐像素透明悬浮卡片形态**（`DwmExtendFrameIntoClientArea(-1)` + WebView2 `DefaultBackgroundColor = Transparent`，最大逻辑高度上限 `720px`）：卡片外围与间距全透明，按住任意非交互区域可拖动，缩放热区对齐可见卡片真实四边（`+7px / -5px`），窗口缩小时裁切边缘采用 Alpha `mask-image` 动态渐变淡出；**禁用默认右键菜单与非输入区文本拖拽高亮选择**；顶栏精简为 `Progress` / `Overview`，左侧 `☰` 展开项目列表（底部粘性 `Live · Read-Only`，右侧通高贴边 `4px` 细滚动条），右侧依次为 **窗口置顶（Pin）按钮**（与托盘双向同步）、**小窗模式（Mini Mode）切换按钮**与 `×` 隐藏至托盘；深浅色模式取消手动切换，自动只读跟随 Antigravity `app_storage.json`（`hubSurfaceBackgroundColor` 亮度判定）实时同步。
  - **小窗模式（Mini Mode）**：进入时自动开启置顶、隐藏顶栏、全部折叠区默认收起至最小态（仅在用户手动点击时展开，鼠标离开窗口或失焦 `2s` 后自动缩回小窗）；宿主自动做坐标与宽度补偿使卡片屏幕位置不变，并实时上报卡片四边距屏幕工作区的可用余量，鼠标在窗口内时按 **`上方 → 右侧 → 下方 → 左侧`** 优先级避让屏幕边缘弹出「退出小窗」悬浮钮。
  - **统一动效与窗口平滑高度过渡**：`styles.css` 统一使用 `--ease-out-expo` / `--ease-out-quart` / `--ease-vanish` 与三档时长（`180ms / 300ms / 380ms`）；定义统一 **Tab 面板消失动画**（淡出 + `blur(8px)` + `scale(1.035)`），应用于打开 Project 面板时隐藏底层 Tab、收起 Project 面板、`Progress` ↔ `Overview` 页签切换以及点击 `×` 隐藏 App；Project 面板从顶部向下卷帘展开；展开折叠区时通过预计算目标高度零延迟预扩透明画布、收起后待动画播完再回缩，避免扩窗掉帧。
  - `Progress` 视图顶部为可折叠 `Active Tasks` 卡片（标题字号与样式与 `Task progress`、`额度/Quota` 在中英文下保持一致，运行中点击切换、结束秒级隐藏、新任务自动切换），下方为 `Task progress` + `Quota` 卡片（统一 `16px 18px` 对称内边距，收起态显示状态胶囊 + 耗时与周额度百分比 + 右侧重置倒计时，支持 Error / Warning 状态着色与内联告警条、失败工具节点标红；展开态 `5h` / `7d` 垂直排列 + 右侧倒计时）；详细 Weekly / 5h 额度大卡及本机 LAN 居中扫码配对卡片放在 `Overview` 页签（顶部时间胶囊栏支持鼠标滚轮左右滑，不含 Heatmap）。
  - 项目名与置顶会话严格只读同步 `~/.gemini/config/projects/*.json` 与 `%APPDATA%\Antigravity\app_storage.json`，已置顶会话从下方项目组去重移除并隐藏空项目组，与 Antigravity 侧栏 100% 一致。
  - Toast 分为两类：**仅任务完成/出错提示**采用顶栏与卡片之间的等宽流式推挤 Toast（平滑下推下方卡片）；置顶/保存等**操作类轻提示**采用按触发按钮锚点定位的单条替换式浮层 Pill（不挤占 Tab）。音效方面仅保留独立的按钮轻脆「咔嗒」音（增益 `0.22`），已移除任务提示音，Windows 托盘气泡与浏览器系统通知保持静音（手机端保留震动）。
  - 关闭桌面窗口默认仅隐藏至系统托盘（保留 WebView2 与 Node 服务端及完成通知），仅右键托盘“退出”才终止服务进程。

## 4. 硬性禁令（Negative Constraints）
- **严格只读红线**：严禁修改 `agy-powertools` 插件目录下的任何文件；严禁向 `plugin_data/agy-powertools` 写入任何缓存或配置文件（不可调用会写盘的 `usageDashboard`、`createQuotaTracker` 或 `.refresh()`）；所有本地配置仅允许写入本项目目录 `powertools-lan.config.json`。
- **HTTP 只读约束**：HTTP 服务仅允许 `GET` / `HEAD` 请求，其他方法一律返回 `405`。
- **零第三方 npm 依赖**：`package.json` 不引入任何第三方 npm 包，保持解压即用、轻量分发。
- **不包裹浏览器外壳**：桌面端及设计稿均采用原生 App 窗口，严禁退回浏览器地址栏外壳或依赖外部 Edge `--app` 窗口进程。

## 5. 常用构建与验证命令
- **JS/ESM 语法校验**：
  `node --check src/powertools-bridge.mjs && node --check src/watcher.mjs && node --check src/server.mjs && node --check public/app.js`
- **重新编译原生 WebView2 桌面端**：
  `powershell -ExecutionPolicy Bypass -File desktop/build-exe.ps1`（编译前需先退出正在运行的 `Powertools-LAN.exe` 避免文件占用）。
