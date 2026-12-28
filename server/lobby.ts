import type { WebSocket } from 'ws';
import { APPEARANCE_FIELD_NAMES, appearanceError, decodeAppearance } from '../shared/appearance';
import { PROTOCOL_VERSION } from '../shared/constants';
import { emptyQuestLog } from '../shared/data/quests';
import { getSect } from '../shared/data/sects';
import { emptyBag } from '../shared/inventory';
import { MAX_CHARS_PER_ACCOUNT, validateName, type ServerMessage } from '../shared/protocol';
import { passwordError, validateUsername, type Account, type AccountStore } from './accounts';
import type { CharacterRecord, CharacterStore } from './characterStore';
import { nameKey } from './db';
import type { Logger } from './logger';

export interface LobbyWorld {
  /** Nhân vật này đang trong game không. */
  isOnline(charId: number): boolean;
  /** Tài khoản này đang có nhân vật trong game không. */
  accountInGame(accountId: number): boolean;
  /** Nhân vật mất kết nối giữa trận, còn đứng trong thế giới: chủ của nó được vào lại ngay. */
  canResume(charId: number): boolean;
  /** Vị trí xuất hiện cho nhân vật mới. */
  plazaSpawn(): { x: number; y: number; z: number };
  /** Rời bang trước khi xóa nhân vật; trả lý do từ chối hoặc null. */
  beforeDeleteChar(charId: number, name: string): string | null;
}

export interface LobbyOptions {
  dev: boolean;
  /** Mọi tài khoản đều là quản trị (chỉ dùng cho kiểm thử). */
  adminAll?: boolean;
}

/** Đăng ký: tối đa chừng này tài khoản mỗi địa chỉ IP trong 10 phút. */
const REGISTER_PER_IP = 5;
const REGISTER_WINDOW_MS = 10 * 60_000;

/**
 * Sảnh: mọi thứ trước khi vào thế giới — đăng nhập / đăng ký / token, danh sách nhân vật, tạo / xóa / nhận nhân vật cũ.
 * Mỗi kết nối có một LobbyConn; khi người chơi chọn nhân vật, `onPlay` trao kết nối cho World.
 */
export class Lobby {
  private registers = new Map<string, number[]>();

  constructor(
    private accounts: AccountStore,
    private chars: CharacterStore,
    private world: LobbyWorld,
    private opts: LobbyOptions,
    private log: Logger,
  ) {
    accounts.pruneTokens();
  }

  connection(ws: WebSocket, ip: string, onPlay: (record: CharacterRecord, account: Account) => void): LobbyConn {
    return new LobbyConn(this, ws, ip, onPlay);
  }

  // ---------- Dùng bởi LobbyConn ----------

  get o(): LobbyOptions {
    return this.opts;
  }
  get acc(): AccountStore {
    return this.accounts;
  }
  get store(): CharacterStore {
    return this.chars;
  }
  get w(): LobbyWorld {
    return this.world;
  }
  get logger(): Logger {
    return this.log;
  }

  registerAllowed(ip: string): boolean {
    const now = Date.now();
    const list = (this.registers.get(ip) ?? []).filter((t) => now - t < REGISTER_WINDOW_MS);
    if (list.length >= REGISTER_PER_IP) return false;
    list.push(now);
    this.registers.set(ip, list);
    return true;
  }
}

export class LobbyConn {
  account: Account | null = null;
  /** Đang băm mật khẩu (bất đồng bộ): bỏ qua tin nhắn khác cho tới khi xong. */
  private busy = false;

  constructor(
    private lobby: Lobby,
    private ws: WebSocket,
    private ip: string,
    private onPlay: (record: CharacterRecord, account: Account) => void,
  ) {}

  private send(msg: ServerMessage): void {
    if (this.ws.readyState === this.ws.OPEN) this.ws.send(JSON.stringify(msg));
  }

  private err(code: string, message: string): void {
    this.send({ t: 'lobby_error', code, message });
  }

  private sendChars(): void {
    this.send({ t: 'chars', chars: this.lobby.store.list(this.account!.id), legacy: this.lobby.store.legacyCount() });
  }

  private authed(account: Account, token?: string): void {
    if (this.lobby.o.adminAll) account = { ...account, admin: true };
    this.account = account;
    this.send({
      t: 'auth_ok',
      user: account.username,
      token,
      admin: account.admin,
      chars: this.lobby.store.list(account.id),
      legacy: this.lobby.store.legacyCount(),
    });
    this.lobby.logger.info(`Đăng nhập tài khoản ${account.username}`, { ip: this.ip, admin: account.admin, token: !token });
  }

  async handle(msg: Record<string, unknown>): Promise<void> {
    if (this.busy) return;
    if (msg.t === 'auth') {
      this.busy = true;
      try {
        await this.auth(msg);
      } finally {
        this.busy = false;
      }
      return;
    }
    if (!this.account) return;
    switch (msg.t) {
      case 'logout':
        if (typeof msg.token === 'string') this.lobby.acc.revoke(msg.token);
        this.lobby.logger.info(`Đăng xuất ${this.account.username}`);
        this.account = null;
        return;
      case 'char_create':
        return this.create(msg.name, msg.sectId, msg.ap);
      case 'char_delete':
        return this.remove(msg.id, msg.confirm);
      case 'char_claim':
        return this.claim(msg.name);
      case 'play':
        return this.play(msg.id);
      case 'change_pass':
        this.busy = true;
        try {
          await this.changePass(msg.old, msg.pass);
        } finally {
          this.busy = false;
        }
        return;
    }
  }

  /** Đổi mật khẩu; dùng được cả khi đang trong game (World chuyển tin này sang đây). */
  async changePass(oldRaw: unknown, passRaw: unknown): Promise<void> {
    if (!this.account || typeof oldRaw !== 'string' || typeof passRaw !== 'string') return;
    const reply = (ok: boolean, message: string, token?: string) => this.send({ t: 'pass_result', ok, message, token });
    const why = passwordError(passRaw);
    if (why) return reply(false, why);
    if (oldRaw === passRaw) return reply(false, 'Mật khẩu mới phải khác mật khẩu cũ.');
    const r = await this.lobby.acc.changePassword(this.account.id, oldRaw, passRaw, [`u:${this.account.username}`, `ip:${this.ip}`]);
    if (r === 'locked') return reply(false, 'Sai mật khẩu nhiều lần, hãy đợi 1 phút rồi thử lại.');
    if (r === 'bad') {
      this.lobby.logger.info(`Đổi mật khẩu sai mật khẩu cũ: ${this.account.username}`, { ip: this.ip });
      return reply(false, 'Mật khẩu hiện tại không đúng.');
    }
    reply(true, 'Đã đổi mật khẩu. Các máy khác đã "ghi nhớ đăng nhập" sẽ phải đăng nhập lại.', this.lobby.acc.issueToken(this.account.id));
  }

  /** Người chơi rời thế giới về sảnh: gửi lại danh sách nhân vật. */
  returned(): void {
    if (this.account) this.sendChars();
  }

  private async auth(msg: Record<string, unknown>): Promise<void> {
    if (msg.v !== PROTOCOL_VERSION) {
      this.send({ t: 'error', code: 'version', message: 'Phiên bản client không khớp server. Hãy tải lại trang.' });
      this.ws.close();
      return;
    }
    if (this.account) return;
    const acc = this.lobby.acc;
    if (msg.mode === 'token') {
      const a = acc.byToken(msg.token);
      if (!a) return this.err('bad_token', 'Phiên đăng nhập đã hết hạn, hãy đăng nhập lại.');
      return this.authed(a);
    }
    const user = validateUsername(msg.user);
    if (!user) return this.err('bad_user', 'Tên tài khoản 3–20 ký tự: chữ không dấu, số, gạch dưới.');
    if (typeof msg.pass !== 'string') return;
    if (msg.mode === 'register') {
      const why = passwordError(msg.pass);
      if (why) return this.err('bad_pass', why);
      if (!this.lobby.registerAllowed(this.ip)) return this.err('rate', 'Đăng ký quá nhiều tài khoản, hãy thử lại sau.');
      // Bản phát triển: tài khoản đầu tiên của server là quản trị (dùng được lệnh dev).
      const first = this.lobby.o.dev && acc.count() === 0;
      const a = await acc.register(user, msg.pass, first);
      if (a === 'taken') return this.err('taken', 'Tên tài khoản đã có người dùng.');
      return this.authed(a, acc.issueToken(a.id));
    }
    if (msg.mode === 'login') {
      const a = await acc.login(user, msg.pass, [`u:${user}`, `ip:${this.ip}`]);
      if (a === 'locked') return this.err('locked', 'Sai mật khẩu nhiều lần, hãy đợi 1 phút rồi thử lại.');
      if (a === 'bad') {
        this.lobby.logger.info(`Đăng nhập sai: ${user}`, { ip: this.ip });
        return this.err('bad_login', 'Sai tên tài khoản hoặc mật khẩu.');
      }
      return this.authed(a, acc.issueToken(a.id));
    }
  }

  private create(nameRaw: unknown, sectRaw: unknown, apRaw: unknown): void {
    const store = this.lobby.store;
    const name = validateName(nameRaw);
    if (!name) return this.err('bad_name', 'Tên phải dài 2–16 ký tự, chỉ gồm chữ, số, khoảng trắng hoặc gạch dưới.');
    const sect = typeof sectRaw === 'string' ? getSect(sectRaw) : undefined;
    if (!sect) return this.err('bad_sect', 'Môn phái không hợp lệ.');
    // Appearance (1.5, 1.6): thiếu hoặc giải mã lỗi là lỗi định dạng; sau đó kiểm từng tham số trong Appearance_Catalog.
    const ap = decodeAppearance(apRaw);
    if (!ap) return this.err('bad_appearance', 'Ngoại hình không hợp lệ (định dạng).');
    const bad = appearanceError(ap);
    if (bad) {
      return this.err('bad_appearance', bad === 'format' ? 'Ngoại hình không hợp lệ (định dạng).' : `${APPEARANCE_FIELD_NAMES[bad]} không hợp lệ.`);
    }
    if (store.count(this.account!.id) >= MAX_CHARS_PER_ACCOUNT) return this.err('max_chars', `Mỗi tài khoản tối đa ${MAX_CHARS_PER_ACCOUNT} nhân vật.`);
    if (store.nameTaken(name)) return this.err('name_taken', `Tên "${name}" đã có người dùng.`);
    const spawn = this.lobby.w.plazaSpawn();
    const now = new Date().toISOString();
    store.create(this.account!.id, {
      name, sectId: sect.id, level: 1, exp: 0, x: spawn.x, y: spawn.y, z: spawn.z, createdAt: now, lastLoginAt: '',
      gold: 0, bag: emptyBag(), eq: {}, enh: {}, quests: emptyQuestLog(), hp: null, mp: null, ap,
      journey: { stage: 'alarm' },
    });
    this.lobby.logger.info(`${this.account!.username} tạo nhân vật ${name} (${sect.id})`);
    this.sendChars();
  }

  private own(idRaw: unknown): CharacterRecord | null {
    const r = typeof idRaw === 'number' ? this.lobby.store.get(idRaw) : undefined;
    return r && r.accountId === this.account!.id ? r : null;
  }

  private remove(idRaw: unknown, confirm: unknown): void {
    const r = this.own(idRaw);
    if (!r) return;
    if (typeof confirm !== 'string' || nameKey(confirm.trim()) !== nameKey(r.name)) {
      return this.err('confirm', 'Gõ đúng tên nhân vật để xác nhận xóa.');
    }
    if (this.lobby.w.isOnline(r.id)) return this.err('online', 'Nhân vật đang trong game.');
    const why = this.lobby.w.beforeDeleteChar(r.id, r.name);
    if (why) return this.err('guild_leader', why);
    this.lobby.store.delete(r.id);
    this.lobby.logger.info(`${this.account!.username} xóa nhân vật ${r.name} (id ${r.id}, cấp ${r.level})`);
    this.sendChars();
  }

  private claim(nameRaw: unknown): void {
    const store = this.lobby.store;
    if (typeof nameRaw !== 'string') return;
    if (store.count(this.account!.id) >= MAX_CHARS_PER_ACCOUNT) return this.err('max_chars', `Mỗi tài khoản tối đa ${MAX_CHARS_PER_ACCOUNT} nhân vật.`);
    const r = store.claim(nameRaw, this.account!.id);
    if (!r) return this.err('claim', 'Không có nhân vật cũ nào chưa có chủ mang tên này.');
    this.lobby.logger.info(`${this.account!.username} nhận nhân vật cũ ${r.name} (id ${r.id})`);
    this.sendChars();
  }

  private play(idRaw: unknown): void {
    const r = this.own(idRaw);
    if (!r) return this.err('no_char', 'Không tìm thấy nhân vật.');
    const resume = this.lobby.w.canResume(r.id);
    if (!resume && this.lobby.w.isOnline(r.id)) return this.err('online', 'Nhân vật này đang trực tuyến.');
    if (!resume && this.lobby.w.accountInGame(this.account!.id)) return this.err('account_online', 'Tài khoản đang có nhân vật khác trong game.');
    this.onPlay(r, this.account!);
  }
}
