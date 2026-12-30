import { GFX, GFX_ORDER, type GfxPreset } from '../world/gfx';
import type { Connection } from '../net';
import { audio } from '../audio/audio';
import { GameWindow } from './window';
import type { OthersFx } from '../fx/fxBudget';
import { comfort, setComfort } from '../comfort';

const TOKEN_KEY = 'vtl.token';
const SHAKE_KEY = 'vtl.shake';
const OTHERS_FX_KEY = 'vtl.othersFx';

export function getOthersFx(): OthersFx {
  try {
    const value = localStorage.getItem(OTHERS_FX_KEY);
    return value === 'full' || value === 'minimal' ? value : 'reduced';
  } catch {
    return 'reduced';
  }
}

export function setOthersFx(value: OthersFx): void {
  try {
    localStorage.setItem(OTHERS_FX_KEY, value);
  } catch {
    /* Storage disabled: the default remains active on the next read. */
  }
}

/** Rung camera bật/tắt (Yêu cầu 4.8); mặc định bật nếu chưa đặt. */
export function isShakeOn(): boolean {
  try {
    const v = localStorage.getItem(SHAKE_KEY);
    return v === null ? true : v === '1';
  } catch {
    return true;
  }
}

export function setShakeOn(on: boolean): void {
  try {
    localStorage.setItem(SHAKE_KEY, on ? '1' : '0');
  } catch {
    /* Storage disabled: giữ giá trị mặc định cho phiên này. */
  }
}

/**
 * Form đổi mật khẩu dùng chung cho sảnh và trong game.
 * Server thu hồi mọi phiên "ghi nhớ" cũ và trả mã phiên mới; nếu máy này đang ghi nhớ thì thay bằng mã mới.
 */
export function mountPasswordForm(box: HTMLElement, conn: () => Connection | null): void {
  box.innerHTML = `
    <label class="field"><span>Mật khẩu hiện tại</span><input class="pw-old" type="password" maxlength="72" autocomplete="current-password" /></label>
    <label class="field"><span>Mật khẩu mới</span><input class="pw-new" type="password" maxlength="72" autocomplete="new-password" placeholder="ít nhất 6 ký tự" /></label>
    <label class="field"><span>Nhập lại</span><input class="pw-new2" type="password" maxlength="72" autocomplete="new-password" /></label>
    <p class="pw-msg"></p>
    <button class="primary pw-go">Đổi mật khẩu</button>`;
  const q = <T extends HTMLElement>(s: string) => box.querySelector<T>(s)!;
  const oldIn = q<HTMLInputElement>('.pw-old');
  const newIn = q<HTMLInputElement>('.pw-new');
  const new2In = q<HTMLInputElement>('.pw-new2');
  const msg = q('.pw-msg');
  const go = q<HTMLButtonElement>('.pw-go');
  const show = (text: string, ok: boolean) => {
    msg.textContent = text;
    msg.className = `pw-msg ${ok ? 'ok' : 'error'}`;
  };
  const submit = async () => {
    if (!oldIn.value) return show('Nhập mật khẩu hiện tại.', false);
    if (newIn.value.length < 6) return show('Mật khẩu mới phải có ít nhất 6 ký tự.', false);
    if (newIn.value !== new2In.value) return show('Hai lần nhập mật khẩu mới không khớp.', false);
    const c = conn();
    if (!c) return show('Chưa kết nối server.', false);
    go.disabled = true;
    try {
      const reply = c.waitFor(['pass_result'], 10000);
      c.send({ t: 'change_pass', old: oldIn.value, pass: newIn.value });
      const r = await reply;
      show(r.message, r.ok);
      if (r.ok) {
        audio.play('quest');
        oldIn.value = newIn.value = new2In.value = '';
        if (r.token && localStorage.getItem(TOKEN_KEY)) localStorage.setItem(TOKEN_KEY, r.token);
      } else audio.play('error');
    } catch (e) {
      show(e instanceof Error ? e.message : String(e), false);
    }
    go.disabled = false;
  };
  go.addEventListener('click', () => void submit());
  for (const i of [oldIn, newIn, new2In]) i.addEventListener('keydown', (e) => e.key === 'Enter' && void submit());
}

export interface SettingsActions {
  conn: () => Connection;
  quality: () => GfxPreset;
  setQuality: (q: GfxPreset) => void;
  /** Về màn hình chọn nhân vật; trả lời lỗi (đang giao chiến...) hoặc null nếu đã rời. */
  leave: () => Promise<string | null>;
}

/** Cửa sổ Hệ thống (phím O / nút ⚙): âm thanh, đồ họa, đổi mật khẩu, về chọn nhân vật. */
export class SettingsWindow extends GameWindow {
  private tab: 'general' | 'account' = 'general';

  constructor(root: HTMLElement, private act: SettingsActions) {
    super(root, 'Hệ thống', 'settings-window');
  }

  override open(): void {
    if (!this.isOpen) audio.play('open');
    super.open();
  }

  override render(): void {
    const s = audio.settings;
    const slider = (key: 'master' | 'music' | 'sfx', label: string) =>
      `<label class="set-row"><span>${label}</span><input type="range" min="0" max="100" data-k="${key}" value="${Math.round(s[key] * 100)}" /><b>${Math.round(s[key] * 100)}</b></label>`;
    this.body.innerHTML = `
      <div class="set-tabs"><button data-t="general" class="${this.tab === 'general' ? 'on' : ''}">Âm thanh · Đồ họa</button><button data-t="account" class="${this.tab === 'account' ? 'on' : ''}">Tài khoản</button></div>
      <div class="set-page" ${this.tab === 'general' ? '' : 'hidden'}>
        <h4>Âm thanh</h4>
        ${slider('master', 'Tổng')}
        ${slider('music', 'Nhạc nền')}
        ${slider('sfx', 'Hiệu ứng')}
        <label class="set-row"><span>Tắt tiếng</span><input type="checkbox" class="set-mute" ${s.muted ? 'checked' : ''} /></label>
        <p class="hint">Âm thanh và nhạc được tổng hợp trực tiếp bằng Web Audio (không dùng file). ${audio.ready ? '' : 'Bấm vào game một lần để bật âm thanh.'}</p>
        <h4>Đồ họa</h4>
        <div class="set-row"><span>Chất lượng</span>
          <span class="seg">${GFX_ORDER.map((q) => `<button data-q="${q}" class="${this.act.quality() === q ? 'on' : ''}">${GFX[q].name}</button>`).join('')}</span></div>
        <div class="set-row"><span>Hiệu ứng người khác</span>
          <span class="seg"><button data-fx="full" class="${getOthersFx() === 'full' ? 'on' : ''}">Đầy đủ</button><button data-fx="reduced" class="${getOthersFx() === 'reduced' ? 'on' : ''}">Giảm</button><button data-fx="minimal" class="${getOthersFx() === 'minimal' ? 'on' : ''}">Tối thiểu</button></span></div>
        <label class="set-row"><span>Rung camera</span><input type="checkbox" class="set-shake" ${isShakeOn() ? 'checked' : ''} /></label>
        <label class="set-row"><span>Giảm chớp sáng</span><input type="checkbox" data-comfort="reduceFlash" ${comfort.reduceFlash ? 'checked' : ''} /></label>
        <label class="set-row"><span>Mũi tên dẫn đường</span><input type="checkbox" data-comfort="guide" ${comfort.guide ? 'checked' : ''} /></label>
        <label class="set-row"><span>Vòng báo đòn</span><input type="checkbox" data-comfort="dangerCue" ${comfort.dangerCue ? 'checked' : ''} /></label>
        <p class="hint">Vòng báo đòn hiện giữa màn hình khi bạn đứng trong vùng nguy hiểm: mũi tên chỉ hướng địch, vòng cạn hết là lúc đòn ra. Nên bật khi chơi không tiếng.</p>
        <p class="hint">F4 đổi nhanh. Vừa: có bóng, bớt hạt và quầng sáng. Thấp: tắt bóng và hậu kỳ. Khi máy đuối, game tự giảm độ nét cảnh 3D, chữ vẫn giữ nguyên.</p>
      </div>
      <div class="set-page" ${this.tab === 'account' ? '' : 'hidden'}>
        <h4>Đổi mật khẩu</h4>
        <div class="set-pass"></div>
        <h4>Nhân vật</h4>
        <p class="set-leave-msg error"></p>
        <button class="set-leave">Về chọn nhân vật</button>
        <p class="hint">Không về được trong lúc giao chiến. Nhân vật được lưu khi rời.</p>
      </div>`;
    const q = <T extends HTMLElement>(sel: string) => this.body.querySelector<T>(sel)!;
    this.body.querySelectorAll<HTMLButtonElement>('.set-tabs button').forEach((b) =>
      b.addEventListener('click', () => {
        this.tab = b.dataset.t as 'general' | 'account';
        audio.play('click');
        this.render();
      }),
    );
    this.body.querySelectorAll<HTMLInputElement>('input[type=range]').forEach((r) =>
      r.addEventListener('input', () => {
        const k = r.dataset.k as 'master' | 'music' | 'sfx';
        audio.settings[k] = Number(r.value) / 100;
        r.nextElementSibling!.textContent = r.value;
        audio.save();
      }),
    );
    // Nghe thử khi thả thanh hiệu ứng
    q<HTMLInputElement>('input[data-k=sfx]').addEventListener('change', () => audio.play('hit'));
    q<HTMLInputElement>('.set-mute').addEventListener('change', (e) => {
      audio.settings.muted = (e.target as HTMLInputElement).checked;
      audio.save();
    });
    this.body.querySelectorAll<HTMLButtonElement>('[data-q]').forEach((b) =>
      b.addEventListener('click', () => {
        this.act.setQuality(b.dataset.q as GfxPreset);
        audio.play('click');
        this.render();
      }),
    );
    this.body.querySelectorAll<HTMLButtonElement>('[data-fx]').forEach((b) =>
      b.addEventListener('click', () => {
        setOthersFx(b.dataset.fx as OthersFx);
        audio.play('click');
        this.render();
      }),
    );
    const shake = this.body.querySelector<HTMLInputElement>('.set-shake');
    shake?.addEventListener('change', (e) => {
      setShakeOn((e.target as HTMLInputElement).checked);
      audio.play('click');
    });
    this.body.querySelectorAll<HTMLInputElement>('[data-comfort]').forEach((c) =>
      c.addEventListener('change', () => {
        setComfort({ [c.dataset.comfort as keyof typeof comfort]: c.checked });
        audio.play('click');
      }),
    );
    mountPasswordForm(q('.set-pass'), () => this.act.conn());
    const leave = q<HTMLButtonElement>('.set-leave');
    leave.addEventListener('click', async () => {
      leave.disabled = true;
      leave.textContent = 'Đang lưu...';
      const err = await this.act.leave();
      if (err) {
        audio.play('error');
        q('.set-leave-msg').textContent = err;
        leave.disabled = false;
        leave.textContent = 'Về chọn nhân vật';
      }
    });
  }
}
