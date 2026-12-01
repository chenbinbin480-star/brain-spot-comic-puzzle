import { _decorator, Component, director, log } from 'cc';
const { ccclass } = _decorator;

export interface GameEvent {
    name: string;
    params?: Record<string, string | number | boolean>;
    ts?: number;
}

/**
 * 轻量埋点层。头部厂商靠数据反推关卡难度和广告位效率。
 * 预览期打日志，上线后接 TikTok 分析 SDK 或自建上报。
 */
@ccclass('Analytics')
export class Analytics extends Component {
    private static _instance: Analytics | null = null;
    public static get instance(): Analytics | null { return Analytics._instance; }

    private _queue: GameEvent[] = [];

    onLoad() {
        if (Analytics._instance && Analytics._instance !== this) {
            this.node.destroy();
            return;
        }
        Analytics._instance = this;
        director.addPersistRootNode(this.node);
    }

    public track(name: string, params?: Record<string, string | number | boolean>): void {
        const ev: GameEvent = { name, params, ts: Date.now() };
        this._queue.push(ev);
        log(`[Analytics] ${name}`, params ?? '');
        // 真机：批量上报到分析后台 / TikTok Events API
    }

    /** 关卡维度埋点：进入、卡关、提示、广告、通关、失败。 */
    public trackLevel(levelId: string, action: 'enter' | 'stuck' | 'hint' | 'ad' | 'pass' | 'fail' | 'sort' | 'hold', extra?: Record<string, string | number>): void {
        this.track(`level_${action}`, { level_id: levelId, ...extra });
    }

    public flush(): GameEvent[] {
        const out = this._queue.slice();
        this._queue.length = 0;
        return out;
    }
}
