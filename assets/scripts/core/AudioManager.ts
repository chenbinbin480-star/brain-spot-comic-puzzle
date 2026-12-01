import { AudioClip, AudioSource, Component, Node, resources, _decorator } from 'cc';

const { ccclass } = _decorator;

/** 音效名 → resources/audio 下的文件名（全英文，避开微信中文路径构建失败） */
export enum Sfx {
    CLICK = 'click',
    SORT = 'sort',
    WRONG = 'wrong',
    BIN_CLEAR = 'bin',
    WIN = 'win',
    HINT = 'hint',
    WHOOSH = 'whoosh',
}

/**
 * 音效管理器 —— 提前规避三端音频坑：
 * 1. 自动播放策略：首次真实用户点击前不播放，首次点击时 unlock()
 * 2. 微信音频通道上限仅 10~16：用 8 个 AudioSource 轮询，绝不无限叠加
 * 3. iOS 静音开关：只做短音效不依赖 BGM，静音时不影响玩法反馈
 * 4. 微信端 volume 部分机型不生效：靠音效本身音量设计，不靠代码音量
 */
@ccclass('AudioManager')
export class AudioManager extends Component {
    private static _instance: AudioManager | null = null;
    public static get instance(): AudioManager | null { return AudioManager._instance; }

    private _pool: AudioSource[] = [];
    private _poolIdx: number = 0;
    private _clips: Map<string, AudioClip> = new Map();
    private _unlocked: boolean = false;
    private _pending: string[] = [];

    onLoad() {
        if (AudioManager._instance && AudioManager._instance !== this) {
            this.node.destroy();
            return;
        }
        AudioManager._instance = this;

        // 8 通道音效池（微信上限更低，保守设 8）
        for (let i = 0; i < 8; i++) {
            const n = new Node(`sfx_${i}`);
            this.node.addChild(n);
            this._pool.push(n.addComponent(AudioSource));
        }

        // 预加载全部音效，避免首次点击时才加载造成延迟
        const names = Object.values(Sfx);
        for (const name of names) {
            resources.load(`audio/${name}`, AudioClip, (err, clip) => {
                if (!err && clip) {
                    this._clips.set(name, clip);
                    // 解锁前排队的音效（用户已点击但资源还没加载完）
                    const idx = this._pending.indexOf(name);
                    if (idx >= 0) {
                        this._pending.splice(idx, 1);
                        this._playNow(name);
                    }
                }
            });
        }
    }

    /** 必须在真实用户交互回调里调用（TOUCH_END / mouse down），否则浏览器与微信会静默拒绝播放 */
    public unlock(): void {
        if (this._unlocked) return;
        this._unlocked = true;
        // 播一个极短的静音效果占位，真正解锁 AudioContext
        const first = this._pool[0];
        if (first) {
            const clip = this._clips.get(Sfx.CLICK);
            if (clip) {
                first.clip = clip;
                first.volume = 0;
                first.play();
            }
        }
    }

    /** 播放音效。未解锁时静默丢弃，不排队堆积（避免解锁瞬间一堆音效一起响） */
    public play(name: Sfx): void {
        if (!this._unlocked) return;
        if (!this._clips.has(name)) {
            if (this._pending.indexOf(name) < 0) this._pending.push(name);
            return;
        }
        this._playNow(name);
    }

    private _playNow(name: string): void {
        const clip = this._clips.get(name);
        if (!clip || this._pool.length === 0) return;
        const src = this._pool[this._poolIdx % this._pool.length];
        this._poolIdx++;
        src.stop();
        src.clip = clip;
        src.volume = 0.85;
        src.play();
    }

    onDestroy() {
        if (AudioManager._instance === this) AudioManager._instance = null;
    }
}
