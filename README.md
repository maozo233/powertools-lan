<div align="center">
  <img src="docs/assets/icon.png" alt="Agy Powertools LAN Icon" width="132" height="132" />
  <h1>Agy Powertools LAN</h1>
  <p>
    为 <strong>Agy Powertools</strong> 打造的独立、严格只读桌面悬浮看板与局域网实时监控工具<br/>
    Windows 10/11 原生透明 WebView2 悬浮窗 · 支持手机 / iPad 扫码直连与任务完成推送
  </p>
  <p>
    <strong>中文</strong> · <a href="README.en.md">English</a><br/>
    <a href="#产品动机与状态">产品动机</a> ·
    <a href="#个人职责">个人职责</a> ·
    <a href="#核心功能与交互">核心功能</a> ·
    <a href="#设计取舍">设计取舍</a> ·
    <a href="#技术实现与运行方式">技术实现</a> ·
    <a href="#当前状态与后续计划">当前状态</a> ·
    <a href="#许可与授权边界">许可边界</a>
  </p>
</div>

---

## 产品动机与状态

在使用 Antigravity 与 Agy Powertools 并行推进多个长任务时，经常需要切换窗口或离开电脑，却缺少一个轻巧常驻、不遮挡工作区、又能同步在手机或 iPad 上查看实时进度与额度的界面。

**Agy Powertools LAN** 以**严格只读、零侵入**为前提，直接依附并复用本机已安装的 [**Agy Powertools**](https://github.com/WhiteBr1ck/agy-powertools) 解析能力、配置样式与 Antigravity 本地状态，提供两套无缝协同的形态：

> [!IMPORTANT]
> **前置必装依赖**：本项目**严格依附于 [Agy Powertools](https://github.com/WhiteBr1ck/agy-powertools) 实现**，本身不包含独立的数据采集或插件注入逻辑。运行前**必须先在本机安装并启用 [Agy Powertools](https://github.com/WhiteBr1ck/agy-powertools)**（以及 Antigravity 客户端与 Node.js `>= 20`），否则无法读取任务进度、额度与流光配置。

- **Windows 桌面悬浮小窗**：无边框逐像素透明卡片，支持四边/四角自然磁吸吸附与锁边展开、左上至右下平滑切色/切语言缓动，并可一键收起为带 5 秒磨砂玻璃置灰的极简置顶小窗（Mini Mode）；
- **局域网多端看板**：手机与 iPad 扫描二维码即可免密接入，中英文界面随 Powertools 语言自动切换，实时查看任务进度、剩余额度与统计总览，并支持锁屏静音推送。

**项目状态：** `Released (v1.0.1)` · 已在 Windows 11 桌面端及局域网移动端实机验证。

## 个人职责

本项目由个人主导设计与产品迭代，并通过 **AI-assisted implementation（Vibe Coding）** 协作完成代码实现：

- **产品定义与交互设计**：确定严格只读边界、双页签信息架构（`Progress` / `Overview`）、小窗模式交互规则、Toast 分流策略与统一动效规范；
- **视觉系统与图标设计**：在 Figma 建立可编辑原生桌面端设计稿，1:1 对齐 Powertools 视觉语言与 Antigravity 深浅色主题，独立设计无描边融合应用图标；
- **AI 辅助实现与实机验收**：在 AI 协助下完成零第三方依赖 Node.js ESM 后端、原生前端界面及 `.NET 10 + WebView2` 桌面宿主开发，并在 Windows 实机环境中逐项验证窗口透明度、边缘缩放、DPI 适配、主题跟随与实时同步。

## 核心功能与交互

### 1. 无边框透明悬浮窗、磁吸吸附与统一动效
- 采用 `DwmExtendFrameIntoClientArea` + WebView2 透明合成与宿主 120Hz `SetBounds` 自定义拖动（`5px` 防误触阈值），卡片外围全透明，允许透明上边距贴紧状态栏下缘且不被弹下；
- **四边 / 四角自然磁吸与锁边对齐**：窗口靠近工作区四边（含顶部状态栏与底部 Start Menu/任务栏，`10px` 呼吸间距）自动 `190ms` 平滑吸附；吸附后展开/收起内容严格锁定吸附边（如吸附底边时向上推挤内容，收起落回原位）；
- 完整窗口最小宽度按顶部栏实际按钮与页签内容动态锁定，绝不切割右侧四键（`提示音 | 极简小窗 | 置顶 | ×`）；
- 统一三档缓动时长（`180ms / 300ms / 380ms`）、**Tab 面板消失动画**（淡出 + `blur(8px)` + `scale(1.035)`）及 **View Transitions 左上至右下圆形扫过过渡**（覆盖深浅色、自定义 CSS、语言、字体等视觉切换），并配有独立的开/关双音效与提示音开关。

### 2. 极简小窗模式（Mini Mode）
- 顶栏一键切换小窗：快照记录完整窗口宽高与展开态后，自动置顶、隐藏顶栏、通过 `WS_EX_TOOLWINDOW` 排除出任务栏与 `Alt+Tab`（不重建句柄，彻底杜绝退出白边），横纵向缩至极简紧凑态；
- 手动点击可展开任意卡片（最大逻辑高度 `440px`），鼠标离开或失焦 **2 秒** 后播放完整折叠动画收起至原位，**5 秒** 后以 `380ms` 平滑过渡至约 `74%` 不透明度的**磨砂玻璃置灰态**（低对比低饱和，柔和遮挡底层文字）；
- 宿主实时上报四边屏幕余量，悬停时按 **`上方 → 右侧 → 下方 → 左侧`** 优先级避让屏幕边缘弹出「退出小窗」悬浮钮。

### 3. 1:1 实时同步 Powertools 与 Antigravity
- **3D 粒子状态球与原生状态文案**：1:1 移植 128 粒子 3D 状态球，完整同步 `Waiting for approval`、`Retrying`、`Possible stream stall`、`Error`、`Stopped`、`Completed` 等全部状态；
- **原生侧栏流光与项目树**：通过 `/api/powertools-live.css` 直接只读提取 Powertools 原生流光样式与色板/速度/样式配置；同步 Antigravity 自定义项目名、置顶会话（并自动从下方项目组去重隐藏空组）与深浅色主题；
- **Active Tasks 实时卡片**：多任务并行时自动置顶显示、1 秒平滑读秒、点击切换进度详情，任务结束秒级隐藏。

### 4. 局域网扫码配对与锁屏推送
- `Overview` 页签底部内嵌本机独占的局域网扫码配对卡片（纯零依赖 ISO/IEC 18004 QR 生成器 + 6 位配对码 / Token 自动签发 Cookie）；
- 支持 Bark / ntfy / 飞书 / 钉钉 / 企业微信 / 通用 Webhook 任务完成推送，桌面关闭窗口默认隐藏至系统托盘保活服务。

## 设计取舍

1. **透明画布预扩替代逐帧 Resize**：WinForms/WebView2 在动画期间每帧调整窗口尺寸会导致重排掉帧。利用窗口外围逐像素透明的特性，展开前一次性扩大透明画布、收起后等 CSS 动画结束再回缩，保证 60fps 丝滑展开与无裁切阴影。
2. **小窗 48px 透明舞台与四向智能避让**：为了让「退出小窗」悬浮钮能在卡片外侧自然弹出且不被窗口边界截断，小窗模式四周保留 48px 全透明绘制区，并由宿主同步做坐标补偿，使卡片贴靠屏幕任意边角时都能自动避让屏幕边缘弹出。
3. **Toast 严格分流**：仅将「任务完成 / 出错」作为顶栏与主卡片之间的等宽推挤式 Toast（自然下推下方卡片）；置顶、保存推送等高频操作反馈则改用按触发按钮锚点定位的单条替换式浮层，不打断阅读、不堆叠挤占空间。

## 技术实现与运行方式

### 技术栈
- **后端服务**：Node.js（`>= 20`，ESM，**零第三方 npm 依赖**），基于 `node:http`、`node:fs`、`node:sqlite`（只读模式）与 SSE 增量推送；
- **前端界面**：原生 HTML / CSS / ESM JS（无构建步骤），自研零依赖 QR 生成器与 Canvas 3D 粒子球；
- **桌面宿主**：`.NET 10 + Microsoft.Web.WebView2` 单文件 WinForms 原生应用（复用 Windows 10/11 自带 WebView2 Runtime）。

### 快速启动

**方式一：下载 Release 便携包（推荐，Windows 10/11）**
1. **前置必须安装**：先在本机安装并启用 [**Agy Powertools**](https://github.com/WhiteBr1ck/agy-powertools) 与 Node.js（`>= 20`）；
2. 前往本仓库 **Releases** 下载 `Powertools-LAN-win-x64.zip` 并解压；
3. 双击 `Powertools-LAN.exe` 即可启动悬浮看板（关闭窗口隐藏至系统托盘，右键托盘图标显示与 App 风格一致的居中圆角「退出」菜单）。

**方式二：命令行启动（跨平台局域网服务）**
```powershell
node bin/powertools-lan.mjs --port 18900
# 如 Powertools 安装在非默认路径，可运行交互式配置向导：
node bin/powertools-lan.mjs --setup
```

**从源码重新编译与签名桌面端**
```powershell
powershell -ExecutionPolicy Bypass -File desktop/build-exe.ps1 -Sign -Package
```

### 已知限制
- 桌面悬浮窗宿主面向 Windows 10/11（依赖系统 WebView2 Runtime 与 .NET 10 Desktop Runtime）；macOS / Linux 可直接通过 `node bin/powertools-lan.mjs` 启动局域网 Web 服务；
- Release 中的代码签名证书为作者本地自签名证书（`CN=maozo233`），未购买商业 CA 签名；如需本机显示“受信任”，可手动导入附带的 `Powertools-LAN-CodeSigning.cer`。

## 当前状态与后续计划

- **已验证交付**：桌面端透明悬浮窗、小窗模式、Antigravity 主题/项目/置顶实时同步、Powertools 流光与 3D 状态球 1:1 对齐、局域网扫码配对与静音推送、Windows 签名打包发布；
- **后续可选方向**：按需补充桌面端暗色模式细节打磨、iPad 横竖屏 Figma 设计稿同步以及开机自启选项。

## 许可与授权边界

- 本仓库当前为私有仓库，源码中由作者原创与 AI 辅助完成的部分采用 **MIT License**；
- 本项目为独立配套只读工具，与 Antigravity 及 Agy Powertools 官方无隶属关系；严格遵循只读边界，不修改任何第三方插件源码或数据目录；
- 所有本地配置（端口、配对码、推送地址）仅写入本项目根目录 `powertools-lan.config.json`，不会上传任何用户数据。
