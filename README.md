<p align="center"><img src="docs/assets/icon.png" width="132" height="132" alt="Agy Pulse" /></p>
<h1 align="center">Agy Pulse</h1>
<p align="center">为 <strong>Agy Powertools</strong> 打造的独立、严格只读桌面悬浮看板与局域网实时伴侣。<br />Windows 10/11 原生透明 WebView2 悬浮窗 · 支持手机 / iPad 扫码直连与任务完成推送。</p>
<p align="center"><strong>简体中文</strong> · <a href="README.en.md">English</a> &nbsp;·&nbsp; <a href="#交互演示">交互演示</a> &nbsp;·&nbsp; <a href="#快速启动与限制">快速启动</a> &nbsp;·&nbsp; <a href="https://github.com/maozo233/powertools-lan/releases">Releases</a> &nbsp;·&nbsp; <a href="https://github.com/maozo233/powertools-lan/issues">Issues</a></p>
<p align="center">
  <a href="https://github.com/maozo233/powertools-lan/releases/latest"><img src="https://img.shields.io/github/v/release/maozo233/powertools-lan?label=Release&color=4285F4" alt="Release" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-4CAF50" alt="License: MIT" /></a>
  <a href="https://github.com/WhiteBr1ck/agy-powertools"><img src="https://img.shields.io/badge/Requires-Agy%20Powertools-18181B" alt="Requires Agy Powertools" /></a>
  <img src="https://img.shields.io/badge/Node.js-%3E%3D20-4CAF50" alt="Node.js >= 20" />
  <img src="https://img.shields.io/badge/Platform-Windows%2010%2F11%20%7C%20LAN-526075" alt="Platform: Windows 10/11 | LAN" />
</p>

<p align="center"><a href="docs/assets/hero-zh.png"><picture><source media="(max-width: 600px)" srcset="docs/assets/hero-mobile.png" /><img src="docs/assets/hero-zh.png" width="75%" alt="Agy Pulse 桌面透明悬浮看板与局域网实时监控主界面" /></picture></a></p>

## 为什么做 Agy Pulse

在 Antigravity 中并行推进多个长任务时，频繁切屏查看进度容易打断专注，离开电脑又无法掌握任务是否结束或正等待审批确认。**Agy Pulse** 在**严格只读、零侵入**的前提下，把任务进度、剩余额度与项目列表抽离成轻巧的桌面透明悬浮窗，并同步开放局域网扫码看板，让你在桌面角落或手机 / iPad 上随时一眼看清状态。

> [!IMPORTANT]
> **前置必装依赖**：本项目**严格依附于 [Agy Powertools](https://github.com/WhiteBr1ck/agy-powertools) 实现**，本身不包含独立的数据采集或插件注入逻辑。运行前**必须先在本机安装并启用 [Agy Powertools](https://github.com/WhiteBr1ck/agy-powertools)**，同时需要 Antigravity 客户端与 Node.js `>= 20`。

**Windows 10/11 & LAN · v1.0.8 · 严格只读**　点击任一预览图可查看原图。

<table>
  <tr>
    <td width="50%" align="center" valign="top"><div><a href="docs/assets/preview-progress.png"><img src="docs/assets/preview-progress.png" width="75%" alt="桌面透明悬浮主窗" /></a></div><strong>桌面透明悬浮主窗</strong><br />128 粒子 3D 状态球、实时步骤进度与全宽推挤 Toast。</td>
    <td width="50%" align="center" valign="top"><div><a href="docs/assets/preview-mini.png"><img src="docs/assets/preview-mini.png" width="75%" alt="极简小窗与柔和置灰" /></a></div><strong>极简小窗与柔和置灰</strong><br />一键收窄至极简置顶态，失焦 5 秒背景柔和半透、文字保持清晰。</td>
  </tr>
  <tr>
    <td width="50%" align="center" valign="top"><div><a href="docs/assets/preview-dropdown.png"><img src="docs/assets/preview-dropdown.png" width="75%" alt="悬浮项目列表与原生流光" /></a></div><strong>悬浮项目与原生流光</strong><br />1:1 同步置顶会话、自定义项目名与 Powertools 运行光环。</td>
    <td width="50%" align="center" valign="top"><div><a href="docs/assets/preview-overview.png"><img src="docs/assets/preview-overview.png" width="75%" alt="总览与局域网扫码推送" /></a></div><strong>总览与局域网扫码推送</strong><br />双语 LAN 扫码免密接入，支持 Bark / ntfy / Webhook 推送。</td>
  </tr>
</table>

## 交互演示

以下三段演示均源自项目 Figma 组件实例并导出为原生动图，分别展示四边磁吸、极简小窗置灰与全局扫过过渡；若系统开启「减少动态效果」将自动呈现静态回退图。

### 四边磁吸 · 贴靠任意屏边并锁边展开

按住窗口非交互区域即可自由拖动，靠近屏幕四边或四角时平滑吸附并保留呼吸间距，顶部稳贴状态栏下缘、底部自动避让任务栏。吸附后无论展开面板、弹出 Toast 还是切换小窗，都严格锁定吸附边——例如吸附底边时，内容向上推挤展开，收起后精准落回原位。

<p align="center"><a href="docs/assets/demo-snap.gif"><picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/demo-snap-static.png" /><img src="docs/assets/demo-snap.gif" width="460" alt="窗口拖近右下角自动磁吸贴靠任务栏上方，展开面板时向上推挤、底边保持锁定，收起后落回原位" /></picture></a></p>

### 极简小窗 · 2 秒自动收起，5 秒柔和置灰

点击顶栏小窗按钮后，宿主自动快照完整窗口宽高与展开态，并缩至极简置顶小窗，同时自动排除出任务栏与 `Alt+Tab`。悬停时按 `右 → 左 → 上 → 下` 优先级避让屏边横向级联弹出快捷钮；鼠标移出或失焦 **2 秒** 后平滑收起已展开的面板，**5 秒** 后卡片底色柔和过渡至 `90%` 不透明并保持文字清晰。

<p align="center"><a href="docs/assets/demo-mini.gif"><picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/demo-mini-static.png" /><img src="docs/assets/demo-mini.gif" width="430" alt="小窗在失焦 5 秒后卡片填充平滑过渡至 90% 不透明并柔和降饱和，文字保持清晰，鼠标移回后立即唤醒" /></picture></a></p>

### 统一扫过动效 · 明暗主题与语言平滑切换

深浅色模式与主题色板只读跟随 Antigravity 实时同步，中英文界面、字体、自定义 CSS 与光环色板随 Powertools 配置热更新。所有全局视觉切换统一采用 View Transitions 从窗口左上角向右下角圆形扫过过渡，避免生硬闪烁。

<p align="center"><a href="docs/assets/demo-theme-sweep.gif"><picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/demo-theme-sweep-static.png" /><img src="docs/assets/demo-theme-sweep.gif" width="380" alt="亮色与暗色主题从窗口左上角向右下角以圆形扫过缓动完成平滑切换" /></picture></a></p>

## 设计与工程取舍

- **透明画布预扩与动态点击穿透并存。** 折叠区展开前先一次性预扩外围透明画布、收起待动画播完再回缩，彻底避免原生宿主逐帧重排掉帧与阴影裁切；同时按可见卡片热区动态切换鼠标穿透，让阴影与透明外围不遮挡底层工作窗口。
- **高优任务告警与轻量操作反馈分通道呈现。** 任务完成、出错与等待审批确认采用顶栏下方的全宽推挤 Toast，等待确认类提醒常驻置顶直至处理；置顶、静音与保存等轻反馈则以锚点浮层单条替换展示，且按键触感音与任务提醒铃铛独立解耦。
- **动态顶栏宽度锁定与零冲突主题隔离。** 完整窗口最小宽度随中英双语与字体实时测量顶栏内容，防止手动缩窄裁切控制按钮；默认主题与 Antigravity 配色种子统一置于零权重样式层，使 Powertools 自定义 CSS 在明暗模式下均可直接覆写而无需强行提权。

## 架构与实现

产品定位、信息层级、悬浮交互规范、Figma 组件系统与端到端实机验收由作者独立主导，后端服务、前端界面与原生桌面宿主通过 **AI-Assisted Engineering** 加速实现与测试验证。

```mermaid
flowchart LR
  PT["Agy Powertools\nSQLite · Settings · CSS"] -->|Read-Only| Bridge["Read-Only Bridge\nsrc/powertools-bridge.mjs"]
  Bridge --> Server["HTTP & SSE Server\nsrc/server.mjs"]
  Server -->|Localhost SSE| Host["WebView2 Floating Host\nAgy-Pulse.exe"]
  Server -->|QR Pairing & SSE| LAN["LAN Browser\nPhone · iPad · Desktop"]
  Server -->|Task Alerts| Push["Push Notifier\nBark · ntfy · Webhook"]
```

服务端基于零第三方依赖的 Node.js ESM（内置 `node:http`、只读模式 `node:sqlite` 与 SSE 增量推送），前端采用零构建原生 HTML / CSS / ESM JS，桌面端打包为 `.NET 10 + Microsoft.Web.WebView2` 单文件原生宿主。[服务端入口](src/server.mjs) · [只读桥接层](src/powertools-bridge.mjs) · [实时监听层](src/watcher.mjs) · [WebView2 宿主](desktop/WebViewHost/Program.cs)

## 快速启动与限制

**方式一：下载 Release 便携包 Windows 10/11 推荐**
1. 确认本机已安装并启用 [**Agy Powertools**](https://github.com/WhiteBr1ck/agy-powertools) 与 Node.js `>= 20`；
2. 前往本仓库 [Releases](https://github.com/maozo233/powertools-lan/releases/latest) 下载 `Agy-Pulse-win-x64.zip` 并解压；
3. 双击 `Agy-Pulse.exe` 启动悬浮看板；关闭窗口默认隐藏至系统托盘，右键托盘显示居中圆角「退出」菜单。

**方式二：命令行启动 Windows / macOS / Linux 局域网服务**

```powershell
node bin/powertools-lan.mjs --port 18900
# Powertools 位于非默认路径时运行向导：
node bin/powertools-lan.mjs --setup
```

**从源码编译与签名桌面端**

```powershell
powershell -ExecutionPolicy Bypass -File desktop/build-exe.ps1 -Sign -Package
```

- 桌面透明悬浮宿主面向 Windows 10/11，依赖系统 WebView2 Runtime 与 .NET 10 Desktop Runtime；macOS 与 Linux 可直接通过命令行启动局域网 Web 看板。
- Release 分发包中的 `Agy-Pulse.exe` 使用作者本地自签名 SHA-256 证书签名并随附 `SHA256SUMS.txt` 校验文件，首次运行可能触发 Windows SmartScreen 提示。
- 本项目严格只读，无法在悬浮窗内直接审批或操控 Antigravity 对话，需点击悬浮快捷钮唤起原客户端处理。

<details>
<summary>常见问题 Troubleshooting</summary>

- **Windows SmartScreen 拦截提示**：便携包为个人自签名构建，可先核对 Release 附带的 `SHA256SUMS.txt`，确认一致后在弹窗点击「更多信息 → 仍要运行」。
- **手机 / iPad 扫码无法打开看板**：确认移动设备与主机处于同一局域网，并在 Windows 防火墙允许 Node.js 或对应端口（默认 `18900`）的专用网络入站访问。
- **端口被占用或未自动识别 Powertools 路径**：使用 `node bin/powertools-lan.mjs --port 18901` 更换端口，或运行 `node bin/powertools-lan.mjs --setup` 手动指定路径。

</details>

## 许可与边界

本仓库代码采用 **MIT License**，详见 [LICENSE](LICENSE)。本项目为独立只读配套工具，与 Antigravity 及 Agy Powertools 官方无隶属关系；绝不修改任何第三方插件文件或数据目录，所有本地配置仅保存于本项目根目录 `agy-pulse.config.json`。
