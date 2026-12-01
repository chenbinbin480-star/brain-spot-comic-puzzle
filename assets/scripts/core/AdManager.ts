import { _decorator, Component, Node, director, sys, log, warn } from 'cc';
const { ccclass, property } = _decorator;

/**
 * 广告位定义 —— 对齐头部 IAA 产品「首日铺足 5+ 激励点位」的口径。
 * 每个 slot 都对应一个真实的玩家痛点，不做无脑弹窗。
 */
export enum AdSlot {
    HINT = 'ad_hint',              // 提示：卡关时高转化
    UNLOCK_LEVEL = 'ad_unlock',    // 解锁下一个模式/关卡
    EXTRA_TIME = 'ad_time',        // +180s 救场（头部数据转化率最高）
    REVIVE = 'ad_revive',          // 生命值耗尽复活
    DOUBLE_REWARD = 'ad_double',   // 通关奖励翻倍
    SKIP_LEVEL = 'ad_skip',        // 跳关
    DAILY_BONUS = 'ad_daily'       // 每日签到加倍
}

export interface AdResult {
    success: boolean;
    slot: AdSlot;
    reason?: string;
}

type AdCallback = (result: AdResult) => void;

/**
 * TikTok Minis 广告抽象层。
 * - 编辑器/浏览器预览：走 Mock，模拟 1.2s 广告，方便调试。
 * - 真机 TikTok Runtime：接 TikTok 小游戏广告 SDK（native ad）。
 * 上层游戏逻辑只依赖本类，切平台不用改玩法代码。
 */
@ccclass('AdManager')
export class AdManager extends Component {
    @property({ tooltip: '预览模式：true=模拟广告，false=接真实 SDK' })
    public mockMode: boolean = true;

    private static _instance: AdManager | null = null;
    public static get instance(): AdManager | null { return AdManager._instance; }

    private _isPlaying: boolean = false;
    private _dailyAdCount: number = 0;
    private _rewardedCallbacks: Map<AdSlot, AdCallback> = new Map();

    onLoad() {
        if (AdManager._instance && AdManager._instance !== this) {
            this.node.destroy();
            return;
        }
        AdManager._instance = this;
        director.addPersistRootNode(this.node);
        if (!this.mockMode && sys.isBrowser) {
            warn('[AdManager] 浏览器环境无法接 TikTok SDK，自动切回 Mock。');
            this.mockMode = true;
        }
    }

    /** 展示激励视频，看完发放奖励。头部产品把广告做成「进度的一部分」而非打断。 */
    public showRewarded(slot: AdSlot, onComplete: AdCallback): void {
        if (this._isPlaying) {
            onComplete({ success: false, slot, reason: 'another_ad_playing' });
            return;
        }
        this._isPlaying = true;
        this._dailyAdCount++;

        if (this.mockMode) {
            log(`[AdManager][MOCK] 播放激励视频: ${slot}`);
            setTimeout(() => {
                this._isPlaying = false;
                onComplete({ success: true, slot });
            }, 1200);
            return;
        }

        // 真机：调用 TikTok Minis 广告 SDK。接入时替换此处实现。
        // tt.showRewardedVideoAd({ adUnitId: AD_UNIT_IDS[slot], ... })
        this._rewardedCallbacks.set(slot, onComplete);
        this._callNativeRewarded(slot);
    }

    /** 插屏：关卡结算、模式切换时展示，控制频次避免劝退。 */
    public showInterstitial(trigger: 'level_complete' | 'mode_switch' | 'app_resume'): void {
        if (this.mockMode) {
            log(`[AdManager][MOCK] 插屏广告: ${trigger}`);
            return;
        }
        // tt.showInterstitialAd({ adUnitId: ..., ... })
    }

    public get dailyAdCount(): number { return this._dailyAdCount; }

    private _callNativeRewarded(slot: AdSlot): void {
        warn(`[AdManager] 真实 SDK 未接入，slot=${slot}。请在 build 环境替换 _callNativeRewarded。`);
        const cb = this._rewardedCallbacks.get(slot);
        this._rewardedCallbacks.delete(slot);
        this._isPlaying = false;
        if (cb) cb({ success: false, slot, reason: 'sdk_not_integrated' });
    }
}
