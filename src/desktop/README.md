烽火 · 中国战场 — Windows 桌面战术版
====================================

运行
----
双击 烽火.exe。这是独立桌面窗口（WinForms + WebView2），
不打开浏览器、不显示地址栏，也不需要本地 HTTP 服务器。

系统要求
--------
Windows 10 / 11 x64。
需要 Microsoft Edge WebView2 Runtime。Windows 10/11 通常已预装；
如果启动时提示缺少 WebView2，请安装：
https://developer.microsoft.com/microsoft-edge/webview2/

操作
----
- 点击手牌 -> 部署 / 选择目标
- E 结束回合，Esc 取消选择
- F11 进入 / 退出全屏
- 设置（右上角齿轮）：音量、动效质量、中文语音、全屏、退出

目录
----
烽火.exe                         桌面启动器
game\                            游戏 HTML/CSS/JS（自动同步）
Microsoft.Web.WebView2.*.dll     WebView2 SDK 托管组件
WebView2Loader.dll                WebView2 原生加载器
app.ico / app.manifest           图标与 DPI 清单

重新构建
--------
在项目根目录运行：
  powershell -ExecutionPolicy Bypass -File src\desktop\build.ps1

构建会从 src\web 同步游戏文件、复制 WebView2 运行库并调用
.NET Framework 4.8 的 csc.exe 编译桌面启动器。

说明
----
桌面版仍然使用项目内的 HTML/CSS/JS 作为渲染层，但运行在
独立的 Chromium 嵌入式窗口中，而不是浏览器标签页；所有内容离线。
卡牌动画由 requestAnimationFrame 驱动（目标 60 FPS），
洗牌/发牌/落桌音效使用 game/assets/audio 下的 CC0 卡牌拟音，
由 Web Audio 混音播放；卡面插画位于 game/assets/cards。

扩展卡包放在 game/js/china/cards/，在 manifest.js 登记文件名；
卡池与 39 张卡组配方分离，详见 docs/CARD_PACKS.md 和 src/web/js/china/cards/README.md。
