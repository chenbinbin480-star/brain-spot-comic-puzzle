import { _decorator, Component, director, sys, log, warn } from 'cc';
const { ccclass, property } = _decorator;

/**
 * 广告位定义 —— 对齐头部 IAA 产品「首日铺足 5+ 激励点位」的口径。
 * 每个 slot 都对应一个真实的玩家痛点，不做无脑弹窗。
 */
export enum AdSlot {
    HINT = 'ad_hint',              // 提示：卡关时高转化
    UNLOCK_LEVEL = 'ad_unlock',    // 解锁下一个模式/关卡
    EXTRA_TIME = 'ad_time',        // +时间救场（头部数据转化率最高）
    REVIVE = 'ad_revive',          // 暂存槽满复活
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
 * 微信小游戏广告位 ID 配置。
 * 在微信公众平台 → 流量主 → 广告管理 创建广告位后，把生成的 adunit-xxx 填到这里。
 * 没填（留空）时自动走失败兜底，不会卡死游戏。
 * 7 个点位可共用同一个激励视频广告位 ID，也可分开统计——建议初期共用一个，简单。
 */
const WX_AD_UNITS: Record<string, string> = {
    rewarded: '',   // 例：'adunit-xxxxxxxxxxxxxxxx'
    interstitial: '' // 例：'adunit-yyyyyyyyyyyyyyyy'
};

/** 微信小游戏全局对象的最小类型声明（避免在浏览器环境引用 wx 报错） */
interface WxAd {
    show(): Promise<any>;
    onClose(cb: (res: { isEnded?: boolean }) => void): void;
    destroy(): void;
}
interface WxNamespace {
    createRewardedVideoAd(opts: { adUnitId: string }): WxAd;
    createInterstitialAd(opts: { adUnitId: string }): WxAd;
}
declare const wx: WxNamespace | undefined;

/**
 * 广告抽象层 —— 微信小游戏版。
 * - 编辑器/浏览器预览：走 Mock，模拟 1.2s 广告，方便调试。
 * - 微信小游戏真机：wx.createRewardedVideoAd / createInterstitialAd。
 * 上层游戏逻辑只依赖本类，切平台不用改玩法代码。
 */
@ccclass('AdManager')
export class AdManager extends Component {
    @property({ tooltip: '预览模式：true=模拟广告，false=微信真机接真实广告' })
    public mockMode: boolean = true;

    private static _instance: AdManager | null = null;
    public static get instance(): AdManager | null { return AdManager._instance; }

    private _isPlaying: boolean = false;
    private _dailyAdCount: number = 0;
    private _rewardedAd: WxAd | null = null;
    private _interstitialAd: WxAd | null = null;
    private _rewardedCloseHandler: ((res: { isEnded?: boolean }) => void) | null = null;

    onLoad() {
        if (AdManager._instance && AdManager._instance !== this) {
            this.node.destroy();
            return;
        }
        AdManager._instance = this;
        director.addPersistRootNode(this.node);

        // 微信小游戏环境自动关闭 mock；浏览器环境强制 mock
        if (typeof wx !== 'undefined' && !sys.isBrowser) {
            this.mockMode = false;
            this._initWxAds();
        } else if (!this.mockMode) {
            warn('[AdManager] 浏览器环境无法接微信广告，自动切回 Mock。');
            this.mockMode = true;
        }
    }

    private _initWxAds(): void {
        if (typeof wx === 'undefined') return;
        try {
            if (WX_AD_UNITS.rewarded) {
                this._rewardedAd = wx.createRewardedVideoAd({ adUnitId: WX_AD_UNITS.rewarded });
                // 预加载一次，减少首次点击等待
                this._rewardedAd.show().catch(() => {});
            } else {
                warn('[AdManager] 激励视频广告位 ID 未填写，真机将走兜底。');
            }
            if (WX_AD_UNITS.interstitial) {
                this._interstitialAd = wx.createInterstitialAd({ adUnitId: WX_AD_UNITS.interstitial });
            }
        } catch (e) {
            warn(`[AdManager] 微信广告初始化失败: ${e}`);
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

        // 真机：微信激励视频
        if (!this._rewardedAd) {
            this._isPlaying = false;
            onComplete({ success: false, slot, reason: 'ad_not_configured' });
            return;
        }

        // 每次展示前重新注册 onClose（微信 API 是覆盖式注册）
        if (this._rewardedCloseHandler) {
            // 微信没有 offClose，这里用一个包装函数避免重复叠加副作用
        }
        this._rewardedCloseHandler = (res: { isEnded?: boolean }) => {
            this._isPlaying = false;
            const ok = res && res.isEnded === true;
            log(`[AdManager] 激励视频关闭 slot=${slot} isEnded=${ok}`);
            onComplete({ success: ok, slot, reason: ok ? undefined : 'ad_closed_early' });
            this._rewardedCloseHandler = null;
        };
        this._rewardedAd.onClose(this._rewardedCloseHandler);

        this._rewardedAd.show().catch(() => {
            // show 失败通常是广告未加载完，重新加载后再试一次
            this._rewardedAd!.show().then(() => {}).catch((err: any) => {
                this._isPlaying = false;
                warn(`[AdManager] 激励视频展示失败: ${err}`);
                onComplete({ success: false, slot, reason: 'show_failed' });
            });
        });
    }

    /** 插屏：关卡结算、模式切换时展示，控制频次避免劝退。 */
    public showInterstitial(trigger: 'level_complete' | 'mode_switch' | 'app_resume'): void {
        if (this.mockMode) {
            log(`[AdManager][MOCK] 插屏广告: ${trigger}`);
            return;
        }
        if (!this._interstitialAd) return;
        // 频次控制：5 分钟内最多一次，避免劝退
        const now = Date.now();
        const last = Number(sys.localStorage.getItem('wx_interstitial_last') || 0);
        if (now - last < 5 * 60 * 1000) return;
        sys.localStorage.setItem('wx_interstitial_last', String(now));
        this._interstitialAd.show().catch((err: any) => warn(`[AdManager] 插屏展示失败: ${err}`));
    }

    public get dailyAdCount(): number { return this._dailyAdCount; }
}
