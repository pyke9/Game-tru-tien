import { WATER_LEVEL } from '../../../shared/constants';
import { npcPlaces } from '../npcPlaces';
import { NPCS } from '../../../shared/data/npcs';
import { getQuest } from '../../../shared/data/quests';
import { destination, episodes } from '../../../shared/journey';
import type { Heightfield } from '../../../shared/terrain';
import { TRAILS } from '../../../shared/world/trails';
import { hits, type Rect } from '../entities/tagRules';
import { comfort, setComfort } from '../comfort';
import { glyph, type Glyph } from './icons';
import type { UiState } from './inventoryUi';
import { beastAt, beastButton, beastHtml } from './bestiary';
import { PLACES, windOf } from './places';
import { isComplete, npcMarker, objectiveText, questDestination } from './questUi';
import { GameWindow, esc } from './window';

const NPC_ICONS: Record<string, Glyph> = { van_hac: 'scroll', han_thiet: 'anvil', ba_to: 'pill', ly_tuan_son: 'banner', thanh_y: 'leaf', to_lam: 'scroll' };
const TEXELS = 512;
const ZOOM = [0.55, 6] as const;

/** Mục tiêu đang theo, để hiện cả trên danh sách lẫn trên bản đồ. */
export interface Goal {
  id: string;
  title: string;
  text: string;
  x: number;
  z: number;
  paused?: boolean;
}

/** Không phụ thuộc việc dẫn đường đang bật hay tắt. */
export function goalsOf(st: UiState, pos: { x: number; z: number }): Goal[] {
  const out: Goal[] = [];
  const j = st.me?.journey;
  if (j && (j.stage !== 'done' || j.trial)) {
    const d = destination(j);
    out.push({ id: 'journey', title: episodes[j.stage][0], text: j.paused ? 'Ngoại truyện đang tạm dừng' : 'Ngoại truyện', x: d.x, z: d.z, paused: j.paused });
  }
  for (const id of Object.keys(st.quests.active)) {
    const q = getQuest(id);
    const d = q && questDestination(st, q, pos);
    if (!q || !d) continue;
    out.push({ id, title: q.name, text: isComplete(st, q) ? `Về gặp ${d.label}` : q.objectives.map(objectiveText).join(', '), x: d.x, z: d.z });
  }
  return out;
}

interface Pin {
  key: string;
  cls: string;
  x: number;
  z: number;
  html: string;
  label: string;
  /** Nhỏ hơn thì giành chỗ trước. */
  rank: number;
  /** Chỉ hiện khi phóng tới mức này (điểm ảnh mỗi mét). */
  from: number;
}

export class MapWindow extends GameWindow {
  private view: HTMLElement;
  private canvas: HTMLCanvasElement;
  private pins: HTMLElement;
  private list: HTMLElement;
  private paper: HTMLCanvasElement | null = null;
  private scale = 1.6;
  private at = { x: 0, z: 0 };
  /** Đang bám theo người chơi; kéo bản đồ thì thôi. */
  private follow = true;
  private nodes = new Map<string, HTMLElement>();
  private next = 0;
  private listKey = '';
  private picked: string | null = null;
  /** Nơi có trang sổ quái đang mở trong cột bên. */
  private beast: string | null = null;

  constructor(
    root: HTMLElement,
    private st: UiState,
    private hf: Heightfield,
    private where: () => { x: number; z: number; yaw: number; party: { name: string; x: number; z: number }[] },
  ) {
    super(root, 'Bản đồ', 'map-window');
    this.body.innerHTML = `<div class="map-view"><canvas></canvas><div class="map-pins"></div>
      <div class="map-tools"><button data-act="me">Quanh tôi</button><button data-act="all">Toàn cảnh</button><button data-act="in" aria-label="Phóng to">＋</button><button data-act="out" aria-label="Thu nhỏ">－</button></div>
      <div class="map-north" aria-hidden="true">Bắc</div></div>
      <aside class="map-side"><label class="map-guide"><input type="checkbox" /> Mũi tên dẫn đường</label><div class="map-list"></div></aside>`;
    const q = <T extends HTMLElement>(s: string) => this.body.querySelector<T>(s)!;
    this.view = q('.map-view');
    this.canvas = q<HTMLCanvasElement>('canvas');
    this.pins = q('.map-pins');
    this.list = q('.map-list');
    q('.map-guide input').addEventListener('change', (e) => setComfort({ guide: (e.target as HTMLInputElement).checked }));
    this.body.addEventListener('click', (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-act],[data-goal],[data-beast]');
      if (!el) return;
      if (el.dataset.beast !== undefined) {
        this.beast = el.dataset.beast || null;
        this.list.scrollTop = 0;
        return this.draw();
      }
      const act = el.dataset.act;
      if (el.dataset.goal) this.look(el.dataset.goal);
      else if (act === 'me') [this.follow, this.scale] = [true, 1.6];
      else if (act === 'all') [this.follow, this.scale, this.at] = [false, ZOOM[0], { x: 0, z: 0 }];
      else this.zoom(act === 'in' ? 1.4 : 1 / 1.4);
      this.draw();
    });
    this.view.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.zoom(e.deltaY < 0 ? 1.18 : 1 / 1.18);
      this.draw();
    }, { passive: false });
    this.view.addEventListener('mousedown', (e) => {
      if ((e.target as HTMLElement).closest('button')) return;
      let [x, y] = [e.clientX, e.clientY];
      const move = (m: MouseEvent) => {
        this.follow = false;
        this.at.x -= (m.clientX - x) / this.scale;
        this.at.z -= (m.clientY - y) / this.scale;
        [x, y] = [m.clientX, m.clientY];
        this.draw();
      };
      const up = () => {
        window.removeEventListener('mousemove', move);
        window.removeEventListener('mouseup', up);
      };
      window.addEventListener('mousemove', move);
      window.addEventListener('mouseup', up);
      e.preventDefault();
    });
  }

  private zoom(k: number): void {
    this.scale = Math.max(ZOOM[0], Math.min(ZOOM[1], this.scale * k));
  }

  private look(id: string): void {
    const g = goalsOf(this.st, this.where()).find((x) => x.id === id);
    if (!g) return;
    this.follow = false;
    this.picked = id;
    this.at = { x: g.x, z: g.z };
    this.scale = Math.max(this.scale, 1.6);
    this.listKey = '';
  }

  render(): void {
    this.body.querySelector<HTMLInputElement>('.map-guide input')!.checked = comfort.guide;
    this.draw();
  }

  /** Gọi mỗi khung; chỉ vẽ khi cửa sổ mở, mười lần mỗi giây. */
  update(now: number): void {
    if (!this.isOpen || now < this.next) return;
    this.next = now + 100;
    this.render();
  }

  private draw(): void {
    if (!this.isOpen) return;
    const me = this.where();
    if (this.follow) this.at = { x: me.x, z: me.z };
    const w = this.view.clientWidth;
    const h = this.view.clientHeight;
    const limit = this.hf.half;
    this.at.x = Math.max(-limit, Math.min(limit, this.at.x));
    this.at.z = Math.max(-limit, Math.min(limit, this.at.z));
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    if (this.canvas.width !== Math.round(w * ratio) || this.canvas.height !== Math.round(h * ratio)) [this.canvas.width, this.canvas.height] = [Math.round(w * ratio), Math.round(h * ratio)];
    const ctx = this.canvas.getContext('2d')!;
    const s = this.scale;
    const sx = (x: number) => w / 2 + (x - this.at.x) * s;
    const sy = (z: number) => h / 2 + (z - this.at.z) * s;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.fillStyle = 'rgb(116, 146, 156)';
    ctx.fillRect(0, 0, w, h);
    this.paper ??= drawPaper(this.hf);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.paper, sx(-limit), sy(-limit), limit * 2 * s, limit * 2 * s);
    ctx.lineCap = ctx.lineJoin = 'round';
    for (const [color, extra] of [['#6b4a2a', 2], ['#e8cf9a', 0]] as const) {
      ctx.strokeStyle = color;
      for (const t of TRAILS) {
        ctx.lineWidth = Math.max(1.6, t.width * s * 0.7) + extra;
        ctx.beginPath();
        for (const [x, z] of t.pts) ctx.lineTo(sx(x), sy(z));
        ctx.stroke();
      }
    }
    const goals = goalsOf(this.st, me);
    this.place(this.collect(me, goals), sx, sy, w, h);
    this.drawList(goals, me);
  }

  private collect(me: ReturnType<MapWindow['where']>, goals: Goal[]): Pin[] {
    const pins: Pin[] = [
      { key: 'me', cls: 'me', x: me.x, z: me.z, label: '', rank: 0, from: 0, html: `<svg viewBox="0 0 24 24" style="transform:rotate(${Math.round((-me.yaw * 180) / Math.PI + 180)}deg)"><path d="M12 2 19 21l-7-4-7 4z"/></svg>` },
      ...goals.map((g): Pin => ({ key: 'g:' + g.id, cls: `goal${g.paused ? ' paused' : ''}${this.picked === g.id ? ' picked' : ''}`, x: g.x, z: g.z, label: g.title, rank: this.picked === g.id ? 1 : 2, from: 0, html: '<i></i>' })),
      ...me.party.map((p): Pin => ({ key: 'p:' + p.name, cls: 'ally', x: p.x, z: p.z, label: p.name, rank: 3, from: 0, html: '<i></i>' })),
    ];
    for (const n of NPCS) {
      const at = npcPlaces.at(n.id);
      const mark = npcMarker(this.st, n.id);
      const sign = mark === 'available' ? '!' : mark ? '?' : '';
      pins.push({
        key: 'n:' + n.id, cls: 'npc', x: at.x, z: at.z, label: n.name, rank: sign ? 4 : 6, from: sign ? 1.4 : 2.2,
        html: glyph(NPC_ICONS[n.id] ?? 'person') + (sign ? `<b class="qm ${mark}">${sign}</b>` : ''),
      });
    }
    for (const p of PLACES) {
      const far = p.levels && p.levels[0] > this.st.level + 3;
      pins.push({ key: p.id, cls: `place${p.levels ? ' hunt' : ''}${far ? ' far' : ''}`, x: p.x, z: p.z, label: p.name + (p.levels ? ` ${p.levels[0]}–${p.levels[1]}` : ''), rank: p.levels ? (far ? 7 : 5) : 4, from: 0, html: glyph(p.icon) });
    }
    return pins;
  }

  /** Đặt dấu; chữ nào đè lên chữ hoặc dấu quan trọng hơn thì ẩn chữ, dấu vẫn còn. */
  private place(pins: Pin[], sx: (x: number) => number, sy: (z: number) => number, w: number, h: number): void {
    const taken: Rect[] = [];
    const seen = new Set<string>();
    for (const p of pins.sort((a, b) => a.rank - b.rank)) {
      let [x, y] = [sx(p.x), sy(p.z)];
      const goal = p.key.startsWith('g:');
      // Đích ở ngoài khung thì ghim vào mép để không bao giờ mất.
      const out = x < 12 || y < 12 || x > w - 12 || y > h - 12;
      if (goal) [x, y] = [Math.max(14, Math.min(w - 14, x)), Math.max(14, Math.min(h - 14, y))];
      else if (out || this.scale < p.from) continue;
      const half = goal ? 9 : 13;
      const icon: Rect = { x0: x - half, x1: x + half, y0: y - half, y1: y + half };
      if (!goal && p.key !== 'me' && taken.some((t) => hits(icon, t, 7))) continue;
      seen.add(p.key);
      let el = this.nodes.get(p.key);
      if (!el) {
        el = document.createElement('div');
        this.pins.appendChild(el);
        this.nodes.set(p.key, el);
      }
      const html = `<span class="pin">${p.html}</span>${p.label ? `<span class="pin-name">${esc(p.label)}</span>` : ''}`;
      if (el.dataset.html !== html) {
        el.innerHTML = html;
        el.dataset.html = html;
        el.dataset.w = String((el.querySelector<HTMLElement>('.pin-name')?.offsetWidth ?? 0) + 4);
      }
      el.style.zIndex = String(20 - p.rank);
      el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
      const tw = Number(el.dataset.w);
      // Sát mép phải thì chữ nằm bên trái dấu.
      const left = x + half + tw > w - 4;
      const name: Rect = left ? { x0: x - half - tw, x1: x - half, y0: y - 9, y1: y + 9 } : { x0: x + half, x1: x + half + tw, y0: y - 9, y1: y + 9 };
      const room = !!p.label && !taken.some((t) => hits(name, t, 1));
      el.className = `map-pin ${p.cls}${out && goal ? ' edge' : ''}${room ? '' : ' bare'}${left ? ' left' : ''}`;
      taken.push(icon);
      if (room) taken.push(name);
    }
    for (const [key, el] of this.nodes) {
      if (seen.has(key)) continue;
      el.remove();
      this.nodes.delete(key);
    }
  }

  private drawList(goals: Goal[], me: { x: number; z: number }): void {
    const page = this.beast && beastAt(this.beast);
    if (page) return this.show(beastHtml(page, this.st.sketch));
    const near = PLACES.filter((p) => !p.levels || p.levels[0] <= this.st.level + 3)
      .map((p) => ({ p, d: Math.hypot(p.x - me.x, p.z - me.z) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 5);
    const far = (x: number, z: number) => {
      const d = Math.round(Math.hypot(x - me.x, z - me.z) / 5) * 5;
      return d < 10 ? 'ngay đây' : `${d} m về phía ${windOf(me, { x, z })}`;
    };
    const html = `<h4>Mục tiêu</h4>${goals.map((g) => `<button class="map-goal${this.picked === g.id ? ' on' : ''}" data-goal="${g.id}"><b>${esc(g.title)}</b><span>${esc(g.text)}</span><small>${far(g.x, g.z)}</small></button>`).join('') || '<p class="tip-meta">Chưa có mục tiêu. Người có dấu ! đang cần giúp.</p>'}
      <h4>Gần đây</h4>${near.map(({ p }) => `<div class="map-near"><span>${glyph(p.icon)}</span><div><b>${esc(p.name)}</b> <small>${far(p.x, p.z)}</small><p>${esc(p.sign)}</p>${beastButton(p.id)}</div></div>`).join('')}`;
    this.show(html);
  }

  private show(html: string): void {
    if (html === this.listKey) return;
    this.listKey = html;
    this.list.innerHTML = html;
  }
}

/** Vẽ địa hình một lần: nền giấy, núi tô bóng, đường đồng mức và mặt nước. */
function drawPaper(hf: Heightfield): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = TEXELS;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(TEXELS, TEXELS);
  const step = (hf.half * 2) / TEXELS;
  const hs = new Float32Array((TEXELS + 1) ** 2);
  for (let i = 0; i <= TEXELS; i++) for (let k = 0; k <= TEXELS; k++) hs[i * (TEXELS + 1) + k] = hf.heightAt(-hf.half + k * step, -hf.half + i * step);
  for (let i = 0; i < TEXELS; i++) for (let k = 0; k < TEXELS; k++) {
    const at = i * (TEXELS + 1) + k;
    const y = hs[at];
    const right = hs[at + 1];
    const down = hs[at + TEXELS + 1];
    let rgb: number[];
    if (y < WATER_LEVEL) {
      const deep = Math.min(1, (WATER_LEVEL - y) / 14);
      rgb = [150 - 34 * deep, 176 - 30 * deep, 176 - 20 * deep];
    } else {
      const up = Math.min(1, Math.max(0, (y - 18) / 70));
      const low = [186, 188, 140];
      const high = [203, 184, 150];
      const shade = Math.max(-0.34, Math.min(0.2, ((y - right) + (y - down)) * -0.16));
      rgb = low.map((v, n) => (v + (high[n] - v) * up) * (1 + shade));
      const band = (v: number) => Math.floor(v / 12);
      if (band(y) !== band(right) || band(y) !== band(down)) rgb = rgb.map((v) => v * 0.84);
    }
    if (y < WATER_LEVEL !== right < WATER_LEVEL || y < WATER_LEVEL !== down < WATER_LEVEL) rgb = [82, 92, 84];
    const o = (i * TEXELS + k) * 4;
    img.data[o] = rgb[0];
    img.data[o + 1] = rgb[1];
    img.data[o + 2] = rgb[2];
    img.data[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}
