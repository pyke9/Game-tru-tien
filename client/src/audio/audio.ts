import { place, type Listener } from './spatial';
import { MAX_VOICES, pickVoiceToSteal, skillVolume, THREAT_PRIORITY } from './voices';

/**
 * Âm thanh tổng hợp hoàn toàn bằng Web Audio (không file âm thanh ngoài):
 * - Nhạc nền sinh ngẫu nhiên theo âm giai ngũ cung: nền pad + đàn gảy (Karplus–Strong) + sáo; khi giao chiến thêm lớp trống.
 * - Hiệu ứng: vung vũ khí, trúng đòn, bạo kích, phép, hồi máu, lên cấp, nhặt đồ, giao diện; âm sắc kỹ năng theo môn phái.
 * Âm lượng (tổng / nhạc / hiệu ứng, tắt tiếng) lưu ở localStorage `vtl.audio`.
 * Trình duyệt chỉ cho phát sau thao tác đầu tiên của người chơi: AudioContext được mở ở lần click / phím đầu.
 */

export interface AudioSettings {
  master: number;
  music: number;
  sfx: number;
  muted: boolean;
}

/** Skill phase cue name. Definitions may use skill-specific string identifiers. */
export type SoundCueId = string;

export type CueWhen = number | { relative: number } | { absolute: number };

export interface CueOptions {
  vol: number;
  pan: number;
  /** 0..1, độ lệch về sau lưng; càng lớn tiếng càng đục. */
  behind?: number;
  /** 0 và 1 (người khác, đồng đội) đi qua kênh nhỏ lại khi có tiếng báo đòn. */
  priority: 0 | 1 | 2 | 3 | 4;
  /** A number is an absolute AudioContext time; object forms make the clock explicit. */
  when?: CueWhen;
  /** Tự dựng âm thay cho bảng âm theo tên. */
  build?(t: number, out: AudioNode): AudioScheduledSourceNode[];
}

export interface VoiceHandle {
  readonly id: SoundCueId;
  readonly stopped: boolean;
  fade(to: number, duration: number): void;
  stop(fadeSeconds?: number): void;
}

interface VoiceState {
  id: SoundCueId;
  priority: number;
  startedAt: number;
  gain: GainNode;
  sources: Set<AudioScheduledSourceNode>;
  handle: VoiceHandle;
  stopped: boolean;
}

const KEY = 'vtl.audio';
const DEFAULTS: AudioSettings = { master: 0.8, music: 0.45, sfx: 0.8, muted: false };

export interface PlayOptions {
  /** Chỗ phát tiếng; bỏ trống là tiếng giao diện, ở giữa. */
  at?: { x: number; z: number };
  /** Việc của người khác: nhỏ hơn, nhường tiếng báo đòn và không chặn tiếng của mình. */
  other?: boolean;
}

/** Kiểu tiếng báo đòn: lao thẳng hay nổ vùng. */
export type ThreatKind = 'dash' | 'zone';

export type Sfx =
  | 'swing'
  | 'hit'
  | 'anvil'
  | 'crit'
  | 'magic'
  | 'heal'
  | 'levelup'
  | 'loot'
  | 'click'
  | 'open'
  | 'close'
  | 'error'
  | 'death'
  | 'quest'
  | 'step'
  | 'whiff'
  | 'block'
  | 'glowUp'
  | 'thunder'
  | 'thunderBig'
  | 'gather'
  | 'ascend';

/** Âm sắc kỹ năng theo môn phái. */
export type SkillTone = 'sword' | 'gong' | 'talisman' | 'zither' | 'ghost' | 'blade';
export const SECT_TONE: Record<string, SkillTone> = {
  lang_tieu: 'sword',
  huyen_nham: 'gong',
  thien_co: 'talisman',
  bich_thuy: 'zither',
  u_minh: 'ghost',
  huyet_anh: 'blade',
};

/** Âm giai ngũ cung (cung, thương, giốc, chủy, vũ) theo bán cung tính từ nốt gốc. */
const PENTA = [0, 2, 4, 7, 9];
const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

export class AudioEngine {
  settings: AudioSettings;
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private musicBus!: GainNode;
  private sfxBus!: GainNode;
  /** Tiếng của người khác, tự nhỏ lại trong lúc có báo đòn. */
  private crowdBus!: GainNode;
  private duckUntil = 0;
  private ear: Listener = { x: 0, z: 0, yaw: 0 };
  private reverb!: ConvolverNode;
  private noiseBuf!: AudioBuffer;
  private musicOn = false;
  private musicTimer: number | null = null;
  private combat = 0;
  private combatTarget = 0;
  private drumGain!: GainNode;
  private padNodes: OscillatorNode[] = [];
  private root = 50; // D3
  private lastPlay = new Map<string, number>();
  private pluckCache = new Map<string, AudioBuffer>();
  private voices: VoiceState[] = [];
  private rainSource: AudioBufferSourceNode | null = null;
  private rainGain: GainNode | null = null;
  private fallSource: AudioBufferSourceNode | null = null;
  private fallGain: GainNode | null = null;

  constructor() {
    this.settings = { ...DEFAULTS, ...this.load() };
    const unlock = () => {
      this.ensure();
      if (this.ctx?.state === 'running') {
        window.removeEventListener('pointerdown', unlock);
        window.removeEventListener('keydown', unlock);
      }
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
  }

  private load(): Partial<AudioSettings> {
    try {
      return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<AudioSettings>;
    } catch {
      return {};
    }
  }

  save(): void {
    localStorage.setItem(KEY, JSON.stringify(this.settings));
    this.applyVolumes();
  }

  get ready(): boolean {
    return this.ctx?.state === 'running';
  }

  get voiceCount(): number {
    return this.voices.length;
  }

  /** Âm mưa liên tục trên SFX bus; gain thay đổi mượt, dưới mái giảm còn 20%. */
  setRain(intensity: number, sheltered = false): void {
    const target = Math.max(0, Math.min(1, intensity)) * (sheltered ? 0.2 : 1) * 0.28;
    if (target <= 0 && !this.ctx) return;
    const ctx = this.ensure();
    if (!ctx) return;
    if (!this.rainSource || !this.rainGain) {
      const source = ctx.createBufferSource();
      source.buffer = this.noiseBuf;
      source.loop = true;
      const high = ctx.createBiquadFilter();
      high.type = 'highpass';
      high.frequency.value = 900;
      const low = ctx.createBiquadFilter();
      low.type = 'lowpass';
      low.frequency.value = 7000;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(high).connect(low).connect(gain).connect(this.sfxBus);
      source.start();
      this.rainSource = source;
      this.rainGain = gain;
    }
    this.rainGain.gain.setTargetAtTime(target, ctx.currentTime, 0.35);
  }

  /** Tiếng thác: nhiễu lọc dải thấp, gain theo khoảng cách (0..1 từ `waterfallGain`). */
  setWaterfall(amount: number): void {
    const target = Math.max(0, Math.min(1, Number.isFinite(amount) ? amount : 0)) * 0.5;
    if (target <= 0 && !this.ctx) return;
    const ctx = this.ensure();
    if (!ctx) return;
    if (!this.fallSource || !this.fallGain) {
      const source = ctx.createBufferSource();
      source.buffer = this.noiseBuf;
      source.loop = true;
      // Nhiễu dải thấp: lọc thông thấp + dải thông hẹp tạo tiếng ầm đục của nước đổ.
      const low = ctx.createBiquadFilter();
      low.type = 'lowpass';
      low.frequency.value = 520;
      low.Q.value = 0.7;
      const band = ctx.createBiquadFilter();
      band.type = 'peaking';
      band.frequency.value = 180;
      band.Q.value = 0.9;
      band.gain.value = 6;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(low).connect(band).connect(gain).connect(this.sfxBus);
      source.start();
      this.fallSource = source;
      this.fallGain = gain;
    }
    this.fallGain.gain.setTargetAtTime(target, ctx.currentTime, 0.25);
  }

  /** Tạo AudioContext (lần đầu có thao tác người dùng) và đồ thị trộn: sfx/nhạc → master (+ vang). */
  private ensure(): AudioContext | null {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return this.ctx;
    }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    this.master.connect(comp).connect(ctx.destination);
    this.musicBus = ctx.createGain();
    this.sfxBus = ctx.createGain();
    this.musicBus.connect(this.master);
    this.sfxBus.connect(this.master);
    this.crowdBus = ctx.createGain();
    this.crowdBus.connect(this.sfxBus);
    // Vang (reverb) dựng từ nhiễu tắt dần: hợp với không khí núi non
    this.reverb = ctx.createConvolver();
    const len = ctx.sampleRate * 2.8;
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
    }
    this.reverb.buffer = ir;
    const wet = ctx.createGain();
    wet.gain.value = 0.32;
    this.reverb.connect(wet).connect(this.master);
    this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const nd = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.drumGain = ctx.createGain();
    this.drumGain.gain.value = 0;
    this.drumGain.connect(this.musicBus);
    this.applyVolumes();
    if (this.musicOn) this.startMusicNodes();
    return ctx;
  }

  private applyVolumes(): void {
    if (!this.ctx) return;
    const s = this.settings;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(s.muted ? 0 : s.master, t, 0.05);
    this.musicBus.gain.setTargetAtTime(s.music * 0.5, t, 0.1);
    this.sfxBus.gain.setTargetAtTime(s.sfx, t, 0.05);
  }

  // ======================= Khối dựng âm =======================

  /** Nguồn nhiễu trắng phát từ thời điểm `t` trong `dur` giây. */
  private noise(dur: number, t: number): AudioBufferSourceNode {
    const src = this.ctx!.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    src.loopEnd = 1;
    src.start(Math.max(t, this.ctx!.currentTime), Math.random() * 0.5, dur + 0.05);
    return src;
  }

  /** Bao hình biên độ: tấn công nhanh rồi tắt dần theo hàm mũ. */
  private env(g: GainNode, t: number, peak: number, attack: number, decay: number): void {
    g.gain.value = 0.0001; // im lặng tới thời điểm hẹn
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  private tone(freq: number, type: OscillatorType, t: number, peak: number, attack: number, decay: number, out: AudioNode, glideTo?: number, wet = 0): OscillatorNode {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + attack + decay);
    const g = ctx.createGain();
    this.env(g, t, peak, attack, decay);
    o.connect(g).connect(out);
    if (wet > 0) {
      const w = ctx.createGain();
      w.gain.value = wet;
      g.connect(w).connect(this.reverb);
    }
    o.start(t);
    o.stop(t + attack + decay + 0.05);
    return o;
  }

  private burstNoise(t: number, dur: number, peak: number, filter: BiquadFilterType, f0: number, f1: number, q: number, out: AudioNode, wet = 0): AudioBufferSourceNode {
    const ctx = this.ctx!;
    const src = this.noise(dur, t);
    const bp = ctx.createBiquadFilter();
    bp.type = filter;
    bp.Q.value = q;
    bp.frequency.setValueAtTime(f0, t);
    bp.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain();
    this.env(g, t, peak, Math.min(0.02, dur * 0.2), dur);
    src.connect(bp).connect(g).connect(out);
    if (wet > 0) {
      const w = ctx.createGain();
      w.gain.value = wet;
      g.connect(w).connect(this.reverb);
    }
    return src;
  }

  /**
   * Dây gảy Karplus–Strong (đàn tranh / cổ cầm). Sóng được tính sẵn bằng JS rồi lưu cache theo cao độ:
   * không dùng DelayNode trong vòng phản hồi vì Chrome ép độ trễ vòng ≥ 128 mẫu (nốt cao bị lệch giọng).
   */
  private pluck(freq: number, t: number, peak: number, out: AudioNode, decay = 2.2): AudioBufferSourceNode {
    const ctx = this.ctx!;
    const key = `${Math.round(freq * 10)}:${decay}`;
    let buf = this.pluckCache.get(key);
    if (!buf) {
      const sr = ctx.sampleRate;
      const n = Math.max(2, Math.round(sr / freq));
      const len = Math.floor(sr * decay * 1.1);
      buf = ctx.createBuffer(1, len, sr);
      const d = buf.getChannelData(0);
      const ring = new Float32Array(n);
      for (let k = 0; k < n; k++) ring[k] = Math.random() * 2 - 1;
      // Hệ số tắt mỗi vòng để giảm 60 dB sau `decay` giây
      const g = Math.pow(0.001, n / sr / decay);
      let idx = 0;
      for (let k = 0; k < len; k++) {
        const nx = (idx + 1) % n;
        const y = 0.5 * (ring[idx] + ring[nx]) * g;
        d[k] = ring[idx];
        ring[idx] = y;
        idx = nx;
      }
      this.pluckCache.set(key, buf);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = 1 + (Math.random() - 0.5) * 0.004;
    const g = ctx.createGain();
    g.gain.value = peak * 0.6;
    src.connect(g).connect(out);
    const w = ctx.createGain();
    w.gain.value = 0.35;
    g.connect(w).connect(this.reverb);
    src.start(Math.max(t, ctx.currentTime));
    return src;
  }

  // ======================= Hiệu ứng =======================

  /** Play one managed skill-phase voice. Unknown IDs fall back to their phase name. */
  cue(id: SoundCueId, opts: CueOptions): VoiceHandle | null {
    if (!this.ready || opts.vol <= 0.01) return null;
    const ctx = this.ctx!;
    if (this.voices.length >= MAX_VOICES) {
      const index = pickVoiceToSteal(this.voices, opts.priority);
      if (index === null) return null;
      // Voice stealing dừng ngay để số nguồn thực đang phát không vượt MAX_VOICES.
      this.stopVoice(this.voices[index], 0);
    }

    const t = this.cueTime(opts.when, ctx.currentTime);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(Math.max(0, Math.min(1, opts.vol)), ctx.currentTime);
    gain.connect(this.placed(opts.pan, opts.behind ?? 0, opts.priority < 2 ? this.crowdBus : this.sfxBus));

    const state = {} as VoiceState;
    const handle: VoiceHandle = {
      id,
      get stopped() { return state.stopped; },
      fade: (to, duration) => this.fadeVoice(state, to, duration),
      stop: (fadeSeconds = 0.025) => this.stopVoice(state, fadeSeconds),
    };
    Object.assign(state, {
      id,
      priority: opts.priority,
      startedAt: t,
      gain,
      sources: new Set<AudioScheduledSourceNode>(),
      handle,
      stopped: false,
    });
    this.voices.push(state);

    for (const source of opts.build?.(t, gain) ?? this.synthesizeCue(id, t, gain)) {
      state.sources.add(source);
      source.onended = () => {
        source.onended = null;
        state.sources.delete(source);
        if (state.sources.size === 0) this.releaseVoice(state);
      };
    }
    if (state.sources.size === 0) {
      this.releaseVoice(state);
      return null;
    }
    return handle;
  }

  /** Cập nhật mỗi khung: tai theo nhân vật và camera. */
  listen(ear: Listener): void {
    this.ear = ear;
  }

  /** Cửa vào có hướng: lọc đục khi ở sau lưng, rồi chia trái phải. */
  private placed(pan: number, behind: number, bus: GainNode): AudioNode {
    const ctx = this.ctx!;
    let out: AudioNode = bus;
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      panner.connect(out);
      out = panner;
    }
    if (behind > 0.05) {
      const low = ctx.createBiquadFilter();
      low.type = 'lowpass';
      low.frequency.value = 9000 * (600 / 9000) ** behind;
      low.connect(out);
      out = low;
    }
    return out;
  }

  /**
   * Quái báo đòn: tiếng dâng lên trong `seconds` giây rồi chốt đúng lúc đòn ra. Trong lúc đó tiếng của người khác nhỏ lại.
   * Cú lao gầm rung và dồn nhịp; đòn vùng là tiếng ngân leo cao, để phân biệt mà không cần nhìn.
   */
  threat(kind: ThreatKind, at: { x: number; z: number }, seconds: number): VoiceHandle | null {
    const p = place(at, this.ear);
    const dur = Math.max(0.15, seconds);
    const voice = this.cue(`threat:${kind}`, {
      vol: skillVolume(p.dist, 'targetsSelf'), pan: p.pan, behind: p.behind, priority: THREAT_PRIORITY,
      build: (t, out) => this.threatSound(kind, t, dur, out),
    });
    if (voice) this.duck(dur + 0.15);
    return voice;
  }

  private threatSound(kind: ThreatKind, t: number, dur: number, out: AudioNode): AudioScheduledSourceNode[] {
    const ctx = this.ctx!;
    const dash = kind === 'dash';
    const list: AudioScheduledSourceNode[] = [];
    const swell = (src: AudioScheduledSourceNode, via: AudioNode, peak: number) => {
      const g = ctx.createGain();
      g.gain.setValueAtTime(peak * 0.25, t);
      g.gain.linearRampToValueAtTime(peak, t + dur);
      g.gain.linearRampToValueAtTime(0, t + dur + 0.06);
      via.connect(g).connect(out);
      src.start(t);
      src.stop(t + dur + 0.08);
      list.push(src);
    };
    // Thân tiếng nằm ở 300 đến 1200 Hz để loa nhỏ cũng nghe được.
    const body = ctx.createOscillator();
    body.type = 'sawtooth';
    body.frequency.setValueAtTime(dash ? 92 : 220, t);
    body.frequency.exponentialRampToValueAtTime(dash ? 150 : 520, t + dur);
    const low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.Q.value = 2;
    low.frequency.setValueAtTime(dash ? 420 : 700, t);
    low.frequency.exponentialRampToValueAtTime(dash ? 1300 : 2200, t + dur);
    body.connect(low);
    swell(body, low, dash ? 0.55 : 0.32);
    // Nhịp gấp dần: đếm ngược bằng tai.
    let at = 0;
    for (let i = 0; i < 12 && at < dur - 0.05; i++) {
      const left = 1 - at / dur;
      list.push(this.tone(dash ? 190 : 660, dash ? 'triangle' : 'sine', t + at, dash ? 0.5 : 0.22, 0.004, 0.09, out, dash ? 90 : 700));
      at += Math.max(0.07, 0.3 * left);
    }
    list.push(this.burstNoise(t + dur, 0.12, 0.4, 'bandpass', dash ? 700 : 1500, dash ? 2400 : 500, 1.2, out));
    return list;
  }

  private duck(seconds: number): void {
    const now = this.ctx!.currentTime;
    this.duckUntil = Math.max(this.duckUntil, now + seconds);
    const g = this.crowdBus.gain;
    g.cancelScheduledValues(now);
    g.setTargetAtTime(0.3, now, 0.03);
    g.setTargetAtTime(1, this.duckUntil, 0.2);
  }

  private cueTime(when: CueWhen | undefined, now: number): number {
    if (when === undefined) return now + 0.005;
    if (typeof when === 'number') return Math.max(now, when);
    if ('relative' in when) return Math.max(now, now + when.relative);
    return Math.max(now, when.absolute);
  }

  private synthesizeCue(id: SoundCueId, t: number, out: AudioNode): AudioScheduledSourceNode[] {
    const sources: AudioScheduledSourceNode[] = [];
    const key = id.toLowerCase();
    if (key.includes('crit')) {
      sources.push(this.tone(110, 'sine', t, 0.9, 0.004, 0.25, out, 40));
      sources.push(this.burstNoise(t, 0.12, 0.6, 'bandpass', 3000, 900, 1, out));
    } else if (key.includes('heal')) {
      [72, 76, 79].forEach((note, i) => sources.push(this.tone(midi(note), 'sine', t + i * 0.08, 0.14, 0.01, 0.7, out)));
    } else if (key.includes('windup') || key.includes('cast') || key.includes('charge')) {
      sources.push(this.tone(180, 'sine', t, 0.16, 0.08, 1.4, out, 420));
      sources.push(this.burstNoise(t, 1.2, 0.08, 'bandpass', 500, 2400, 3, out));
    } else if (key.includes('release') || key.includes('swing')) {
      sources.push(this.burstNoise(t, 0.24, 0.4, 'bandpass', 900, 5200, 1.5, out));
      sources.push(this.tone(1200, 'triangle', t, 0.08, 0.003, 0.35, out, 2200));
    } else if (key.includes('travel') || key.includes('fly')) {
      sources.push(this.tone(520, 'sine', t, 0.1, 0.03, 0.65, out, 900));
    } else if (key.includes('linger')) {
      sources.push(this.tone(880, 'sine', t, 0.07, 0.04, 1.1, out, 660));
    } else if (key.includes('impact') || key.includes('hit')) {
      sources.push(this.tone(140, 'sine', t, 0.7, 0.004, 0.16, out, 55));
      sources.push(this.burstNoise(t, 0.08, 0.45, 'lowpass', 2500, 400, 0.7, out));
    } else {
      sources.push(this.tone(660, 'triangle', t, 0.1, 0.006, 0.35, out, 880));
    }
    return sources;
  }

  private fadeVoice(voice: VoiceState, to: number, duration: number): void {
    if (voice.stopped || !this.ctx) return;
    const now = this.ctx.currentTime;
    voice.gain.gain.cancelScheduledValues(now);
    voice.gain.gain.setValueAtTime(voice.gain.gain.value, now);
    voice.gain.gain.linearRampToValueAtTime(Math.max(0, Math.min(1, to)), now + Math.max(0, duration));
  }

  private stopVoice(voice: VoiceState, fadeSeconds: number): void {
    if (voice.stopped || !this.ctx) return;
    voice.stopped = true;
    const index = this.voices.indexOf(voice);
    if (index >= 0) this.voices.splice(index, 1);
    const now = this.ctx.currentTime;
    const stopAt = now + Math.max(0, fadeSeconds);
    voice.gain.gain.cancelScheduledValues(now);
    voice.gain.gain.setValueAtTime(voice.gain.gain.value, now);
    voice.gain.gain.linearRampToValueAtTime(0, stopAt);
    for (const source of voice.sources) {
      try { source.stop(stopAt); } catch { /* The source already ended. */ }
    }
    if (voice.sources.size === 0) this.releaseVoice(voice);
  }

  private releaseVoice(voice: VoiceState): void {
    const index = this.voices.indexOf(voice);
    if (index >= 0) this.voices.splice(index, 1);
    voice.stopped = true;
    for (const source of voice.sources) source.onended = null;
    voice.sources.clear();
    voice.gain.disconnect();
  }

  /** Phát hiệu ứng; `vol` 0..1 (giảm theo khoảng cách), có chống phát chồng quá dày. */
  play(name: Sfx, vol = 1, opts: PlayOptions = {}): void {
    const p = opts.at ? place(opts.at, this.ear) : null;
    if (p) vol *= skillVolume(p.dist, opts.other ? 'other' : 'self');
    if (!this.ready || vol <= 0.01) return;
    const now = this.ctx!.currentTime;
    const key = opts.other ? `${name}~` : name;
    const last = this.lastPlay.get(key) ?? -1;
    if (now - last < 0.035) return;
    this.lastPlay.set(key, now);
    const bus = opts.other ? this.crowdBus : this.sfxBus;
    const out = p ? this.placed(p.pan, p.behind, bus) : bus;
    const t = now + 0.005;
    const v = vol;
    switch (name) {
      case 'swing':
        this.burstNoise(t, 0.22, 0.35 * v, 'bandpass', 600, 2800, 1.2, out);
        break;
      case 'hit':
        this.tone(140, 'sine', t, 0.7 * v, 0.004, 0.16, out, 55);
        this.burstNoise(t, 0.08, 0.45 * v, 'lowpass', 2500, 400, 0.7, out);
        break;
      case 'anvil':
        // Búa gõ sắt nung: thân đe ngân cao, tắt nhanh vì có phôi mềm ở giữa.
        this.tone(1480, 'sine', t, 0.2 * v, 0.001, 0.42, out, 1470, 0.25);
        this.tone(2310, 'sine', t, 0.12 * v, 0.001, 0.26, out, undefined, 0.2);
        this.tone(190, 'sine', t, 0.3 * v, 0.002, 0.07, out, 120);
        this.burstNoise(t, 0.03, 0.22 * v, 'highpass', 3200, 2200, 0.8, out);
        break;
      case 'crit':
        this.tone(110, 'sine', t, 0.9 * v, 0.004, 0.25, out, 40);
        this.burstNoise(t, 0.12, 0.6 * v, 'bandpass', 3000, 900, 1, out);
        this.tone(1800, 'triangle', t, 0.2 * v, 0.002, 0.5, out, 1500, 0.4);
        break;
      case 'magic':
        for (let i = 0; i < 3; i++) this.tone(midi(76 + PENTA[i] + i * 2), 'sine', t + i * 0.03, 0.12 * v, 0.02, 0.5, out, undefined, 0.5);
        this.burstNoise(t, 0.35, 0.12 * v, 'highpass', 4000, 8000, 0.7, out, 0.3);
        break;
      case 'heal':
        [0, 2, 4, 7].forEach((k, i) => this.tone(midi(72 + PENTA[k % 5] + (k >= 5 ? 12 : 0)), 'sine', t + i * 0.08, 0.14 * v, 0.01, 0.7, out, undefined, 0.6));
        break;
      case 'levelup':
        this.gong(t, 0.5 * v, 98, out);
        [0, 1, 2, 3, 4].forEach((k, i) => this.tone(midi(67 + PENTA[k] + 12), 'triangle', t + 0.1 + i * 0.09, 0.15 * v, 0.01, 0.8, out, undefined, 0.6));
        break;
      case 'loot':
        this.tone(1760, 'triangle', t, 0.18 * v, 0.002, 0.18, out);
        this.tone(2637, 'triangle', t + 0.07, 0.15 * v, 0.002, 0.3, out, undefined, 0.3);
        break;
      case 'quest':
        [0, 2, 4].forEach((k, i) => this.pluck(midi(67 + PENTA[k]), t + i * 0.1, 0.6 * v, out, 1.5));
        break;
      case 'thunder':
      case 'thunderBig': {
        const big = name === 'thunderBig';
        this.burstNoise(t, 0.09, 0.55 * v, 'highpass', 2600, 900, 0.7, out);
        this.burstNoise(t + 0.03, big ? 1.8 : 1.1, 0.75 * v, 'lowpass', big ? 520 : 700, 60, 0.7, out, 0.4);
        this.tone(big ? 58 : 74, 'sine', t, 0.7 * v, 0.004, big ? 1.1 : 0.6, out, 28);
        break;
      }
      case 'gather':
        this.tone(98, 'sine', t, 0.28 * v, 1.2, 2.6, out, 196, 0.6);
        this.burstNoise(t, 2.8, 0.16 * v, 'bandpass', 300, 2400, 0.9, out, 0.5);
        break;
      case 'ascend':
        this.gong(t, 0.7 * v, 65, out);
        this.gong(t + 0.9, 0.45 * v, 98, out);
        [0, 1, 2, 3, 4, 5, 6, 7].forEach((k, i) =>
          this.tone(midi(62 + PENTA[k % 5] + (k >= 5 ? 12 : 0)), 'triangle', t + 0.2 + i * 0.14, 0.17 * v, 0.02, 2, out, undefined, 0.7));
        break;
      case 'click':
        this.tone(1300, 'square', t, 0.04 * v, 0.001, 0.035, out);
        break;
      case 'open':
        this.tone(660, 'sine', t, 0.08 * v, 0.005, 0.12, out);
        this.tone(990, 'sine', t + 0.05, 0.07 * v, 0.005, 0.15, out);
        break;
      case 'close':
        this.tone(880, 'sine', t, 0.07 * v, 0.005, 0.1, out, 600);
        break;
      case 'error':
        this.tone(180, 'sawtooth', t, 0.08 * v, 0.005, 0.18, out, 150);
        break;
      case 'death':
        this.tone(220, 'triangle', t, 0.25 * v, 0.01, 1.4, out, 70, 0.5);
        this.burstNoise(t, 0.6, 0.15 * v, 'lowpass', 900, 100, 0.7, out);
        break;
      case 'step':
        this.burstNoise(t, 0.06, 0.08 * v, 'lowpass', 900, 300, 0.7, out);
        break;
      case 'whiff':
        // Trượt, né: tiếng gió lướt đi, không có tiếng trầm của đòn trúng.
        this.burstNoise(t, 0.2, 0.3 * v, 'bandpass', 2600, 700, 1.4, out);
        break;
      case 'block':
        // Khiên đỡ: tiếng ngân cao, ngắn.
        this.tone(880, 'triangle', t, 0.28 * v, 0.002, 0.28, out, 840, 0.3);
        this.tone(1320, 'sine', t, 0.14 * v, 0.002, 0.35, out, undefined, 0.3);
        break;
      case 'glowUp':
        // Vũ khí lên mốc Enhance_Glow: tiếng ngân kim loại, chuỗi nốt ngũ cung đi lên, lấp lánh cao.
        this.tone(1175, 'sine', t, 0.16 * v, 0.004, 1.4, out, 1165, 0.6);
        this.tone(1760, 'sine', t, 0.08 * v, 0.004, 1.0, out, undefined, 0.5);
        [0, 1, 2, 3, 4, 5].forEach((k, i) =>
          this.tone(midi(74 + PENTA[k % 5] + (k >= 5 ? 12 : 0)), 'triangle', t + 0.06 + i * 0.06, 0.12 * v, 0.006, 0.6, out, undefined, 0.6),
        );
        this.burstNoise(t + 0.05, 0.9, 0.1 * v, 'highpass', 5000, 9000, 0.8, out, 0.5);
        break;
    }
  }

  private gong(t: number, peak: number, f: number, out: AudioNode): void {
    for (const [mul, k] of [[1, 1], [2.41, 0.5], [3.9, 0.3], [5.4, 0.15]] as const) this.tone(f * mul, 'sine', t, peak * k, 0.005, 2.4 / mul + 0.6, out, f * mul * 0.985, 0.5);
    this.burstNoise(t, 0.05, peak * 0.6, 'lowpass', 2000, 300, 0.7, out);
  }

  /** Âm thanh ra chiêu theo môn phái. */
  skill(tone: SkillTone, vol = 1): void {
    if (!this.ready || vol <= 0.01) return;
    const key = `sk-${tone}`;
    const now = this.ctx!.currentTime;
    if (now - (this.lastPlay.get(key) ?? -1) < 0.05) return;
    this.lastPlay.set(key, now);
    const out = this.sfxBus;
    const t = now + 0.005;
    const v = vol;
    switch (tone) {
      case 'sword':
        // Tiếng kiếm rít: nhiễu cao quét + tiếng ngân kim loại
        this.burstNoise(t, 0.25, 0.4 * v, 'bandpass', 1500, 6000, 3, out);
        this.tone(2350, 'sine', t + 0.03, 0.08 * v, 0.003, 0.6, out, 2300, 0.4);
        this.tone(3520, 'sine', t + 0.03, 0.05 * v, 0.003, 0.4, out, undefined, 0.3);
        break;
      case 'gong':
        this.gong(t, 0.35 * v, 82, out);
        break;
      case 'talisman':
        // Giấy phần phật + lửa bùng
        for (let i = 0; i < 4; i++) this.burstNoise(t + i * 0.03, 0.05, 0.2 * v, 'bandpass', 3000, 2000, 2, out);
        this.burstNoise(t + 0.08, 0.4, 0.3 * v, 'lowpass', 600, 2500, 0.8, out, 0.3);
        break;
      case 'zither':
        [0, 2, 4].forEach((k, i) => this.pluck(midi(69 + PENTA[k]), t + i * 0.05, 0.7 * v, out, 1.6));
        break;
      case 'ghost':
        {
          const ctx = this.ctx!;
          const o = this.tone(330, 'sawtooth', t, 0.07 * v, 0.15, 0.8, out, 200, 0.7);
          const lfo = ctx.createOscillator();
          lfo.frequency.value = 6;
          const lg = ctx.createGain();
          lg.gain.value = 18;
          lfo.connect(lg).connect(o.frequency);
          lfo.start(t);
          lfo.stop(t + 1);
          this.burstNoise(t, 0.7, 0.12 * v, 'bandpass', 500, 1500, 4, out, 0.6);
        }
        break;
      case 'blade':
        this.burstNoise(t, 0.12, 0.45 * v, 'highpass', 3000, 6000, 1, out);
        this.burstNoise(t + 0.08, 0.1, 0.4 * v, 'highpass', 3500, 7000, 1, out);
        break;
    }
  }

  // ======================= Nhạc nền =======================

  /** Bật/tắt nhạc nền sinh ngẫu nhiên. */
  setMusic(on: boolean): void {
    if (on === this.musicOn) return;
    this.musicOn = on;
    if (!this.ctx) return;
    if (on) this.startMusicNodes();
    else this.stopMusicNodes();
  }

  /** 0 = yên bình, 1 = đang giao chiến (thêm trống, nhịp dồn). */
  setCombat(on: boolean): void {
    this.combatTarget = on ? 1 : 0;
  }

  private startMusicNodes(): void {
    const ctx = this.ctx!;
    // Pad: hai sóng tam giác lệch nhẹ qua bộ lọc thấp có LFO chậm (quãng 5 của nốt gốc)
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 700;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoG = ctx.createGain();
    lfoG.gain.value = 300;
    lfo.connect(lfoG).connect(lp.frequency);
    lfo.start();
    const padG = ctx.createGain();
    padG.gain.value = 0;
    padG.gain.setTargetAtTime(0.11, ctx.currentTime, 2);
    lp.connect(padG).connect(this.musicBus);
    const pw = ctx.createGain();
    pw.gain.value = 0.5;
    padG.connect(pw).connect(this.reverb);
    this.padNodes = [lfo];
    for (const [n, det] of [[this.root - 12, -6], [this.root - 12, 6], [this.root - 5, 0], [this.root, 3]] as const) {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = midi(n);
      o.detune.value = det;
      o.connect(lp);
      o.start();
      this.padNodes.push(o);
    }
    this.padNodes.forEach((o) => (o as unknown as { _g?: GainNode })._g = padG);
    this.scheduleBar();
  }

  private stopMusicNodes(): void {
    if (this.musicTimer !== null) window.clearTimeout(this.musicTimer);
    this.musicTimer = null;
    const t = this.ctx!.currentTime;
    for (const o of this.padNodes) {
      const g = (o as unknown as { _g?: GainNode })._g;
      g?.gain.setTargetAtTime(0, t, 0.5);
      o.stop(t + 3);
    }
    this.padNodes = [];
  }

  /** Lên lịch một ô nhịp: giai điệu đàn gảy theo ngũ cung, thỉnh thoảng sáo; giao chiến thì thêm trống. */
  private scheduleBar(): void {
    if (!this.musicOn || !this.ctx) return;
    const ctx = this.ctx;
    this.combat += (this.combatTarget - this.combat) * 0.5;
    const fight = this.combat;
    const beatDur = fight > 0.5 ? 0.32 : 0.6;
    const t0 = ctx.currentTime + 0.1;
    this.drumGain.gain.setTargetAtTime(fight * 0.9, ctx.currentTime, 0.8);
    let deg = Math.floor(Math.random() * 5);
    for (let i = 0; i < 8; i++) {
      const t = t0 + i * beatDur;
      // Giai điệu thưa, bước nhỏ trên âm giai
      if (Math.random() < (fight > 0.5 ? 0.55 : 0.4)) {
        deg = Math.max(0, Math.min(9, deg + Math.round((Math.random() - 0.5) * 3)));
        const n = this.root + 12 + PENTA[deg % 5] + Math.floor(deg / 5) * 12;
        this.pluck(midi(n), t, 0.35, this.musicBus, 2.4);
        if (Math.random() < 0.25) this.pluck(midi(n - 12), t, 0.2, this.musicBus, 2.8);
      }
      if (fight > 0.05) {
        // Trống lớn ở phách 1, 5; trống nhỏ xen kẽ
        if (i % 4 === 0) this.drum(t, 0.9, 60);
        else if (i % 2 === 0 && Math.random() < 0.7) this.drum(t, 0.4, 110);
        if (i === 7 && Math.random() < 0.5) this.drum(t + beatDur / 2, 0.35, 90);
      }
    }
    // Sáo trúc: nốt ngân dài có rung
    if (fight < 0.5 && Math.random() < 0.35) {
      const n = this.root + 24 + PENTA[Math.floor(Math.random() * 5)];
      this.flute(midi(n), t0 + beatDur * 2, beatDur * 4);
    }
    // Thỉnh thoảng đổi nốt gốc (chuyển giọng nhẹ)
    if (Math.random() < 0.08) this.root = [50, 52, 55, 57][Math.floor(Math.random() * 4)];
    this.musicTimer = window.setTimeout(() => this.scheduleBar(), beatDur * 8 * 1000);
  }

  private drum(t: number, peak: number, f: number): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(f * 2.2, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.08);
    const g = ctx.createGain();
    this.env(g, t, peak, 0.003, 0.45);
    o.connect(g).connect(this.drumGain);
    o.start(t);
    o.stop(t + 0.55);
    const src = this.noise(0.05, t);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1200;
    const ng = ctx.createGain();
    this.env(ng, t, peak * 0.3, 0.002, 0.05);
    src.connect(lp).connect(ng).connect(this.drumGain);
  }

  private flute(freq: number, t: number, dur: number): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = freq;
    const vib = ctx.createOscillator();
    vib.frequency.value = 5.2;
    const vg = ctx.createGain();
    vg.gain.setValueAtTime(0, t);
    vg.gain.linearRampToValueAtTime(freq * 0.012, t + dur * 0.5);
    vib.connect(vg).connect(o.frequency);
    const g = ctx.createGain();
    g.gain.value = 0.0001;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.06, t + 0.25);
    g.gain.setValueAtTime(0.06, t + dur * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.musicBus);
    const w = ctx.createGain();
    w.gain.value = 0.7;
    g.connect(w).connect(this.reverb);
    // Hơi thở
    this.burstNoise(t, dur * 0.8, 0.012, 'bandpass', freq * 2, freq * 2, 6, this.musicBus);
    o.start(t);
    vib.start(t);
    o.stop(t + dur + 0.1);
    vib.stop(t + dur + 0.1);
  }
}

/** Một bộ âm thanh cho cả trang (sảnh và game dùng chung). */
export const audio = new AudioEngine();
