import { _decorator, Component, Node, Label, director, sys } from 'cc';
import { AdManager } from './AdManager';
import { Analytics } from './Analytics';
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

        const ctrlNode = uiRoot.getChildByName('LevelController');
        this._levelController = ctrlNode?.getComponent(LevelController) ?? null;
        const labelNode = uiRoot.getChildByName('ModeLabel');
        this._modeLabel = labelNode?.getComponent(Label) ?? null;

        this._showModeSelect();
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
