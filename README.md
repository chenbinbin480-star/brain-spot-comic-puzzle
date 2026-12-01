# Vampire Castle Tidy Up

美区 TikTok 收纳整理 IAA 小游戏。Cocos Creator 3.8.7 工程。

> 玩法基座：堆叠寻物 + 分类消除 + 找茬（Room Sort），题材：美漫风吸血鬼古堡 / 西式微恐。
> 按《Amochiroom Puzzle》（美国游戏总榜 #1）等头部产品拆解设计，完全美区本土化。

## 玩法

混乱的吸血鬼古堡客厅，按收纳箱标签分类整理物品：
- 只有**顶层无遮挡**的物品能点击
- 匹配的入箱，不匹配的进暂存槽
- 箱子集齐即消除，露出下层
- 暂存槽满 → 看广告扩容
- 全部归位 → 展示「乱→整洁」对比图（核心爽点）

美区物件：披萨盒、Blood Orange 汽水、漫画书、曲棍球面具、牛仔帽、保龄球瓶、万圣节糖果、大蒜。
角色：燕尾服吸血鬼、双马尾吸血鬼少女、绿色僵尸管家。

## 美术资产
`assets/resources/art/` 下有两张 AI 生成图：
- `castle-messy.png` — 混乱场景（游戏主图）
- `castle-tidy.png` — 整理后（通关对比 / 买量素材）

## 工程结构

```
assets/
  scripts/
    core/
      AdManager.ts       广告抽象层（7 个激励点位，预览走 Mock）
      Analytics.ts       数据埋点（关卡进入/卡关/提示/广告/通关）
      LevelController.ts 收纳关卡逻辑（堆叠判定、分类消除、暂存槽、对比图）
      GameRoot.ts        入口（多模式聚合 + 逐级解锁）
    levels/
      LevelConfig.ts     数据驱动关卡配置（物品层级/分类/收纳箱）
  scenes/                （需在编辑器中挂载脚本节点）
  resources/art/         美漫场景图（占位，待生成）
settings/v2/packages/    项目设置
GDD.md                   完整设计文档与头部产品拆解
```

## 类型检查

```bash
npm install
npm run typecheck
```

已通过 TypeScript 类型检查。

## 打开工程

1. 安装 Cocos Creator 3.8.7（https://www.cocos.com/creator-download）
2. 编辑器 → 打开项目 → 选择本目录
3. 新建主场景，创建节点并挂载脚本：
   - 根节点挂 `GameRoot`
   - 子节点 `LevelController` 挂 `LevelController`，绑定 UI 引用
   - `AdManager` 与 `Analytics` 由 GameRoot 在 onLoad 时自动创建
4. 预览即可看到第一关逻辑

## 发布 TikTok Minis

- 引擎适配：Cocos Creator 3.8 已支持一键发布 TikTok 小游戏
- 包体限制：项目源文件 ≤ 30MB，主包 ≤ 4MB
- 强制 SDK：TikTok 登录、侧边栏、桌面快捷方式
- 调试工具：TTMG CLI，测试账号需匹配目标地区
- 美区资质：企业主体 + TPRM/USDS 审查（15–30 工作日）

详见 GDD.md「技术路线」与「上架现实提醒」。

## 素材与合规

- 美术：美漫风（粗黑线、平涂亮色、夸张表情），定位 13+，避免 COPPA 儿童向判定
- 买量素材：游戏录屏 + 魔性解说，前 3 秒抛题面
