# 扩展卡包目录

这个目录用于放**经典脚本格式**的卡包。核心 48 张仍在 `src/web/js/china/data.js` 中，不需要搬动。

## 添加一个卡包

1. 复制 `_template.js` 为 `my-pack.js`。
2. 修改 `id`、`name`、`cards`，卡牌 `id` 全局唯一。
3. 在 `manifest.js` 的数组中按加载顺序加入 `'my-pack.js'`。
4. 给卡面加图：`src/web/assets/cards/<卡牌id>.webp`（512×320，WebP）；没有图会自动显示 `_fallback.webp`。
5. 运行测试，然后重新构建桌面版：

```bash
node --test tests/china-engine.test.js tests/china-ai.test.js
powershell -ExecutionPolicy Bypass -File src/desktop/build.ps1
```

`manifest.js` / `load.js` 必须保持在 `src/web/js/china/data.js` **之前**加载。`load.js` 会在解析阶段同步写入包脚本，保证数据初始化前所有包都已注册。

## 卡牌字段

```js
{
  id: 'jp41_type99_infantry', // 全局唯一，建议带扩展前缀
  faction: 'japan',           // 主国 ccp/kmt/japan，或盟国 kmt/usa/soviet/manchukuo/germany
  pool: 'main',               // main 主国；ally 盟国
  allyPool: 'manchukuo',      // 仅 ally 卡需要
  name: '九九式步兵',
  en: 'TYPE 99 INFANTRY',
  kind: 'unit',               // unit / order
  type: 'infantry',           // infantry/cavalry/armor/artillery/order
  cost: 2,
  attack: 2,
  defense: 3,
  copies: 2,                  // 1-4；只影响旧式自动组牌，实际卡组请用 recipes
  keywords: [],
  text: '……'
}
```

指令卡把 `attack/defense` 换成 `effects`：

```js
{
  kind: 'order', type: 'order', cost: 2,
  effects: [{ kind: 'draw', amount: 1 }],
  target: null, targetLabel: ''
}
```

新关键词必须先写在包的 `keywords` 里，**并在 `src/web/js/china/engine.js` 里实现效果**；否则卡牌能通过数据校验，但规则不会生效。

## 卡池与卡组是分开的

- `DATA.CARDS` / `DATA.CARD_LIST`：所有可用卡，400 张也没问题。
- `DATA.DECKS` / `DATA.STARTER_DECKS`：真正进入对局的 39 张卡组配方。
- 新增卡牌**不会**自动进入起始卡组，这是刻意的。用 `decks` 或 `DATA.registerDeck` 添加卡组：

```js
{
  id: 'jp41-starter',
  name: '1941 派遣军',
  faction: 'japan',
  ally: 'manchukuo',
  commander: 'japan_cmd_1',
  cards: [
    { id: 'jp41_type99_infantry', copies: 2 },
    // … 合计 39 张：29 主国 + 10 盟国
  ]
}
```

卡组校验：39 张、29 主国 + 10 盟国、单卡最多 4 张、主国/盟国归属正确、将领阵营匹配。

## 400 张卡的组织建议

- 按“阵营 + 年份”拆包：`jp-1941.js`、`cn-1944.js`、`allies-1943.js`。
- 每包 30-80 张；一个包一个 `push`，不要把所有卡塞进 `src/web/js/china/data.js`。
- 卡牌 `id` 统一前缀，避免和核心卡冲突。
- 先用 `DATA.getCards({ faction, type, search, limit, offset })` 做卡牌库/筛选 UI，不要一次渲染 400 个节点。
- 每套可玩卡组单独写 `decks`；不要依赖“卡池里有什么就自动全塞进去”。

完整架构说明见 [`docs/CARD_PACKS.md`](../../../../../docs/CARD_PACKS.md)。
