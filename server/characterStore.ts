import { cleanSave } from './saveData';
import { readTravel } from '../shared/expeditions';
import { readField, type FieldSave } from '../shared/field';
import { readCultivation, type Cultivation } from '../shared/breakthrough';
import { readRoot, type ElementId } from '../shared/elements';
import { readKin, type Kin } from '../shared/kin';
import { readSketch } from '../shared/sketch';
import { readPath, type Path } from '../shared/path';
import { readJourney, type Journey } from '../shared/journey';
import { encodeAppearance, sanitizeAppearance, type Appearance } from '../shared/appearance';
import { emptyQuestLog, getQuest, savedQuestId, type QuestLog } from '../shared/data/quests';
import { sanitizeBag, sanitizeEnhance, sanitizeEquipment, type Bag, type EnhanceMap, type Equipment } from '../shared/inventory';
import type { CharSummary } from '../shared/protocol';
import { nameKey, nowIso, type Db } from './db';
import type { Logger } from './logger';

/**
 * Nhân vật lưu trong SQLite (bảng `characters`): cột id / tài khoản / tên, còn lại là JSON trong cột `data`.
 * Ghi trễ: `put` chỉ đánh dấu, `flush` ghi mọi nhân vật đã đổi trong một giao dịch (lưu tự động 30 s, khi thoát game, khi tắt server).
 */

export interface CharacterRecord {
  mounts?: string[];
  pets?: import('../shared/data/spiritPets').PetRecord[];
  activePet?: string | null;
  petReadyAt?: number;
  daily?: import('../shared/data/dailyQuests').DailyState;
  achievements?: import('../shared/data/achievements').AchievementView;
  bossRewards?: { date: string; count: number };
  dao?: string | null;
  skillLevels?: Record<string, number>;
  skillPoints?: number;
  skillResets?: number;
  sectRes?: number;
  sectResAt?: number;
  /** Id bền vững trong cơ sở dữ liệu (không đổi khi đổi tên, dùng cho bang hội...). */
  id: number;
  /** Tài khoản sở hữu; null = nhân vật cũ (trước khi có tài khoản) chưa ai nhận. */
  accountId: number | null;
  name: string;
  sectId: string;
  level: number;
  exp: number;
  x: number;
  y: number;
  z: number;
  createdAt: string;
  lastLoginAt: string;
  // Từ Milestone 3 (file cũ thiếu các trường này sẽ được bổ sung khi nạp)
  gold: number;
  bag: Bag;
  eq: Equipment;
  /** Từ Milestone 5: cấp cường hóa của món đang mặc. */
  enh: EnhanceMap;
  quests: QuestLog;
  travel?: import('../shared/expeditions').Travel;
  journey?: Journey;
  /** Linh mạch đã khai, thảo đã hái, ơn cũ; hồ sơ cũ chưa có. */
  field?: FieldSave;
  /** Tâm cảnh, số lần đột phá hụt, thương thế. Nhân vật cũ thiếu trường này nhận mức khởi đầu. */
  cult?: Cultivation;
  /** Hảo cảm và kỳ ngộ; hồ sơ cũ chưa có. */
  kin?: Kin;
  /** Yêu thú đã gặp và đã được Tố Lam vẽ; hồ sơ cũ chưa có. */
  sketch?: import('../shared/sketch').SketchSave;
  /** Pháp tướng và chí nguyện; hồ sơ cũ chưa có. */
  path?: Path;
  /** Linh căn. Thiếu = chưa thức tỉnh, được chọn miễn phí một lần (kể cả nhân vật cũ). */
  root?: ElementId;
  /** HP/MP lúc thoát; null = đầy. */
  hp: number | null;
  mp: number | null;
  /** Ngoại hình (chỉ số nguyên trong Appearance_Catalog). Nhân vật cũ thiếu trường này nhận Default_Appearance của phái. */
  ap: Appearance;
}

/**
 * Bổ sung trường còn thiếu và loại dữ liệu không hợp lệ (vật phẩm/nhiệm vụ đã bị xóa khỏi game).
 * Appearance thiếu hoặc không hợp lệ được thay bằng Default_Appearance của phái; không hợp lệ thì ghi cảnh báo kèm id (1.14, 16.6).
 */
export function migrateRecord(r: Partial<CharacterRecord> & { name: string }, log?: Logger): CharacterRecord {
  // id / accountId do CharacterStore gán từ cột trong cơ sở dữ liệu.
  const q = (r.quests ?? emptyQuestLog()) as QuestLog;
  const active: QuestLog['active'] = {};
  for (const [key, prog] of Object.entries(q.active ?? {})) {
    const id = savedQuestId(key);
    if (getQuest(id) && Array.isArray(prog)) active[id] = prog.map((v) => (Number.isFinite(v) ? v : 0));
  }
  const ap = sanitizeAppearance(r.ap, r.sectId ?? '');
  if (ap.replaced === 'invalid') {
    log?.warn(`Ngoại hình nhân vật ${r.name} (id ${r.id ?? '?'}) không hợp lệ, dùng ngoại hình mặc định của phái`, { id: r.id, ap: r.ap });
  }
  return {
    ...(r as CharacterRecord),
    ...cleanSave(r,log),
    ...(r.travel ? { travel: readTravel(r.travel) } : {}),
    ...(r.field ? { field: readField(r.field) } : {}),
    ...(r.journey ? { journey: readJourney(r.journey) } : {}),
    ...(r.cult ? { cult: readCultivation(r.cult) } : {}),
    ...(r.kin ? { kin: readKin(r.kin) } : {}),
    ...(r.sketch ? { sketch: readSketch(r.sketch) } : {}),
    ...(r.path ? { path: readPath(r.path) } : {}),
    root: readRoot(r.root) ?? undefined,
    id: r.id ?? 0,
    accountId: r.accountId ?? null,
    gold: Number.isFinite(r.gold) ? Math.max(0, Math.floor(r.gold!)) : 0,
    bag: sanitizeBag(r.bag),
    eq: sanitizeEquipment(r.eq),
    enh: sanitizeEnhance(r.enh, sanitizeEquipment(r.eq)),
    quests: { active, done: Array.isArray(q.done) ? q.done.filter(id => typeof id === 'string').map(savedQuestId).filter(id => getQuest(id)) : [] },
    hp: typeof r.hp === 'number' ? r.hp : null,
    mp: typeof r.mp === 'number' ? r.mp : null,
    ap: ap.ap,
  };
}

function parseJson(s: string | null): unknown {
  if (s === null) return undefined;
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}

export class CharacterStore {
  /** Nhân vật đã nạp (đang chơi hoặc vừa chơi). */
  private cache = new Map<number, CharacterRecord>();
  private dirty = new Set<number>();

  constructor(
    private db: Db,
    private log: Logger,
  ) {
    const n = (db.prepare('SELECT COUNT(*) AS n FROM characters').get() as { n: number }).n;
    log.info(`Có ${n} nhân vật trong cơ sở dữ liệu`);
  }

  private load(row: { id: number; account_id: number | null; name: string; data: string } | undefined): CharacterRecord | undefined {
    if (!row) return undefined;
    const cached = this.cache.get(row.id);
    if (cached) return cached;
    let data: Partial<CharacterRecord> = {};
    try {
      data = JSON.parse(row.data);
    } catch (e) {
      this.log.error(`Dữ liệu nhân vật ${row.name} (id ${row.id}) hỏng, dùng giá trị mặc định`, e);
    }
    const r = migrateRecord({ ...data, name: row.name, id: row.id }, this.log);
    r.id = row.id;
    r.accountId = row.account_id;
    this.cache.set(r.id, r);
    return r;
  }

  get(id: number): CharacterRecord | undefined {
    return this.cache.get(id) ?? this.load(this.db.prepare('SELECT id, account_id, name, data FROM characters WHERE id = ?').get(id) as never);
  }

  byName(name: string): CharacterRecord | undefined {
    return this.load(this.db.prepare('SELECT id, account_id, name, data FROM characters WHERE name_key = ?').get(nameKey(name)) as never);
  }

  nameTaken(name: string): boolean {
    return !!this.db.prepare('SELECT 1 FROM characters WHERE name_key = ?').get(nameKey(name));
  }

  /** Danh sách nhân vật của tài khoản (cho màn hình chọn nhân vật). Ưu tiên dữ liệu trong bộ nhớ nếu mới hơn. */
  list(accountId: number): CharSummary[] {
    const rows = this.db
      .prepare(
        `SELECT c.id, c.name, json_extract(c.data, '$.sectId') AS sectId, json_extract(c.data, '$.level') AS level,
                json_extract(c.data, '$.lastLoginAt') AS lastLoginAt, json(json_extract(c.data, '$.ap')) AS apJson, g.name AS guild
         FROM characters c LEFT JOIN guild_members m ON m.char_id = c.id LEFT JOIN guilds g ON g.id = m.guild_id
         WHERE c.account_id = ? ORDER BY c.id`,
      )
      .all(accountId) as (Omit<CharSummary, 'ap'> & { apJson: string | null })[];
    return rows.map(({ apJson, ...r }) => {
      const c = this.cache.get(r.id);
      // Nhân vật chưa nạp: lấy Appearance từ JSON đã lưu (thiếu/hỏng thì Default_Appearance, cảnh báo ghi khi nạp thật).
      const ap = c?.ap ?? sanitizeAppearance(parseJson(apJson), r.sectId ?? '').ap;
      return {
        ...r,
        level: c?.level ?? r.level ?? 1,
        guild: r.guild ?? null,
        lastLoginAt: c?.lastLoginAt ?? r.lastLoginAt ?? '',
        ap: encodeAppearance(ap),
      };
    });
  }

  count(accountId: number): number {
    return (this.db.prepare('SELECT COUNT(*) AS n FROM characters WHERE account_id = ?').get(accountId) as { n: number }).n;
  }

  /** Số nhân vật cũ chưa có chủ (nhập từ file JSON trước Milestone 7). */
  legacyCount(): number {
    return (this.db.prepare('SELECT COUNT(*) AS n FROM characters WHERE account_id IS NULL').get() as { n: number }).n;
  }

  /** Tạo nhân vật mới, ghi ngay. */
  create(accountId: number | null, rec: Omit<CharacterRecord, 'id' | 'accountId'>): CharacterRecord {
    const now = nowIso();
    const info = this.db
      .prepare('INSERT INTO characters (account_id, name, name_key, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(accountId, rec.name, nameKey(rec.name), JSON.stringify(rec), now, now);
    const r: CharacterRecord = { ...rec, id: Number(info.lastInsertRowid), accountId };
    this.cache.set(r.id, r);
    return r;
  }

  put(r: CharacterRecord): void {
    this.cache.set(r.id, r);
    this.dirty.add(r.id);
  }

  /** Gán nhân vật cũ chưa có chủ cho tài khoản. Trả về nhân vật nếu thành công. */
  claim(name: string, accountId: number): CharacterRecord | undefined {
    const r = this.byName(name);
    if (!r || r.accountId !== null) return undefined;
    this.db.prepare('UPDATE characters SET account_id = ? WHERE id = ? AND account_id IS NULL').run(accountId, r.id);
    r.accountId = accountId;
    return r;
  }

  delete(id: number): void {
    this.db.prepare('DELETE FROM characters WHERE id = ?').run(id);
    this.cache.delete(id);
    this.dirty.delete(id);
  }

  /** Bỏ khỏi bộ nhớ sau khi đã lưu (nhân vật thoát game). */
  evict(id: number): void {
    if (!this.dirty.has(id)) this.cache.delete(id);
  }

  /** Ghi mọi nhân vật đã đổi trong một giao dịch. */
  flush(): void {
    if (this.dirty.size === 0) return;
    const stmt = this.db.prepare('UPDATE characters SET data = ?, updated_at = ? WHERE id = ?');
    const now = nowIso();
    const ids = [...this.dirty];
    this.db.transaction(() => {
      for (const id of ids) {
        const r = this.cache.get(id);
        if (!r) continue;
        const { id: _id, accountId: _acc, ...data } = r;
        stmt.run(JSON.stringify(data), now, id);
      }
    })();
    this.dirty.clear();
    this.log.debug(`Đã lưu ${ids.length} nhân vật`);
  }
}
