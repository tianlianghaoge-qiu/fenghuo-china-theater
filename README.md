# 烽火 · 中国战场

单机二战中国战场卡牌战术游戏。独立 Windows 窗口运行，包含完整的中国战场模式，
以及一个共享视觉语言的西线 KARDS-like 模式。

![桌面版战斗界面](docs/screenshots/desktop_window.png)

## 特性

- **中国战场**：3 个主国、6 支盟军、将领被动、警戒区、预备/前线推进、5 种地形。
- **原创卡池**：48 张核心卡，全部配备程序化生成的独立卡面插画。
- **完整单机 AI**：部署、推进、攻击、指令与地形判断，不依赖服务器。
- **60 帧动效**：飞牌、攻击、伤害、扇形手牌、半径突出、回合跳字。
- **战报动效**：新步骤逐条滑入，自动平滑跟随到底部。
- **菜单动效**：阵营/盟国/将领切换使用局部子树动画，不重建整屏。
- **零突兀转场规范**：屏幕、弹层、日志、选中态都有统一动画标准。
- **卡牌音效**：CC0 卡牌 Foley，逐张发牌声与动作音效。
- **可扩展卡池**：卡池与卡组配方分离，支持后续扩展到 400 张以上卡牌。
- **桌面交付**：WinForms + WebView2，无浏览器地址栏，完全离线。

## 快速开始

### 便携版

从 [GitHub Releases](https://github.com/tianlianghaoge-qiu/fenghuo-china-theater/releases/latest) 下载 `fenghuo-china-theater-v0.1.4.zip`，解压后双击 `Fenghuo.exe`。

本地构建时也可运行：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\package-portable.ps1
```

产物位于 `dist\烽火桌面版.zip`。

### 源码运行

仓库根目录提供三个启动脚本：

- `启动游戏.bat`：进入西线模式
- `启动中国战场.bat`：优先启动桌面版，否则打开网页
- `启动烽火桌面版.bat`：仅启动桌面版

Windows 10/11 x64，需安装
[Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)。

### 网页开发预览

```bash
python -m http.server 8000 --directory src/web
```

- `http://127.0.0.1:8000/index.html`：西线模式
- `http://127.0.0.1:8000/china.html`：中国战场

## 操作

| 操作 | 说明 |
| --- | --- |
| 点击手牌 | 选中卡牌 |
| 点击后防空格 | 部署单位 |
| 点击前线空格 | 推进后防单位 / 冲锋单位直接部署 |
| 点击敌方目标 | 攻击 |
| `E` | 结束回合 |
| `Esc` | 取消选择 |
| `F11` | 桌面版全屏 |

战斗界面左侧战报可收起，也可拖动边缘调整宽度；卡牌信息只在悬停时显示。

## 开发

需要 Node.js 20+。

```bash
npm test
```

测试覆盖西线规则、中国战场规则、AI 和卡包/卡组注册，共 44 项。

### 构建桌面版

需要 .NET Framework 4.8 的 `csc.exe` 与仓库内已附带的 WebView2 SDK：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File src\desktop\build.ps1
```

构建脚本会把 `src/web` 同步到 `src/desktop/game`，并生成
`src/desktop/烽火.exe` 与 `src/desktop/Fenghuo.exe`。

### 卡包生成

```bash
python tools/generate_card_art.py
```

插画输出到 `src/web/assets/cards/`。

## 目录结构

```text
.
├─ src/
│  ├─ web/                      可运行的 Web 客户端
│  │  ├─ index.html             西线入口
│  │  ├─ china.html             中国战场入口
│  │  ├─ css/                   视觉系统
│  │  ├─ js/west/               西线数据、引擎、AI、UI
│  │  ├─ js/china/              中国战场数据、引擎、AI、动效、音效、UI
│  │  │  └─ cards/              扩展卡包与清单
│  │  └─ assets/                卡面插画、音频
│  └─ desktop/                  WinForms + WebView2 桌面外壳
│     ├─ Program.cs
│     ├─ build.ps1
│     └─ vendor/webview2/       WebView2 SDK
├─ tests/                       Node 测试
├─ tools/                       卡面生成器
├─ scripts/                     打包脚本
├─ docs/                        设计、卡池与 UI 架构文档
│  └─ screenshots/              文档截图
├─ .github/                     issue / PR 模板
├─ package.json
└─ README.md
```

## 文档

- [中国战场设计映射](docs/CHINA_MODE.md)
- [卡池、扩展包与 400 张架构](docs/CARD_PACKS.md)
- [UI 架构与模块职责](docs/UI_ARCHITECTURE.md)
- [界面截图](docs/SCREENSHOTS.md)
- [动画与转场标准](docs/ANIMATION_STANDARD.md)
- [DeepSeek 提示词](docs/DEEPSEEK_PROMPTS.md)
- [卡包编写说明](src/web/js/china/cards/README.md)
- [更新日志](CHANGELOG.md)

## 素材与许可

- **代码**：MIT，见 [LICENSE](LICENSE)。
- **卡牌插画、卡牌文本与原创图形**：CC BY-NC 4.0，见 [ASSETS_LICENSE.md](ASSETS_LICENSE.md)。
- **卡牌拟音**：CC0 1.0，见 [音频许可](src/web/assets/audio/LICENSE.txt)。
- 第三方组件与来源：[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

## 免责声明

本项目是非官方、非商业的同人设计原型，与 KARDS、其发行商及任何历史人物、
机构无隶属关系。项目中未使用 KARDS 官方美术、音频或卡牌文本。
