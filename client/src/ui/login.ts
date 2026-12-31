import { assetUrl } from '../assetCatalog';
import { APPEARANCE_FIELD_NAMES, encodeAppearance, sanitizeAppearance, type Appearance } from '../../../shared/appearance';
import { PROTOCOL_VERSION } from '../../../shared/constants';
import {
  BUILD_RANGE,
  EYE_COLORS,
  FACES,
  HAIRS,
  HAIR_COLORS,
  HEIGHT_RANGE,
  SKIN_COLORS,
} from '../../../shared/data/appearance';
import { FACTION_NAMES, ROLE_NAMES, SECTS, getSect } from '../../../shared/data/sects';
import { realmForLevel } from '../../../shared/progression';
import { MAX_CHARS_PER_ACCOUNT, validateName, type CharSummary, type ServerMessage } from '../../../shared/protocol';
import { createLogger } from '../log';
import { Connection } from '../net';
import { CharacterPreview } from './characterPreview';
import { changeSect, cycle, faceLabel, hairLabel, initCreator, randomize, setParam, type CreatorState } from './creatorState';
import { esc } from './window';
import { mountPasswordForm } from './settingsUi';
import { wardrobeGaps } from '../entities/wardrobeLocal';

const log = createLogger('lobby');

const TOKEN_KEY = 'vtl.token';
const USER_KEY = 'vtl.lastUser';
const LAST_CHAR_KEY = 'vtl.lastChar';

type Welcome = Extract<ServerMessage, { t: 'welcome' }>;
type LobbyReply = Extract<ServerMessage, { t: 'auth_ok' | 'chars' | 'lobby_error' | 'error' | 'welcome' }>;

const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
const sectColor = (id: string) => hex(getSect(id)?.color ?? 0x888888);

/** Khung xem trước: ô vẽ, nút xoay trái, cận mặt, xoay phải. */
const previewHtml = (caption = '') => `
  <div class="preview">
    <div class="preview-view"></div>
    ${caption ? `<div class="preview-caption">${caption}</div>` : ''}
    <div class="preview-tools">
      <button data-rot="1" title="Xoay trái">⟲</button>
      <button data-face title="Cận mặt / toàn thân (nháy đúp vào hình)">Cận mặt</button>
      <button data-rot="-1" title="Xoay phải">⟳</button>
    </div>
    <p class="preview-hint">Kéo chuột để xoay</p>
  </div>`;

/** Ô mũi tên trái/phải cho tham số dạng danh sách. */
const stepHtml = (k: keyof Appearance) => `
  <div class="ap-row">
    <span class="ap-label">${APPEARANCE_FIELD_NAMES[k]}</span>
    <div class="ap-step" data-k="${k}">
      <button data-d="-1" title="Trước">◀</button><span class="ap-val"></span><button data-d="1" title="Sau">▶</button>
    </div>
  </div>`;

/** Bảng mẫu màu. */
const swatchHtml = (k: keyof Appearance, colors: readonly number[]) => `
  <div class="ap-row ap-col">
    <span class="ap-label">${APPEARANCE_FIELD_NAMES[k]}</span>
    <div class="swatches" data-k="${k}">
      ${colors.map((c, i) => `<button class="swatch" data-i="${i}" style="--c:${hex(c)}" title="${APPEARANCE_FIELD_NAMES[k]} ${i + 1}"></button>`).join('')}
    </div>
  </div>`;

/** Thanh trượt phần trăm. */
const rangeHtml = (k: 'height' | 'build', r: { min: number; max: number }) => `
  <div class="ap-row">
    <span class="ap-label">${APPEARANCE_FIELD_NAMES[k]}</span>
    <input type="range" class="ap-range" data-k="${k}" min="${r.min}" max="${r.max}" step="1" />
    <span class="ap-num" data-k="${k}"></span>
  </div>`;

/**
 * Sảnh trước khi vào game: đăng nhập / đăng ký tài khoản → chọn, tạo, xóa, nhận nhân vật cũ → vào game.
 * "Ghi nhớ đăng nhập" lưu token phiên (không lưu mật khẩu) trong localStorage.
 */
export class Lobby {
  private conn: Connection | null = null;
  private el: HTMLElement;
  private user = '';
  private admin = false;
  private chars: CharSummary[] = [];
  private legacy = 0;
  private selected: number | null = null;
  /** Một khung xem trước dùng chung cho màn tạo và màn chọn nhân vật; giải phóng khi vào game hoặc về đăng nhập. */
  private preview: CharacterPreview | null = null;
  private previewFailed = false;

  constructor(
    root: HTMLElement,
    private url: string,
    private onEnter: (conn: Connection, welcome: Welcome) => void,
  ) {
    this.el = document.createElement('div');
    this.el.className = 'login';
    root.appendChild(this.el);
    const token = localStorage.getItem(TOKEN_KEY);
    if (token) void this.tokenLogin(token);
    else this.showAuth();
  }

  /** Quay lại sảnh từ game (cùng kết nối, vẫn đăng nhập): hiện màn hình chọn nhân vật. */
  resume(root: HTMLElement, m: Extract<ServerMessage, { t: 'chars' }>): void {
    this.chars = m.chars;
    this.legacy = m.legacy;
    root.appendChild(this.el);
    this.showChars();
  }

  // ---------- Xem trước ----------

  /** Gắn khung xem trước vào `.preview` trong màn hiện tại (tạo renderer lần đầu) và nối các nút. */
  private mountPreview(): CharacterPreview | null {
    const box = this.el.querySelector<HTMLElement>('.preview');
    if (!box) return null;
    const view = box.querySelector<HTMLElement>('.preview-view')!;
    if (!this.preview && !this.previewFailed) {
      try {
        this.preview = new CharacterPreview();
      } catch (e) {
        log.warn('Không tạo được khung xem trước WebGL', e);
        this.previewFailed = true;
      }
    }
    const p = this.preview;
    if (!p) {
      view.innerHTML = '<p class="preview-off">Trình duyệt không hỗ trợ WebGL, không xem trước được.</p>';
      box.querySelector('.preview-tools')?.remove();
      box.querySelector('.preview-hint')?.remove();
      return null;
    }
    p.mount(view);
    const faceBtn = box.querySelector<HTMLButtonElement>('[data-face]')!;
    const syncFace = () => {
      faceBtn.classList.toggle('on', p.faceView);
      faceBtn.textContent = p.faceView ? 'Toàn thân' : 'Cận mặt';
    };
    syncFace();
    faceBtn.addEventListener('click', () => {
      p.toggleFace();
      syncFace();
    });
    p.canvas.ondblclick = () => requestAnimationFrame(syncFace);
    box.querySelectorAll<HTMLButtonElement>('[data-rot]').forEach((b) =>
      b.addEventListener('click', () => p.rotateBy(Number(b.dataset.rot) * (Math.PI / 4))),
    );
    return p;
  }

  private disposePreview(): void {
    this.preview?.dispose();
    this.preview = null;
  }

  // ---------- Kết nối ----------

  private async connection(): Promise<Connection> {
    if (this.conn) return this.conn;
    const conn = new Connection(this.url);
    await conn.open();
    conn.onClose((reason) => {
      if (this.conn !== conn) return;
      this.conn = null;
      if (this.el.isConnected) this.showAuth(`Mất kết nối server (${reason}).`);
    });
    conn.on('chars', (m) => {
      this.chars = m.chars;
      this.legacy = m.legacy;
      if (this.selected === null || !m.chars.some((c) => c.id === this.selected)) this.selected = m.chars[m.chars.length - 1]?.id ?? null;
      this.showChars();
    });
    this.conn = conn;
    return conn;
  }

  /** Gửi một tin và chờ trả lời của sảnh. */
  private async request(msg: Parameters<Connection['send']>[0], types: LobbyReply['t'][]): Promise<LobbyReply> {
    const conn = await this.connection();
    const reply = conn.waitFor(types, 8000);
    conn.send(msg);
    return reply;
  }

  private async tokenLogin(token: string): Promise<void> {
    this.el.innerHTML = `<div class="login-box panel"><h1>Vân Tiêu Lục</h1><p class="subtitle">Đang đăng nhập...</p></div>`;
    try {
      const m = await this.request({ t: 'auth', v: PROTOCOL_VERSION, mode: 'token', token }, ['auth_ok', 'lobby_error', 'error']);
      if (m.t === 'auth_ok') return this.authed(m);
      localStorage.removeItem(TOKEN_KEY);
      this.showAuth(m.t === 'lobby_error' || m.t === 'error' ? m.message : '');
    } catch (e) {
      log.error(e);
      this.showAuth(e instanceof Error ? e.message : String(e));
    }
  }

  private authed(m: Extract<ServerMessage, { t: 'auth_ok' }>, remember = true): void {
    this.user = m.user;
    this.admin = m.admin;
    this.chars = m.chars;
    this.legacy = m.legacy;
    localStorage.setItem(USER_KEY, m.user);
    if (m.token && remember) localStorage.setItem(TOKEN_KEY, m.token);
    const last = Number(localStorage.getItem(LAST_CHAR_KEY));
    this.selected = m.chars.find((c) => c.id === last)?.id ?? m.chars[0]?.id ?? null;
    log.info(`Đăng nhập ${m.user}`, { chars: m.chars.length, admin: m.admin });
    if (m.chars.length === 0 && m.legacy === 0) this.showCreate();
    else this.showChars();
  }

  // ---------- Màn hình tài khoản ----------

  private showAuth(error = ''): void {
    this.disposePreview();
    let register = false;
    this.el.innerHTML = `
      <div class="login-box panel auth-box">
        <h1>Vân Tiêu Lục</h1>
        <p class="subtitle">Tên tạm · Bản phát triển 0.1</p>
        <div class="auth-tabs"><button class="tab on" data-m="login">Đăng nhập</button><button class="tab" data-m="register">Tạo tài khoản</button></div>
        <label class="field"><span>Tài khoản</span><input id="auth-user" maxlength="20" autocomplete="username" spellcheck="false" placeholder="3–20 ký tự a-z, 0-9, _" /></label>
        <label class="field"><span>Mật khẩu</span><input id="auth-pass" type="password" maxlength="72" autocomplete="current-password" placeholder="ít nhất 6 ký tự" /></label>
        <label class="field reg-only" hidden><span>Nhập lại</span><input id="auth-pass2" type="password" maxlength="72" autocomplete="new-password" /></label>
        <label class="remember"><input type="checkbox" id="auth-remember" checked /> Ghi nhớ đăng nhập trên máy này</label>
        <p class="error" id="auth-error">${esc(error)}</p>
        <button class="primary" id="auth-go">Đăng nhập</button>
        <button type="button" id="open-art">Xem tranh nhân vật</button>
        <p class="hint">Mật khẩu được băm (scrypt) trên server; trình duyệt chỉ giữ mã phiên nếu chọn "Ghi nhớ".</p>
        <p class="hint"><a href="/credits.html" target="_blank">Nguồn mô hình và giấy phép</a></p>
      </div>`;
    const $ = <T extends HTMLElement>(s: string) => this.el.querySelector<T>(s)!;
    const userIn = $<HTMLInputElement>('#auth-user');
    const passIn = $<HTMLInputElement>('#auth-pass');
    const pass2In = $<HTMLInputElement>('#auth-pass2');
    const errEl = $('#auth-error');
    const go = $<HTMLButtonElement>('#auth-go');
    $('#open-art').onclick = () => {
      const art = [['ice', 'Nữ kiếm tu'], ['hero', 'Nam chính'], ['elder', 'Trưởng lão'],
        ['alchemist', 'Luyện đan sư'], ['demon', 'Ma tu']];
      const dialog = document.createElement('dialog');
      dialog.className = 'character-art';
      dialog.setAttribute('aria-label', 'Tranh nhân vật');
      dialog.innerHTML = `<img alt=""><nav><button aria-label="Tranh trước">‹</button>
        <span aria-live="polite"></span><button aria-label="Tranh sau">›</button>
        <button>Đóng</button></nav>`;
      const img = dialog.querySelector('img')!;
      const [prev, next, close] = dialog.querySelectorAll('button');
      let index = 0;
      const show = (delta: number) => {
        index = (index + delta + art.length) % art.length;
        const [file, label] = art[index];
        img.src = assetUrl(`/portraits/${file}.png`);
        img.alt = label;
        dialog.querySelector('span')!.textContent = label;
      };
      prev.onclick = () => show(-1);
      next.onclick = () => show(1);
      close.onclick = () => dialog.close();
      dialog.onclose = () => dialog.remove();
      this.el.append(dialog);
      show(0);
      dialog.showModal();
    };
    userIn.value = localStorage.getItem(USER_KEY) ?? '';
    (userIn.value ? passIn : userIn).focus();

    this.el.querySelectorAll<HTMLButtonElement>('.auth-tabs .tab').forEach((b) =>
      b.addEventListener('click', () => {
        register = b.dataset.m === 'register';
        this.el.querySelectorAll('.auth-tabs .tab').forEach((x) => x.classList.toggle('on', x === b));
        $('.reg-only').hidden = !register;
        passIn.autocomplete = register ? 'new-password' : 'current-password';
        go.textContent = register ? 'Tạo tài khoản' : 'Đăng nhập';
        errEl.textContent = '';
      }),
    );

    const submit = async () => {
      const user = userIn.value.trim().toLowerCase();
      if (!/^[a-z0-9_]{3,20}$/.test(user)) return void (errEl.textContent = 'Tên tài khoản 3–20 ký tự: chữ không dấu, số, gạch dưới.');
      if (passIn.value.length < 6) return void (errEl.textContent = 'Mật khẩu phải có ít nhất 6 ký tự.');
      if (register && passIn.value !== pass2In.value) return void (errEl.textContent = 'Hai lần nhập mật khẩu không khớp.');
      errEl.textContent = '';
      go.disabled = true;
      go.textContent = 'Đang kết nối...';
      try {
        const m = await this.request(
          { t: 'auth', v: PROTOCOL_VERSION, mode: register ? 'register' : 'login', user, pass: passIn.value },
          ['auth_ok', 'lobby_error', 'error'],
        );
        if (m.t === 'auth_ok') return this.authed(m, $<HTMLInputElement>('#auth-remember').checked);
        if (m.t === 'lobby_error' || m.t === 'error') errEl.textContent = m.message;
      } catch (e) {
        errEl.textContent = e instanceof Error ? e.message : String(e);
      }
      go.disabled = false;
      go.textContent = register ? 'Tạo tài khoản' : 'Đăng nhập';
    };
    go.addEventListener('click', () => void submit());
    for (const i of [userIn, passIn, pass2In]) i.addEventListener('keydown', (e) => e.key === 'Enter' && void submit());
  }

  // ---------- Chọn nhân vật ----------

  private showChars(error = ''): void {
    const card = (c: CharSummary) => {
      const s = getSect(c.sectId);
      return `
        <button class="char-card ${c.id === this.selected ? 'selected' : ''}" data-id="${c.id}" style="--sect:${sectColor(c.sectId)}">
          <span class="char-name">${esc(c.name)}</span>
          <span class="char-meta">${esc(s?.name ?? c.sectId)} · Cấp ${c.level} · ${esc(realmForLevel(c.level).name)}</span>
          <span class="char-meta">${c.guild ? `«${esc(c.guild)}»` : 'Chưa có bang'}${c.lastLoginAt ? ` · ${new Date(c.lastLoginAt).toLocaleDateString('vi-VN')}` : ' · Chưa vào game'}</span>
        </button>`;
    };
    const full = this.chars.length >= MAX_CHARS_PER_ACCOUNT;
    const cur = this.chars.find((c) => c.id === this.selected);
    this.el.innerHTML = `
      <div class="login-box panel chars-box">
        <h1>Vân Tiêu Lục</h1>
        <p class="subtitle">Tài khoản <b>${esc(this.user)}</b>${this.admin ? ' · <span class="admin-tag">quản trị</span>' : ''} · ${this.chars.length}/${MAX_CHARS_PER_ACCOUNT} nhân vật</p>
        <div class="chars-layout">
          ${previewHtml(cur ? `<b>${esc(cur.name)}</b><span>${esc(getSect(cur.sectId)?.name ?? cur.sectId)} · Cấp ${cur.level}</span>` : '<span>Chưa chọn nhân vật</span>')}
          <div class="chars-side">
            <div class="char-list">
              ${this.chars.map(card).join('')}
              ${full ? '' : `<button class="char-card new" id="char-new"><span class="char-name">+ Tạo nhân vật</span></button>`}
            </div>
            ${
              this.legacy > 0 && !full
                ? `<div class="claim"><span>Có ${this.legacy} nhân vật từ bản cũ (trước khi có tài khoản) chưa ai nhận.</span>
                   <input id="claim-name" maxlength="16" placeholder="Tên nhân vật cũ" spellcheck="false" /><button id="claim-go">Nhận về tài khoản</button></div>`
                : ''
            }
          </div>
        </div>
        <p class="error" id="chars-error">${esc(error)}</p>
        <div class="char-actions">
          <button id="char-logout">Đăng xuất</button>
          <button id="char-pass">Đổi mật khẩu</button>
          <button id="char-del" ${this.selected === null ? 'disabled' : ''}>Xóa nhân vật</button>
          <button class="primary" id="char-play" ${this.selected === null ? 'disabled' : ''}>Vào game</button>
        </div>
      </div>`;
    const $ = <T extends HTMLElement>(s: string) => this.el.querySelector<T>(s);
    const errEl = $('#chars-error')!;
    const showErr = (m: LobbyReply) => {
      if (m.t === 'lobby_error' || m.t === 'error') errEl.textContent = m.message;
    };
    // Xem trước nhân vật đang chọn theo `CharSummary.ap` (chuỗi lỗi thì dùng mặc định phái).
    const preview = this.mountPreview();
    const sect = cur && getSect(cur.sectId);
    if (preview) {
      if (cur && sect) preview.show(sect, sanitizeAppearance(cur.ap, cur.sectId).ap);
      else preview.clear();
    }

    this.el.querySelectorAll<HTMLButtonElement>('.char-card[data-id]').forEach((b) => {
      b.addEventListener('click', () => {
        this.selected = Number(b.dataset.id);
        this.showChars();
      });
      b.addEventListener('dblclick', () => void play());
    });
    $('#char-new')?.addEventListener('click', () => this.showCreate());
    $('#char-pass')!.addEventListener('click', () => this.showPassword());
    $('#claim-go')?.addEventListener('click', async () => {
      const name = $<HTMLInputElement>('#claim-name')!.value.trim();
      if (!name) return;
      const m = await this.request({ t: 'char_claim', name }, ['chars', 'lobby_error']).catch((e) => ({ t: 'error', message: String(e) }) as LobbyReply);
      showErr(m);
    });
    $('#char-logout')!.addEventListener('click', () => {
      const token = localStorage.getItem(TOKEN_KEY) ?? undefined;
      this.conn?.send({ t: 'logout', token });
      localStorage.removeItem(TOKEN_KEY);
      this.showAuth();
    });
    $('#char-del')!.addEventListener('click', async () => {
      const c = this.chars.find((x) => x.id === this.selected);
      if (!c) return;
      const typed = prompt(`Xóa vĩnh viễn ${c.name} (cấp ${c.level})? Không thể hoàn tác.\nGõ lại tên nhân vật để xác nhận:`);
      if (typed === null) return;
      const m = await this.request({ t: 'char_delete', id: c.id, confirm: typed }, ['chars', 'lobby_error']).catch(
        (e) => ({ t: 'error', message: String(e) }) as LobbyReply,
      );
      showErr(m);
    });
    const play = async () => {
      if (this.selected === null) return;
      const btn = $<HTMLButtonElement>('#char-play')!;
      btn.disabled = true;
      btn.textContent = 'Đang vào...';
      try {
        const m = await this.request({ t: 'play', id: this.selected }, ['welcome', 'lobby_error', 'error']);
        if (m.t === 'welcome') {
          localStorage.setItem(LAST_CHAR_KEY, String(this.selected));
          this.disposePreview(); // game dựng renderer riêng; không giữ hai context WebGL
          this.el.remove();
          this.onEnter(this.conn!, m);
          return;
        }
        showErr(m);
      } catch (e) {
        errEl.textContent = e instanceof Error ? e.message : String(e);
      }
      btn.disabled = false;
      btn.textContent = 'Vào game';
    };
    $('#char-play')!.addEventListener('click', () => void play());
  }

  // ---------- Đổi mật khẩu ----------

  private showPassword(): void {
    this.el.innerHTML = `
      <div class="login-box panel auth-box">
        <h1>Đổi mật khẩu</h1>
        <p class="subtitle">Tài khoản <b>${esc(this.user)}</b></p>
        <div class="pass-form"></div>
        <div class="char-actions"><button id="pass-back">Quay lại</button></div>
      </div>`;
    mountPasswordForm(this.el.querySelector('.pass-form')!, () => this.conn);
    this.el.querySelector<HTMLInputElement>('.pw-old')!.focus();
    this.el.querySelector('#pass-back')!.addEventListener('click', () => this.showChars());
  }

  // ---------- Tạo nhân vật ----------

  private showCreate(): void {
    this.el.innerHTML = `
      <div class="login-box panel create-box">
        <h1>Tạo nhân vật</h1>
        <p class="subtitle">Tài khoản <b>${esc(this.user)}</b></p>
        <div class="create-layout">
          <div class="create-col">
            <label class="field"><span>Tên nhân vật</span><input id="create-name" maxlength="16" autocomplete="off" spellcheck="false" placeholder="2–16 ký tự" /></label>
            <p class="hint">Tên là duy nhất trên server. Môn phái chọn một lần, không đổi được.</p>
            <div class="sects sects-list">
              ${SECTS.map(
                (s, i) => `
                <button class="sect ${i === 0 ? 'selected' : ''}" data-id="${s.id}" style="--sect:${sectColor(s.id)}">
                  <span class="sect-name">${s.name}</span>
                  <span class="sect-meta"><b class="faction-${s.faction}">${FACTION_NAMES[s.faction]}</b> · ${ROLE_NAMES[s.role]} · ${s.weapon}</span>
                  <span class="sect-desc">${s.description}</span>
                </button>`,
              ).join('')}
            </div>
          </div>
          ${previewHtml()}
          <div class="create-col ap-panel">
            <div class="ap-head"><span>Ngoại hình</span><button id="ap-random" title="Chọn ngẫu nhiên mọi tham số">🎲 Ngẫu nhiên</button></div>
            <div class="ap-row">
              <span class="ap-label">${APPEARANCE_FIELD_NAMES.gender}</span>
              <div class="ap-toggle"><button data-gender="male">Nam</button><button data-gender="female">Nữ</button></div>
            </div>
            ${stepHtml('face')}
            ${stepHtml('hair')}
            ${swatchHtml('hairColor', HAIR_COLORS)}
            ${swatchHtml('skin', SKIN_COLORS)}
            ${swatchHtml('eye', EYE_COLORS)}
            ${rangeHtml('height', HEIGHT_RANGE)}
            ${rangeHtml('build', BUILD_RANGE)}
            <p class="ap-gap" role="status" hidden></p>
          </div>
        </div>
        <p class="error" id="create-error"></p>
        <div class="char-actions">
          ${this.chars.length || this.legacy ? '<button id="create-back">Quay lại</button>' : '<button id="create-logout">Đăng xuất</button>'}
          <button class="primary" id="create-go">Tạo nhân vật</button>
        </div>
      </div>`;
    const $ = <T extends HTMLElement>(s: string) => this.el.querySelector<T>(s);
    const nameIn = $<HTMLInputElement>('#create-name')!;
    const errEl = $('#create-error')!;
    nameIn.focus();
    let state: CreatorState = initCreator(SECTS[0].id);
    const preview = this.mountPreview();
    const panel = $('.ap-panel')!;

    /** Vẽ lại ô chọn theo `state` và cập nhật model xem trước ngay (1.2). */
    const sync = () => {
      const { ap, sectId } = state;
      panel.querySelectorAll<HTMLButtonElement>('[data-gender]').forEach((b) => b.classList.toggle('on', b.dataset.gender === ap.gender));
      const face = panel.querySelector('.ap-step[data-k="face"] .ap-val')!;
      face.innerHTML = `${esc(faceLabel(ap.gender, ap.face))} <small>${ap.face + 1}/${FACES[ap.gender].length}</small>`;
      const hair = panel.querySelector('.ap-step[data-k="hair"] .ap-val')!;
      const sig = HAIRS[ap.gender][ap.hair]?.sectSignature === sectId;
      hair.innerHTML = `${esc(hairLabel(ap.gender, ap.hair))} <small>${ap.hair + 1}/${HAIRS[ap.gender].length}</small>${sig ? '<em class="ap-sig">đặc trưng phái</em>' : ''}`;
      panel.querySelectorAll<HTMLElement>('.swatches').forEach((box) => {
        const v = ap[box.dataset.k as keyof Appearance];
        box.querySelectorAll<HTMLButtonElement>('.swatch').forEach((b) => b.classList.toggle('selected', Number(b.dataset.i) === v));
      });
      panel.querySelectorAll<HTMLInputElement>('.ap-range').forEach((r) => {
        const v = ap[r.dataset.k as 'height' | 'build'];
        if (r.value !== String(v)) r.value = String(v);
        panel.querySelector(`.ap-num[data-k="${r.dataset.k}"]`)!.textContent = `${v}%`;
      });
      const gap = wardrobeGaps(sectId, ap), note = panel.querySelector<HTMLElement>('.ap-gap')!;
      note.hidden = !gap;
      note.textContent = gap ?? '';
      const sect = getSect(sectId);
      if (preview && sect) preview.show(sect, ap);
    };
    const update = (next: CreatorState) => {
      state = next;
      sync();
    };

    this.el.querySelectorAll<HTMLButtonElement>('.sect').forEach((btn) =>
      btn.addEventListener('click', () => {
        this.el.querySelectorAll('.sect').forEach((b) => b.classList.remove('selected'));
        btn.classList.add('selected');
        update(changeSect(state, btn.dataset.id!));
      }),
    );
    panel.querySelectorAll<HTMLButtonElement>('[data-gender]').forEach((b) =>
      b.addEventListener('click', () => update(setParam(state, 'gender', b.dataset.gender as Appearance['gender']))),
    );
    panel.querySelectorAll<HTMLElement>('.ap-step').forEach((box) => {
      const k = box.dataset.k as 'face' | 'hair';
      box.querySelectorAll<HTMLButtonElement>('[data-d]').forEach((b) =>
        b.addEventListener('click', () => {
          const n = (k === 'face' ? FACES : HAIRS)[state.ap.gender].length;
          update(setParam(state, k, cycle(state.ap[k], Number(b.dataset.d), n)));
        }),
      );
    });
    panel.querySelectorAll<HTMLElement>('.swatches').forEach((box) =>
      box.addEventListener('click', (e) => {
        const b = (e.target as HTMLElement).closest<HTMLButtonElement>('.swatch');
        if (b) update(setParam(state, box.dataset.k as keyof Appearance, Number(b.dataset.i)));
      }),
    );
    panel.querySelectorAll<HTMLInputElement>('.ap-range').forEach((r) =>
      r.addEventListener('input', () => update(setParam(state, r.dataset.k as 'height' | 'build', Number(r.value)))),
    );
    $('#ap-random')!.addEventListener('click', () => update(randomize(state, Math.random)));
    sync();
    $('#create-back')?.addEventListener('click', () => this.showChars());
    $('#create-logout')?.addEventListener('click', () => {
      this.conn?.send({ t: 'logout', token: localStorage.getItem(TOKEN_KEY) ?? undefined });
      localStorage.removeItem(TOKEN_KEY);
      this.showAuth();
    });
    const submit = async () => {
      const name = validateName(nameIn.value);
      if (!name) return void (errEl.textContent = 'Tên phải dài 2–16 ký tự, chỉ gồm chữ, số, khoảng trắng hoặc gạch dưới.');
      const before = new Set(this.chars.map((c) => c.id));
      try {
        // Thành công thì handler 'chars' đã chuyển sang màn hình chọn nhân vật; chọn sẵn nhân vật vừa tạo.
        const { sectId } = state;
        const ap = encodeAppearance(state.ap);
        const m = await this.request({ t: 'char_create', name, sectId, ap }, ['chars', 'lobby_error']);
        if (m.t === 'lobby_error') return void (errEl.textContent = m.message);
        const created = this.chars.find((c) => !before.has(c.id));
        if (created) {
          this.selected = created.id;
          this.showChars();
        }
      } catch (e) {
        errEl.textContent = e instanceof Error ? e.message : String(e);
      }
    };
    $('#create-go')!.addEventListener('click', () => void submit());
    nameIn.addEventListener('keydown', (e) => e.key === 'Enter' && void submit());
  }
}

export function showLobby(root: HTMLElement, url: string, onEnter: (conn: Connection, welcome: Welcome) => void): Lobby {
  return new Lobby(root, url, onEnter);
}
