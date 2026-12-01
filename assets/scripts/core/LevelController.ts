import { _decorator, Component, Node, Label, Sprite, UITransform, Vec3, Color, tween, resources, SpriteFrame, builtinResMgr } from 'cc';
import { LevelConfig, SortItem, BinTarget, ItemCategory, CATEGORY_INFO } from '../levels/LevelConfig';
import { AdManager, AdSlot } from './AdManager';
import { Analytics } from './Analytics';
import { AudioManager, Sfx } from './AudioManager';

const { ccclass, property } = _decorator;

/**
 * 收纳整理关卡控制器 —— 堆叠寻物 + 分类消除（Room Sort 玩法）。
 * 反馈层：点击音效 + 飞入动画 + 错误抖动 + 集齐弹跳 + 通关对比图缩放。
 * 音频遵守三端限制：首次交互解锁、8 通道池、短音效不依赖静音开关。
 */
@ccclass('LevelController')
export class LevelController extends Component {
    @property(Label) taskLabel: Label | null = null;
    @property(Label) timeLabel: Label | null = null;
    @property(Node) binLayer: Node | null = null;
    @property(Node) slotLayer: Node | null = null;
    @property(Node) itemLayer: Node | null = null;
    @property(Node) hintButton: Node | null = null;
    @property(Node) resultPanel: Node | null = null;
    @property(Node) beforeImage: Node | null = null;
    @property(Node) afterImage: Node | null = null;

    private _level: LevelConfig | null = null;
    private _timeLeft: number = 0;
    private _items: SortItem[] = [];
    private _bins: { target: BinTarget; count: number }[] = [];
    private _slots: (SortItem | null)[] = [];
    private _slotCapacity: number = 5;
    private _stuckTimer: number = 0;
    private _hintOffered: boolean = false;
    private _hintsUsed: number = 0;
    private _finished: boolean = false;
    private _animating: boolean = false;
    private _whiteFrame: SpriteFrame | null = null;
    private _justClearedCategory: ItemCategory | null = null;

    private _getWhiteFrame(): SpriteFrame | null {
        if (!this._whiteFrame) this._whiteFrame = builtinResMgr.get<SpriteFrame>('ui-sprite-frame') ?? null;
        return this._whiteFrame;
    }

    private _addColorSprite(node: Node, color: Color): void {
        const sprite = node.addComponent(Sprite);
        sprite.spriteFrame = this._getWhiteFrame();
        sprite.color = color;
    }

    public load(level: LevelConfig): void {
        this._level = level;
        this._timeLeft = level.timeLimit;
        this._items = level.items.map(i => ({ ...i }));
        this._bins = level.bins.map(b => ({ target: b, count: 0 }));
        this._slotCapacity = level.slotCapacity;
        this._slots = new Array(this._slotCapacity).fill(null);
        this._finished = false;
        this._animating = false;
        this._hintOffered = false;
        this._stuckTimer = 0;
        this._hintsUsed = 0;

        if (this.taskLabel) this.taskLabel.string = level.task;
        if (this.resultPanel) this.resultPanel.active = false;
        this._buildBins();
        this._buildSlots();
        this._buildItems();
        this._updateHUD();

        Analytics.instance?.trackLevel(level.id, 'enter', { mode: level.mode, items: this._items.length });
    }

    update(dt: number): void {
        if (this._finished || !this._level) return;
        this._timeLeft -= dt;
        if (this._timeLeft <= 0) {
            this._timeLeft = 0;
            this._onTimeUp();
            return;
        }
        this._stuckTimer += dt;
        if (this._stuckTimer > 10 && !this._hintOffered) {
            this._hintOffered = true;
            Analytics.instance?.trackLevel(this._level.id, 'stuck', { seconds: 10 });
            if (this.hintButton) this.hintButton.active = true;
        }
        this._updateHUD();
    }

    /** 点击物品：只有顶层可拿；解锁音频 → 飞入动画 → 数据结算 */
    public onItemTapped(itemId: string): void {
        if (this._finished || !this._level || this._animating) return;
        const item = this._items.find(i => i.id === itemId);
        if (!item) return;

        // 必须在真实用户手势回调里解锁，否则浏览器 / 微信静默拒绝音频
        AudioManager.instance?.unlock();
        AudioManager.instance?.play(Sfx.CLICK);

        const blocked = this._items.some(other =>
            other.id !== item.id && other.layer < item.layer &&
            Math.abs(other.x - item.x) < 0.12 && Math.abs(other.y - item.y) < 0.12
        );
        if (blocked) {
            AudioManager.instance?.play(Sfx.WRONG);
            if (this.taskLabel) this.taskLabel.string = 'Clear the items on top first!';
            this._shakeNode(this.itemLayer?.getChildByName(itemId));
            Analytics.instance?.trackLevel(this._level.id, 'fail', { reason: 'blocked', item: itemId });
            return;
        }

        const bin = this._bins.find(b => b.target.category === item.category && b.count < b.target.need);
        const emptyIdx = this._slots.findIndex(s => s === null);
        if (!bin && emptyIdx === -1) {
            AudioManager.instance?.play(Sfx.WRONG);
            this._shakeNode(this.slotLayer);
            this._onSlotsFull();
            return;
        }

        this._animating = true;
        this._stuckTimer = 0;
        const node = this.itemLayer?.getChildByName(itemId) ?? null;
        const targetNode = bin
            ? this.binLayer?.getChildByName(`bin_${item.category}`)
            : this.slotLayer?.getChildByName(`slot_${emptyIdx}`);
        const target = this._getLocalTarget(targetNode);

        AudioManager.instance?.play(bin ? Sfx.WHOOSH : Sfx.WRONG);
        if (node && target) {
            tween(node)
                .to(0.22, { position: target, scale: new Vec3(0.3, 0.3, 1) }, { easing: 'quadIn' })
                .call(() => this._applyTap(item, bin, emptyIdx))
                .start();
        } else {
            this._applyTap(item, bin, emptyIdx);
        }
    }

    /** 动画结束后真正结算数据 */
    private _applyTap(item: SortItem, bin: { target: BinTarget; count: number } | undefined, emptyIdx: number): void {
        if (bin) {
            bin.count++;
            AudioManager.instance?.play(Sfx.SORT);
            Analytics.instance?.trackLevel(this._level!.id, 'sort', { category: item.category });
            if (bin.count >= bin.target.need) this._onBinCleared(bin);
        } else if (emptyIdx >= 0) {
            this._slots[emptyIdx] = item;
            Analytics.instance?.trackLevel(this._level!.id, 'hold', { category: item.category });
        }

        this._items = this._items.filter(i => i.id !== item.id);
        this._buildItems();
        this._buildSlots();
        this._buildBins();
        // 弹跳必须在 rebuild 之后：_buildBins 会 removeAllChildren，之前 tween 的节点会被销毁
        if (this._justClearedCategory !== null) {
            this._bounceBin(this._justClearedCategory);
            this._justClearedCategory = null;
        }
        this._animating = false;

        if (this._items.length === 0 && this._bins.every(b => b.count >= b.target.need)) {
            this._onWin();
        } else {
            this._tryAutoRefill();
        }
    }

    /** 把目标节点的世界坐标转成 itemLayer 本地坐标（自动处理各层偏移） */
    private _getLocalTarget(target: Node | null | undefined): Vec3 | null {
        if (!target || !this.itemLayer) return null;
        const transform = this.itemLayer.getComponent(UITransform);
        if (!transform) return null;
        return transform.convertToNodeSpaceAR(target.getWorldPosition(new Vec3()));
    }

    /** 错误反馈：左右抖动 */
    private _shakeNode(node: Node | null | undefined): void {
        if (!node) return;
        const x = node.position.x;
        const y = node.position.y;
        tween(node)
            .to(0.05, { position: new Vec3(x + 12, y, 0) })
            .to(0.05, { position: new Vec3(x - 12, y, 0) })
            .to(0.05, { position: new Vec3(x, y, 0) })
            .start();
    }

    /** 收纳箱集齐 → 音效 + 弹跳（弹跳延后到 rebuild 之后，否则节点会被 removeAllChildren 删掉） */
    private _onBinCleared(bin: { target: BinTarget; count: number }): void {
        AudioManager.instance?.play(Sfx.BIN_CLEAR);
        this._justClearedCategory = bin.target.category;
        Analytics.instance?.trackLevel(this._level!.id, 'pass', { action: 'bin_cleared', category: bin.target.category });
        this._tryAutoRefill();
    }

    /** 在 _buildBins() 之后调用，对刚集齐的箱子做弹跳反馈 */
    private _bounceBin(category: ItemCategory): void {
        const node = this.binLayer?.getChildByName(`bin_${category}`);
        if (!node) return;
        tween(node)
            .to(0.12, { scale: new Vec3(1.25, 1.25, 1) })
            .to(0.14, { scale: new Vec3(1, 1, 1) })
            .start();
    }

    /** 暂存槽里若有当前需要的物品，自动入箱 */
    private _tryAutoRefill(): void {
        let changed = true;
        while (changed) {
            changed = false;
            for (let i = 0; i < this._slots.length; i++) {
                const item = this._slots[i];
                if (!item) continue;
                const bin = this._bins.find(b => b.target.category === item.category && b.count < b.target.need);
                if (bin) {
                    bin.count++;
                    this._slots[i] = null;
                    changed = true;
                    if (bin.count >= bin.target.need) this._onBinCleared(bin);
                }
            }
        }
        this._buildSlots();
        this._buildBins();

        if (this._items.length === 0 && this._slots.every(s => s === null)) this._onWin();
    }

    /** 暂存槽满 → 广告扩容 */
    private _onSlotsFull(): void {
        if (this.taskLabel) this.taskLabel.string = 'No space! Watch an ad for +2 slots.';
        AdManager.instance?.showRewarded(AdSlot.EXTRA_TIME, (res) => {
            if (!res.success) { this._onLose(); return; }
            this._slotCapacity += 2;
            this._slots.push(null, null);
            Analytics.instance?.trackLevel(this._level!.id, 'ad', { slot: 'expand_slots' });
            this._buildSlots();
        });
    }

    /** 提示：看广告后高亮线索 */
    public onHintClicked(): void {
        if (!this._level) return;
        AudioManager.instance?.unlock();
        AudioManager.instance?.play(Sfx.CLICK);
        AdManager.instance?.showRewarded(AdSlot.HINT, (res) => {
            if (!res.success) return;
            AudioManager.instance?.play(Sfx.HINT);
            this._hintsUsed++;
            Analytics.instance?.trackLevel(this._level!.id, 'hint', { via: 'ad' });
            if (this.taskLabel) this.taskLabel.string = this._level!.hint;
            if (this.hintButton) this.hintButton.active = false;
        });
    }

    /** 时间到 → +180s 救场 */
    private _onTimeUp(): void {
        AdManager.instance?.showRewarded(AdSlot.EXTRA_TIME, (res) => {
            if (res.success) {
                this._timeLeft = 180;
                AudioManager.instance?.play(Sfx.HINT);
                Analytics.instance?.trackLevel(this._level!.id, 'ad', { slot: AdSlot.EXTRA_TIME });
            } else {
                this._onLose();
            }
        });
    }

    /** 通关 → 乱→整洁对比图 + 缩放入场 */
    private _onWin(): void {
        if (this._finished) return;
        this._finished = true;
        if (!this._level) return;
        AudioManager.instance?.play(Sfx.WIN);
        Analytics.instance?.trackLevel(this._level.id, 'pass', { hints: this._hintsUsed, time_left: Math.round(this._timeLeft) });
        if (this.taskLabel) this.taskLabel.string = this._level.winText;

        if (this.beforeImage) this._loadSprite(this.beforeImage, this._level.sceneMessy);
        if (this.afterImage) this._loadSprite(this.afterImage, this._level.sceneTidy);
        if (this.resultPanel) {
            this.resultPanel.active = true;
            this.resultPanel.setScale(0.8, 0.8, 1);
            tween(this.resultPanel)
                .to(0.35, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })
                .start();
        }
        AdManager.instance?.showInterstitial('level_complete');
    }

    private _onLose(): void {
        this._finished = true;
        AudioManager.instance?.play(Sfx.WRONG);
        if (this._level) Analytics.instance?.trackLevel(this._level.id, 'fail', { reason: 'slots_full_or_timeout' });
        if (this.taskLabel) this.taskLabel.string = 'Messy again! Try sorting smarter.';
    }

    private _loadSprite(node: Node, path: string): void {
        resources.load(path + '/spriteFrame', SpriteFrame, (err, sf) => {
            if (!err && sf) {
                const sprite = node.getComponent(Sprite);
                if (sprite) sprite.spriteFrame = sf;
            }
        });
    }

    private _buildBins(): void {
        if (!this.binLayer) return;
        this.binLayer.removeAllChildren();
        let x = -240;
        for (const b of this._bins) {
            const info = CATEGORY_INFO[b.target.category];
            const node = new Node(`bin_${b.target.category}`);
            node.addComponent(UITransform).setContentSize(110, 100);
            this._addColorSprite(node, Color.fromHEX(new Color(), info.color));
            const label = node.addComponent(Label);
            label.string = `${info.label}\n${b.count}/${b.target.need}`;
            label.fontSize = 16;
            label.color = new Color(255, 255, 255, 255);
            node.setPosition(x, 0, 0);
            this.binLayer.addChild(node);
            x += 160;
        }
    }

    private _buildSlots(): void {
        if (!this.slotLayer) return;
        this.slotLayer.removeAllChildren();
        let x = -((this._slotCapacity - 1) * 62) / 2;
        for (let i = 0; i < this._slotCapacity; i++) {
            const node = new Node(`slot_${i}`);
            node.addComponent(UITransform).setContentSize(56, 56);
            const item = this._slots[i];
            this._addColorSprite(node, item
                ? Color.fromHEX(new Color(), CATEGORY_INFO[item.category].color)
                : new Color(70, 70, 80, 200));
            node.setPosition(x, 0, 0);
            this.slotLayer.addChild(node);
            x += 62;
        }
    }

    private _buildItems(): void {
        if (!this.itemLayer) return;
        this.itemLayer.removeAllChildren();
        for (const item of this._items) {
            const node = new Node(item.id);
            node.addComponent(UITransform).setContentSize(60, 60);
            this._addColorSprite(node, Color.fromHEX(new Color(), CATEGORY_INFO[item.category].color));
            node.setPosition(item.x * 600 - 300, 200 - item.y * 400, 0);
            node.on(Node.EventType.TOUCH_END, () => this.onItemTapped(item.id), this);
            this.itemLayer.addChild(node);
        }
    }

    private _updateHUD(): void {
        if (this.timeLabel) this.timeLabel.string = `${Math.ceil(this._timeLeft)}s`;
    }
}
