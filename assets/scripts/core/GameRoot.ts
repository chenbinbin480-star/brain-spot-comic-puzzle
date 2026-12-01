import { _decorator, Component, Node, Label, director, Sprite, SpriteFrame, UITransform, Color, resources } from 'cc';
import { AdManager } from './AdManager';
import { Analytics } from './Analytics';
import { AudioManager } from './AudioManager';
import { LevelController } from './LevelController';
import { LEVELS, MODES, LevelConfig, PuzzleMode } from '../levels/LevelConfig';

const { ccclass } = _decorator;

/**
 * 游戏入口 —— 模式选择 → 关卡 → 结算。
 * 多模式聚合结构对齐头部产品：完成一定关卡数解锁新模式。
 */
@ccclass('GameRoot')
export class GameRoot extends Component {
    private _levelController: LevelController | null = null;
    private _modeLabel: Label | null = null;
    private _completedLevels: number = 0;

    onLoad() {
        // 所有节点都挂在 Canvas 下（UI 渲染 + 触摸事件的必要条件）。
        // 不要挂到 Scene 根节点：那里没有 UITransform，Sprite 不渲染也收不到点击。
        const uiRoot = this.node.parent ?? director.getScene()!;

        // 挂常驻单例节点
        if (!AdManager.instance) {
            const adNode = new Node('AdManager');
            adNode.addComponent(AdManager);
            uiRoot.addChild(adNode);
        }
        if (!Analytics.instance) {
            const anNode = new Node('Analytics');
            anNode.addComponent(Analytics);
            uiRoot.addChild(anNode);
        }
        if (!AudioManager.instance) {
            const audioNode = new Node('AudioManager');
            audioNode.addComponent(AudioManager);
            uiRoot.addChild(audioNode);
        }

        // 角色吉祥物：哥特少女（原创 Wednesday 气质），常驻左下角旁观收纳
        this._addMascot(uiRoot);
        // 背景：古堡混乱场景图（避免黑底）
        this._setupBackground(uiRoot);

        const ctrlNode = uiRoot.getChildByName('LevelController');
        this._levelController = ctrlNode?.getComponent(LevelController) ?? null;
        const labelNode = uiRoot.getChildByName('ModeLabel');
        this._modeLabel = labelNode?.getComponent(Label) ?? null;

        this._showModeSelect();
    }

    /** 常驻角色立绘：原创哥特少女，放在 Canvas 左下角，不拦截触摸 */
    private _addMascot(uiRoot: Node): void {
        if (uiRoot.getChildByName('Mascot')) return;
        const node = new Node('Mascot');
        node.addComponent(UITransform).setContentSize(150, 215);
        node.setPosition(-290, -180, 0);
        const sprite = node.addComponent(Sprite);
        sprite.color = new Color(255, 255, 255, 210);
        resources.load('art/wednesday-goth/spriteFrame', SpriteFrame, (err, sf) => {
            if (!err && sf) sprite.spriteFrame = sf;
        });
        uiRoot.addChild(node);
    }

    /** 给场景里的 Background 节点加载古堡图，避免黑底 */
    private _setupBackground(uiRoot: Node): void {
        const bg = uiRoot.getChildByName('Background');
        if (!bg) return;
        const sprite = bg.getComponent(Sprite);
        if (!sprite) return;
        resources.load('art/castle-messy/spriteFrame', SpriteFrame, (err, sf) => {
            if (!err && sf) sprite.spriteFrame = sf;
        });
    }

    /** 模式选择界面：头部产品的「多模式聚合 + 逐级解锁」 */
    private _showModeSelect(): void {
        const unlocked = MODES.filter(m => m.unlockAt <= this._completedLevels);
        const names = unlocked.map(m => `${m.name}${m.unlockAt > 0 ? '' : ''}`).join('  |  ');
        if (this._modeLabel) this._modeLabel.string = `MODES: ${names}`;

        // 默认进入第一关（真机替换为模式选择 UI）
        this.startLevel(LEVELS[0]);
    }

    public startLevel(level: LevelConfig): void {
        this._levelController?.load(level);
    }

    /** 通关回调：累加计数，解锁新模式 */
    public onLevelComplete(): void {
        this._completedLevels++;
        const newlyUnlocked = MODES.filter(m => m.unlockAt === this._completedLevels);
        for (const mode of newlyUnlocked) {
            Analytics.instance?.track('mode_unlocked', { mode: mode.id as string });
        }
        this._showModeSelect();
    }
}
