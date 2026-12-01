/**
 * 关卡与模式配置 —— 玩法基座：堆叠寻物 + 分类消除（Room Sort）。
 * 题材：美漫风吸血鬼古堡 / 西式微恐。美区本土化，不照搬国内。
 * 数据来源：Amochiroom Puzzle（连续6天美国游戏总榜#1）、不停找找找、指尖快消。
 */

export type PuzzleMode = 'sort' | 'spot' | 'rescue' | 'makeover';

/** 物品分类 —— 用美国家庭/万圣节常见物件，避免中国元素 */
export type ItemCategory =
    | 'pizza'      // 披萨盒
    | 'soda'       // 汽水罐（Blood Orange Soda）
    | 'comic'      // 漫画书
    | 'horror'     // 恐怖道具（曲棍球面具、木桩）
    | 'sport'      // 运动品（棒球棒、保龄球瓶）
    | 'cowboy'     // 西部牛仔帽
    | 'candy'      // 万圣节糖果
    | 'garlic';    // 大蒜（吸血鬼梗）

export interface SortItem {
    id: string;
    category: ItemCategory;
    /** 堆叠层级：0=顶层可拿，数字越大越靠下，必须先把上面的清掉 */
    layer: number;
    /** 归一化坐标 0~1，相对混乱场景图 */
    x: number;
    y: number;
    size: number;
    label: string;
}

export interface BinTarget {
    category: ItemCategory;
    label: string;
    /** 集齐多少个消除 */
    need: number;
}

export interface LevelConfig {
    id: string;
    mode: PuzzleMode;
    title: string;
    task: string;
    /** 混乱场景图（未整理） */
    sceneMessy: string;
    /** 整理后对比图（通关展示） */
    sceneTidy: string;
    timeLimit: number;
    /** 暂存槽容量，满了看广告扩容或复活 */
    slotCapacity: number;
    items: SortItem[];
    bins: BinTarget[];
    hint: string;
    winText: string;
}

/** 物品类别的显示信息（美区文案） */
export const CATEGORY_INFO: Record<ItemCategory, { label: string; color: string; emoji: string }> = {
    pizza: { label: 'PIZZA BOXES', color: '#E8523F', emoji: '🍕' },
    soda: { label: 'SODA CANS', color: '#D63447', emoji: '🥫' },
    comic: { label: 'COMIC BOOKS', color: '#3B82F6', emoji: '📚' },
    horror: { label: 'SCARY STUFF', color: '#8B5CF6', emoji: '🎭' },
    sport: { label: 'SPORT GEAR', color: '#F59E0B', emoji: '⚾' },
    cowboy: { label: 'COWBOY HATS', color: '#92400E', emoji: '🤠' },
    candy: { label: 'HALLOWEEN CANDY', color: '#EC4899', emoji: '🍬' },
    garlic: { label: 'GARLIC', color: '#A3A3A3', emoji: '🧄' },
};

export const MODES: { id: PuzzleMode; name: string; unlockAt: number }[] = [
    { id: 'sort', name: 'Tidy Up', unlockAt: 0 },
    { id: 'spot', name: 'Spot the Odd', unlockAt: 8 },
    { id: 'rescue', name: 'Save Them', unlockAt: 16 },
    { id: 'makeover', name: 'Glow Up', unlockAt: 24 },
];

/**
 * 第一关：Vampire's Messy Castle
 * 场景：吸血鬼古堡客厅被搞得一团糟，玩家要把物品分类归位。
 * 机制：只有顶层物品能点，不匹配的进暂存槽，槽满看广告扩容。
 */
export const LEVELS: LevelConfig[] = [
    {
        id: 'L1_castle_mess',
        mode: 'sort',
        title: "Vampire's Messy Castle",
        task: 'Sort the mess! Tap items to fill the bins. Only TOP items can be picked.',
        sceneMessy: 'art/castle-messy',
        sceneTidy: 'art/castle-tidy',
        timeLimit: 180,
        slotCapacity: 5,
        bins: [
            { category: 'pizza', label: 'PIZZA BOXES', need: 3 },
            { category: 'soda', label: 'SODA CANS', need: 3 },
            { category: 'comic', label: 'COMIC BOOKS', need: 2 },
            { category: 'horror', label: 'SCARY STUFF', need: 2 },
        ],
        items: [
            // 顶层（layer 0）——容易拿到
            { id: 'i1', category: 'pizza', layer: 0, x: 0.52, y: 0.62, size: 0.09, label: 'Pizza box' },
            { id: 'i2', category: 'soda', layer: 0, x: 0.44, y: 0.68, size: 0.05, label: 'Soda can' },
            { id: 'i3', category: 'comic', layer: 0, x: 0.58, y: 0.70, size: 0.07, label: 'Comic book' },
            { id: 'i4', category: 'horror', layer: 0, x: 0.68, y: 0.58, size: 0.08, label: 'Hockey mask' },
            { id: 'i5', category: 'soda', layer: 0, x: 0.40, y: 0.74, size: 0.05, label: 'Soda can' },
            // 第二层（layer 1）——要先清掉上面部分物品
            { id: 'i6', category: 'pizza', layer: 1, x: 0.50, y: 0.66, size: 0.09, label: 'Pizza box' },
            { id: 'i7', category: 'comic', layer: 1, x: 0.56, y: 0.64, size: 0.07, label: 'Comic book' },
            { id: 'i8', category: 'horror', layer: 1, x: 0.72, y: 0.62, size: 0.08, label: 'Wooden stake' },
            // 第三层（layer 2）——最里面
            { id: 'i9', category: 'pizza', layer: 2, x: 0.53, y: 0.69, size: 0.09, label: 'Pizza box' },
            { id: 'i10', category: 'soda', layer: 2, x: 0.46, y: 0.71, size: 0.05, label: 'Soda can' },
        ],
        hint: 'Tap the items on the couch and coffee table first. Clear the top layer!',
        winText: 'TA-DA! The vampire castle is spotless. Rent free again!',
    },
];

/** 按 id 取关卡 */
export function getLevel(id: string): LevelConfig | undefined {
    return LEVELS.find(l => l.id === id);
}
