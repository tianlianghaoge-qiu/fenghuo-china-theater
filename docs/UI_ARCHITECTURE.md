# 中国战场 UI 结构

目标：后续继续加卡、加规则或改界面时，DeepSeek 能快速定位文件，不把逻辑堆进一个 2000 行文件。

## 1. 文件职责

| 文件 | 职责 |
| --- | --- |
| `src/web/china.html` | 页面骨架、SVG 图标库、脚本加载顺序 |
| `src/web/css/china.css` | 中国战场全部样式：菜单、牌桌、卡牌、弹层、动效 |
| `src/web/js/china/data.js` | 卡池、卡组配方、扩展包合并、索引 |
| `src/web/js/china/engine.js` | 规则引擎，无 DOM |
| `src/web/js/china/ai.js` | 电脑行动策略，无 DOM |
| `src/web/js/china/motion.js` | 60 帧动画、发牌、飞行、粒子、震动 |
| `src/web/js/china/audio.js` | 卡牌拟音、音量/声像、语音 |
| `src/web/js/china/ui-constants.js` | 兵种、地形图标、阵营徽记等纯展示常量 |
| `src/web/js/china/card-hover.js` | 悬停卡牌信息层的显示/定位，不维护游戏状态 |
| `src/web/js/china/ui.js` | 页面状态机、渲染、事件、战斗流程协调 |
| `src/web/js/china/cards/` | 扩展卡包与清单 |

主菜单选择使用 `refreshMenuUI()` 局部替换子树；屏幕切换使用 `App.enterScreen`，只在屏幕真正变化时播放一次。

脚本顺序（`src/web/china.html`）：

```text
src/web/js/china/cards/manifest.js
src/web/js/china/cards/load.js
src/web/js/china/data.js
src/web/js/china/engine.js
src/web/js/china/ai.js
src/web/js/china/motion.js
src/web/js/china/audio.js
src/web/js/china/ui-constants.js
src/web/js/china/card-hover.js
src/web/js/china/ui.js
```

`src/web/js/china/ui-constants.js` 和 `src/web/js/china/card-hover.js` 必须排在 `src/web/js/china/ui.js` 之前。

## 2. 战斗布局

```
┌────────────┬──────────────────────────────┐
│ 战报        │ 牌桌（后防/前线/手牌）          │
│ 可收起      │                              │
│ 可拖宽      │ 悬停卡牌 → 浮动信息层           │
└────────────┴──────────────────────────────┘
```

- 左侧战报：新条目只对新行做 stagger 入场动画，展开/收起只替换日志 rail，不重建牌桌。
- 左侧战报默认展开，宽度 `232px`，可在 `170–380px` 拖动。
- 点“收起”变成 36px 的竖排“战报”标签；状态写入 `localStorage`。
- 右侧不再有固定信息栏。所有卡牌/单位/总部/地形信息只在鼠标悬停对应元素时出现。
- 悬停层使用 `#card-hover-layer`，通过 `ChinaCardHover` 定位，不参与布局。
- 手牌没有矩形底板，透明手牌层叠加在牌桌背景上；每张牌包在 `.hand-slot` 中，按 `--fan-rot` / `--fan-y` 扇形排列。
- 手牌始终 `opacity: 1`；选中时角度不变，沿扇形半径方向突出 30px，使用 `Motion.tween` 做 230ms/60 帧补间。
- 悬停使用与选中相同的半径方向与距离，CSS `transform` 过渡 230ms；不再回正或垂直抬升。
- 牌桌卡面与手牌尺寸由 `--china-support-w`、`--china-front-w`、`--china-hand-w` 控制，文字同步放大。
- 小屏（≤760px）隐藏战报和悬停层，保证牌桌宽度。

相关状态：

```js
App.logOpen       // 战报是否展开
App.logWidth      // 战报宽度
App.hoverInfo     // { kind, uid/player/lane }
App.hoverAnchor   // 当前悬停 DOM 元素
App.hoverCard     // ChinaCardHover 实例
```

相关函数：

- `renderLogRail()`：战报 HTML
- `onPointerDown/onPointerMove/onPointerUp`：战报拖宽
- `updateIntel()`：组织悬停信息 HTML
- `renderIntelContent({ compact: true })`：卡牌/单位/总部/地形信息
- `position`：`src/web/js/china/card-hover.js`

## 3. 中文化约定

- **游戏内 UI 只使用中文**。
- 卡牌数据里的 `en` 字段仅保留给测试/未来导出，不在界面渲染。
- 新增 UI 不要添加英文副标题、英文按钮、英文状态标签。
- 代码标识、CSS 类名、API 名仍可用英文，这不属于玩家可见文本。
- 键盘快捷键可以保留按键名，但不要额外显示英文说明；当前操作说明已改为中文。

## 4. 渲染与事件流

```text
用户点击/悬停
  → onChange / onClick / onPointerOver
  → 更新 App 状态或调用 Game
  → render() 重建当前屏幕
  → scheduleAfterRender() 处理滚动、发牌、动画
```

规则：

1. `render()` 只负责生成 HTML，不写长生命周期副作用。
2. 动画、音频、DOM 测量放到 `scheduleAfterRender()` / `requestAnimationFrame`。
3. 规则相关逻辑放 `src/web/js/china/engine.js`，UI 只调用公开方法。
5. 飞牌 ghost 落到目标位后，场上卡牌直接接管，不再播放第二次 reveal。
5. 卡牌字段和卡组配方放 `src/web/js/china/data.js`，不要写死在 UI 模板里。
6. 新卡包走 `src/web/js/china/cards/`，不要改核心 48 张的卡组配方。

## 5. 新增 UI 的推荐做法

- 纯展示常量（图标、类型名）→ `src/web/js/china/ui-constants.js`
- 只负责定位/显示的小组件 → 独立 `src/web/js/china/*.js`，暴露 `window.ChinaXxx`
- 复杂信息渲染 → 先在 `src/web/js/china/ui.js` 中保持纯函数，后续再按组件拆分
- 新样式 → `china.css` 对应大分区，不要写内联样式（动态变量除外）
- 新事件 → `handleAction` / `onPointerOver` 等入口统一分发，避免散落绑定
- 新动画 → 优先 `src/web/js/china/motion.js`，只改 `transform/opacity`

## 6. 扩展卡与 UI

卡池扩大后：

- 不要在手牌/牌桌之外一次渲染全部卡牌。
- 卡牌库/组牌器使用 `DATA.getCards({ limit, offset, ... })` 分页。
- 新卡没有 `src/web/assets/cards/<id>.webp` 时，UI 自动回退 `_fallback.webp`。
- 卡组选择只展示 `DATA.listDecks(faction, ally)`，不直接遍历 `DATA.CARDS`。

## 7. 测试

```bash
node --test tests/engine.test.js tests/ai.test.js tests/china-engine.test.js tests/china-ai.test.js tests/china-cardpacks.test.js
```

UI 改动至少手动验证：

- 战报展开/收起/拖宽；
- 悬停手牌、战场单位、总部、地形；
- 离开卡牌后信息层消失；
- 回合跳字背景仍是牌桌；
- 发牌逐张从右到左。

## 8. 后续可继续拆分

当前 `src/web/js/china/ui.js` 仍包含菜单、牌桌、覆盖层和事件。下一步推荐按顺序拆：

1. `china-ui-menu.js`（主菜单/选阵营/卡组）
2. `china-ui-battle.js`（牌桌/手牌/战报）
3. `china-ui-overlays.js`（设置/规则/卡组/结算）
4. `china-ui-events.js`（统一事件委托）

拆分时保持 `window.ChinaUI` 作为共享命名空间，避免引入构建步骤。
