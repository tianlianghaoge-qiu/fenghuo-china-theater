# 卡池、扩展包与卡组架构

目标：核心 48 张继续可玩；以后增加到 400 张时，只新增卡包和卡组配方，不改规则引擎、不重写 UI。

## 1. 两层数据模型

```
CARD POOL（卡池）                    DECKS（可抽取的卡组）
DATA.CARDS / DATA.CARD_LIST          DATA.DECKS / DATA.STARTER_DECKS
400 张也正常                          固定 39 张 + 1 张将领
```

关键点：**卡池变大，不会让卡组自动变成 400 张**。旧版 `buildDeck()` 会把所有主国/盟国卡按 copies 直接塞进牌库；新架构使用卡组配方。

## 2. 文件与加载顺序

```
src/web/china.html
  src/web/js/china/cards/manifest.js      扩展包文件名清单
  src/web/js/china/cards/load.js          解析阶段同步写入 <script>
  src/web/js/china/data.js            合并核心卡 + 扩展包，建立索引，生成起始卡组
  ...
```

`load.js` 使用解析阶段的 `document.write`，因此必须在 `src/web/js/china/data.js` 之前、不能加 `defer`。这样在 `file://` 和桌面 WebView2 下都能工作，不需要本地服务器。

扩展包文件只做一件事：

```js
window.ChinaCardPacks = window.ChinaCardPacks || [];
window.ChinaCardPacks.push({ id, name, keywords, tokens, cards, decks });
```

`src/web/js/china/data.js` 在初始化末尾读取 `window.ChinaCardPacks`，逐包调用 `registerCardPack()`。

## 3. 包格式

```js
{
  id: 'jp-1941',
  name: '1941 派遣军',
  version: '1.0',
  keywords: {
    // 新关键词：数据层声明 + 引擎实现
    // fortify: { name: '固守', short: '固', desc: '...' }
  },
  tokens: {
    // 可选：卡牌效果召唤的衍生物
    // token_type99: { id, faction, name, en, kind, type, cost, attack, defense, keywords, text }
  },
  cards: [
    // 卡牌对象，见 src/web/js/china/cards/README.md
  ],
  decks: [
    // 可选：完整 39 张配方
  ]
}
```

### 卡牌合法性

`registerCardPack()` 会逐张检查：

- `id` 全局唯一；
- `pool` 为 `main` 或 `ally`；
- 主国阵营在 `FACTION_ORDER`；
- 盟国 `allyPool` 在 `ALLIES`；
- `type` 在 `infantry/cavalry/armor/artillery/order`；
- `cost` 0-12；
- 单位有数字 `attack/defense`，指令有 `effects` 数组；
- 关键词已在 `KEYWORDS` 中；
- `copies` 1-4。

有错误的卡会跳过，并记录到返回结果的 `errors`，不会让整局游戏崩掉。页面初始化时错误会输出到控制台。

## 4. 卡组配方

一套卡组固定 39 张可抽牌：

- 29 张主国牌
- 10 张盟国牌
- 1 张将领卡（独立字段 `commander`）
- 单卡最多 4 张
- 主国卡必须属于主国；盟国卡必须属于所选盟国

```js
{
  id: 'jp41-starter',
  name: '1941 派遣军',
  faction: 'japan',
  ally: 'manchukuo',
  commander: 'japan_cmd_1',
  cards: [
    { id: 'jp41_type99_infantry', copies: 2 },
    // … 29 张主国 + 10 张盟国
  ]
}
```

`DATA.registerDeck(recipe)` 返回 `{ ok, deck, errors }`。包里的 `decks` 会在包卡牌合并后自动注册。

## 5. 当前 API

| API | 用途 |
| --- | --- |
| `DATA.CARD_LIST` | 全部非衍生物卡牌 |
| `DATA.CARD_INDEX` | id → 卡牌 |
| `DATA.cardsForFaction(faction)` | 主国卡池，不是卡组 |
| `DATA.cardsForAlly(ally)` | 盟国卡池 |
| `DATA.cardPoolSize()` | 卡池总数 |
| `DATA.getCards(filter)` | 搜索/筛选/分页，返回 `{ total, offset, items }` |
| `DATA.getDeckStats(deck)` | 主国/盟国/费用曲线 |
| `DATA.listDecks(faction, ally)` | 可选卡组配方 |
| `DATA.registerCardPack(pack)` | 运行时加包 |
| `DATA.registerDeck(recipe)` | 运行时加卡组 |
| `DATA.buildDeck(f, ally, { deckId })` | 取指定卡组；缺省用起始卡组 |
| `DATA.autoBuildDeck(f, ally, opts)` | 从卡池自动组 39 张 |
| `DATA.validateDeck(deck)` | 卡组校验 |

`Game` 构造参数支持 `playerDeckId` / `aiDeckId`；未提供时使用 `starter-<faction>-<ally>`。

## 6. 400 张卡的扩展方式

建议拆成 6-12 个包，而不是一个 400 张文件：

```
src/web/js/china/cards/
  jp-1937.js
  jp-1941.js
  cn-1937.js
  cn-1944.js
  allies-usa.js
  allies-soviet.js
  neutral-orders.js
  manifest.js
```

每个包：

1. 只声明自己的卡、关键词、token、卡组；
2. `id` 带扩展前缀；
3. 不修改核心 48 张；
4. 卡组配方与卡池分开写；
5. 需要新规则时，先实现引擎效果，再加卡。

### UI 扩展

不要一次渲染 400 个卡牌节点。使用：

```js
const page = DATA.getCards({
  faction: 'japan',
  type: 'infantry',
  costMin: 1,
  costMax: 3,
  search: '九九',
  limit: 40,
  offset: 0
});
```

卡牌库/组牌器只需要按 `page.items` 渲染当前页。

### 卡面

- 新卡图片：`src/web/assets/cards/<id>.webp`，512×320 WebP；
- 缺图会回退到 `src/web/assets/cards/_fallback.webp`；
- 批量生成时，把新卡条目合并进 `src/web/assets/cards/cards.json`，再运行 `python tools/generate_card_art.py`；
- 卡面在桌面版 `game/assets/cards` 也要存在（构建脚本会同步整个 `assets/`）。

## 7. 测试与回归

默认 `manifest` 为空，测试仍应保持：

```bash
node --test tests/engine.test.js tests/ai.test.js tests/china-engine.test.js tests/china-ai.test.js
```

新增包后至少补：

- 唯一 id / 数量；
- 每套新卡组 `validateDeck()` 为 0 错误；
- 新关键词/指令效果测试；
- 400 张卡池的筛选和分页测试。

当前核心测试断言卡池 48、主国 10、盟国 3、卡组 39；加入默认包后需要同步更新这些断言，或把扩展包排除在默认测试之外。
