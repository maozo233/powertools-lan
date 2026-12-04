<p align="center"><img src="docs/assets/icon.png" width="132" height="132" alt="Agy Powertools LAN" /></p>
<h1 align="center">Agy Powertools LAN</h1>
<p align="center">为 <strong>Agy Powertools</strong> 打造的独立、严格只读桌面悬浮看板与局域网实时监控工具。<br />Windows 10/11 原生透明 WebView2 悬浮窗 · 支持手机 / iPad 扫码直连与任务完成推送。</p>
<p align="center"><strong>简体中文</strong> · <a href="README.en.md">English</a> &nbsp;·&nbsp; <a href="#交互演示">交互演示</a> &nbsp;·&nbsp; <a href="#快速启动与限制">快速启动</a></p>
<p align="center">
  <a href="https://github.com/maozo233/powertools-lan/releases/latest"><img src="https://img.shields.io/github/v/release/maozo233/powertools-lan?label=Release&color=4285F4" alt="Release" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-4CAF50" alt="License: MIT" /></a>
  <a href="https://github.com/WhiteBr1ck/agy-powertools"><img src="https://img.shields.io/badge/Requires-Agy%20Powertools-18181B" alt="Requires Agy Powertools" /></a>
  <img src="https://img.shields.io/badge/Node.js-%3E%3D20-4CAF50" alt="Node.js >= 20" />
  <img src="https://img.shields.io/badge/Platform-Windows%2010%2F11%20%7C%20LAN-526075" alt="Platform: Windows 10/11 | LAN" />
</p>

<p align="center"><a href="docs/assets/hero-zh.png"><picture><source media="(max-width: 600px)" srcset="docs/assets/hero-mobile.png" /><img src="docs/assets/hero-zh.png" width="75%" alt="Agy Powertools LAN 桌面透明悬浮看板与局域网实时监控主界面" /></picture></a></p>

## 为什么做 Agy Powertools LAN

在 Antigravity 中并行推进多个长任务时，切屏查看进度容易打断专注，离开电脑又无法掌握任务是否结束或卡在审批。Agy Powertools LAN 在**严格只读、零侵入**的前提下，把任务进度、剩余额度与项目列表抽离成轻巧的桌面透明悬浮窗，并同步开放局域网扫码看板，让你在桌面角落或手机/iPad 上随时一眼看清状态。

> [!IMPORTANT]
> **前置必装依赖**：本项目**严格依附于 [Agy Powertools](https://github.com/WhiteBr1ck/agy-powertools) 实现**，本身不包含独立的数据采集或插件注入逻辑。运行前**必须先在本机安装并启用 [Agy Powertools](https://github.com/WhiteBr1ck/agy-powertools)**（以及 Antigravity 客户端与 Node.js `>= 20`）。

**Windows 10/11 & LAN · v1.0.3 · 严格只读**　点击任一预览图可查看原图。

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

以下三段演示基于 `v1.0.2` 界面素材制作，分别展示磁吸锁边、小窗置灰与主题扫过过渡（开启系统「减少动态效果」时自动显示静态回退图）。

### 四边磁吸 · 贴靠任意屏边并锁边展开

按住窗口非交互区域即可自由拖动，靠近屏幕四边或四角时平滑吸附并保留 `10px` 呼吸间距（顶部允许透明边距贴紧状态栏下缘而不被弹下，底部自动避让任务栏与 Start Menu）。吸附后无论展开 Tab、弹出 Toast 还是切换小窗，都严格锁定吸附边——例如吸附底边时，内容向上推挤展开，收起后精准落回原位。

<p align="center"><a href="docs/assets/demo-snap.gif"><picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/demo-snap-static.png" /><img src="docs/assets/demo-snap.gif" width="460" alt="窗口拖近右下角自动磁吸贴靠任务栏上方 10px，展开面板时向上推挤、底边保持锁定，收起后落回原位" /></picture></a></p>

### 极简小窗 · 2 秒自动收起，5 秒磨砂置灰

点击顶栏小窗按钮后，宿主自动快照完整窗口宽高与展开态，并缩至极简置顶小窗（自动排除出任务栏与 `Alt+Tab`）。悬停时按 `上 → 右 → 下 → 左` 优先级避让屏边弹出退出钮；鼠标移出或失焦 **2 秒** 后平滑收起已展开的面板，**5 秒** 后以 `380ms` 过渡至约 `74%` 综合不透明度的磨砂玻璃置灰态，柔和遮挡底层文字且不抢视觉焦点。

<p align="center"><a href="docs/assets/demo-mini.gif"><picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/demo-mini-static.png" /><img src="docs/assets/demo-mini.gif" width="430" alt="小窗在失焦 5 秒后平滑过渡为约 74% 不透明度的磨砂玻璃置灰态，柔和遮挡底层代码文字，鼠标移回后立即唤醒" /></picture></a></p>

### 统一扫过动效 · 明暗主题与语言平滑切换

深浅色模式只读跟随 Antigravity 实时同步，中英文界面、字体、自定义 CSS 与光环色板随 Powertools 配置热更新。所有全局视觉切换统一采用 View Transitions 从窗口左上角向右下角 `520ms` 圆形扫过过渡，避免生硬闪烁。

<p align="center"><a href="docs/assets/demo-sweep.gif"><picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/demo-sweep-static.png" /><img src="docs/assets/demo-sweep.gif" width="380" alt="亮色与暗色主题从窗口左上角向右下角以圆形扫过缓动完成平滑切换" /></picture></a></p>

## 设计取舍

- **透明画布预扩替代逐帧缩窗。** 折叠区展开前先一次性预扩外围透明画布、收起待动画播完再回缩，彻底避免原生宿主逐帧重排掉帧与阴影裁切。
- **把高优告警和轻量操作反馈拆成两条通道。** 仅「任务完成 / 出错」采用顶栏下方的全宽推挤 Toast；置顶、静音、保存等操作反馈改为紧贴触发按钮的替换式轻提示，不挤占主阅读区；同时把按键「咔嗒 / 咚」音与任务提示音解耦，顶栏铃铛仅静音任务提醒。
- **按顶栏真实内容动态锁定最小宽度。** 完整窗口最小宽度随语言与字体实时测量顶栏按钮和页签宽度，确保手动缩窄绝不切割右侧四键；切入小窗时再释放回极简窄宽。

## 设计分工与实现

产品范围、信息架构、悬浮交互规则与 Figma 原生设计稿由设计者独立定义，并在 Windows 11 桌面与局域网移动端逐项实机验收；后端服务、前端界面与原生桌面宿主代码通过 AI 辅助开发（Vibe Coding）协作实现。

服务端采用零第三方依赖的 Node.js ESM（内置 `node:http`、`node:sqlite` 只读模式与 SSE 增量推送），前端为原生 HTML/CSS/JS（无构建步骤），桌面端为 `.NET 10 + Microsoft.Web.WebView2` 单文件原生宿主。[服务端入口](src/server.mjs) · [只读桥接层](src/powertools-bridge.mjs) · [WebView2 宿主](desktop/WebViewHost/Program.cs)

## 快速启动与限制

**方式一：下载 Release 便携包（Windows 10/11 推荐）**
1. 确认本机已安装并启用 [**Agy Powertools**](https://github.com/WhiteBr1ck/agy-powertools) 与 Node.js（`>= 20`）；
2. 前往本仓库 **Releases** 下载 `Powertools-LAN-win-x64.zip` 并解压；
3. 双击 `Powertools-LAN.exe` 启动悬浮看板（关闭窗口默认隐藏至系统托盘，右键托盘显示居中圆角「退出」菜单）。

**方式二：命令行启动（Windows / macOS / Linux 局域网服务）**

```powershell
node bin/powertools-lan.mjs --port 18900
# Powertools 位于非默认路径时运行向导：
node bin/powertools-lan.mjs --setup
```

**从源码编译与签名桌面端**

```powershell
powershell -ExecutionPolicy Bypass -File desktop/build-exe.ps1 -Sign -Package
```

- 桌面透明悬浮宿主面向 Windows 10/11（需系统 WebView2 Runtime 与 .NET 10 Desktop Runtime）；macOS / Linux 可直接通过命令行启动局域网 Web 看板。
- Release 安装包使用作者本地自签名 SHA-256 证书（`CN=maozo233`）；如需本机显示“受信任”，可手动导入附带的 `Powertools-LAN-CodeSigning.cer`。

## 许可与边界

本仓库中由作者原创与 AI 辅助完成的代码采用 **MIT License**。本项目为独立只读配套工具，与 Antigravity 及 Agy Powertools 官方无隶属关系；绝不修改任何第三方插件文件或数据目录，所有本地配置仅保存于本项目根目录 `powertools-lan.config.json`。
