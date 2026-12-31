import type { StatusType } from '../../../shared/combat';
import type { ItemDef } from '../../../shared/data/items';
import type { SkillDef } from '../../../shared/data/skills';
import { photo, skillPhoto } from './jadeIcons';
import { ELEMENTS, skillElement, type ElementId } from '../../../shared/elements';

/**
 * Bộ biểu tượng dùng chung: nét bút một màu trên nền mực, khung 48 × 48.
 * Màu nền ô lấy theo hệ ngũ hành hoặc độ hiếm (style.css), hình chỉ dùng currentColor.
 * Phần tử có class "f" tô đặc, còn lại vẽ nét.
 */

/** Một lưỡi kiếm mũi hướng lên, cắm tại (24, 42), xoay `deg` độ. */
const blade = (deg: number, len = 30): string =>
  `<path class="f" transform="rotate(${deg} 24 42)" d="M24 ${42 - len}l3 6-1.4 ${len - 10}h-3.2L21 ${48 - len}z"/>`;
const wisp = (x: number, y: number, s: number): string =>
  `<path class="f" transform="translate(${x} ${y}) scale(${s})" d="M0-14c1 5 8 7 8 15 0 6-4 10-8 10s-8-4-8-10c0-4 3-5 4-9 1 2 2 3 3 3 1-3 0-6 1-9z"/>`;
const spin = (n: number, f: (deg: number) => string, from = 0): string => Array.from({ length: n }, (_, i) => f(from + (360 / n) * i)).join('');

const GLYPHS = {
  // ---------- Binh khí ----------
  sword: '<path class="f" d="M41 6 38 17 21 33l-6-6L31 10z"/><path d="m11 25 12 12M16 32l-8 8"/>',
  slashes: '<path class="f" d="M6 24C18 23 29 16 35 5c0 13-12 24-29 19zM11 34c13-1 24-8 30-19 0 14-13 25-30 19zM18 43c10-1 18-6 23-15 0 11-10 19-23 15z"/>',
  flySword: '<path class="f" d="M44 12 35 25 22 31l-3-5 11-10z"/><path d="m16 21 7 13M5 28l8-3M4 36l12-5M10 43l9-6"/>',
  swordRing: `<circle cx="24" cy="24" r="8"/>${spin(6, (d) => `<path class="f" transform="rotate(${d} 24 24)" d="m24 2 3 6-3 6-3-6z"/>`)}`,
  swordFan: [-56, -28, 0, 28, 56].map((d) => blade(d, d ? 30 : 38)).join(''),
  swordRain: '<path class="f" d="m12 4 3 4-2 15h-2L9 8zM24 14l3 4-2 17h-2l-2-17zM36 4l3 4-2 15h-2L33 8z"/><path d="M8 40c10-4 22-4 32 0M12 30v3M36 30v3"/>',
  swordSquare: `<rect x="10" y="10" width="28" height="28" transform="rotate(45 24 24)"/>${spin(4, (d) => `<path class="f" transform="rotate(${d} 24 24)" d="m24 8 3 5-2 9h-2l-2-9z"/>`)}`,
  swordShield: '<path d="M24 5l15 5v12c0 10-6 16-15 21C15 38 9 32 9 22V10z"/><path class="f" d="m24 11 3 5-1.5 14h-3L21 16z"/><path d="M18 30h12"/>',
  swordHeart: '<path d="M24 41C9 31 5 23 8 15c3-7 12-7 16 0 4-7 13-7 16 0 3 8-1 16-16 26z"/><path class="f" d="m24 13 2.5 4L25 31h-2l-1.5-14z"/>',
  swordStar: '<path class="f" d="M43 5 36 21 14 38l-4-4 17-22z"/><path d="M9 6v10M4 11h10M36 32v8M32 36h8M20 5v4M18 7h4"/>',
  armorBreak: '<path d="M10 8l13-3 4 11-6 6 7 6-5 14C13 38 9 32 9 22zM31 7l8 3v12c0 8-3 13-9 18l3-12-5-6 5-7z"/>',
  staff: '<path d="M8 41 28 20"/><circle cx="33" cy="14" r="9"/><circle cx="41" cy="20" r="3"/><circle cx="26" cy="8" r="3"/><path class="f" d="m33 9 4 5-4 5-4-5z"/>',
  staffTwin: '<path d="M8 40 38 10M8 10l30 30"/><path class="f" d="m38 4 6 6-6 6-6-6zM10 4l6 6-6 6-6-6z"/><path d="M24 34v8M18 42h12"/>',
  daggers: '<path class="f" d="M41 6 36 20 25 30l-4-4 10-12zM7 6l5 14 11 10 4-4-10-12z"/><path d="m18 24 10 10M30 24 20 34M26 34l7 8M22 34l-7 8"/>',
  daggerBack: '<path class="f" d="m24 4 5 8-2 17h-6l-2-17z"/><path d="M15 29h18M24 29v13"/><path d="M8 12c-3 8-2 16 3 23M40 12c3 8 2 16-3 23"/>',
  daggerStorm: spin(5, (d) => `<path class="f" transform="rotate(${d} 24 24)" d="M24 2c5 5 5 11 1 17-1-6-3-11-1-17z"/>`) + '<circle cx="24" cy="24" r="4"/>',
  bladeFlurry: '<path d="M6 14c12-6 25-6 36 0M6 24c12-6 25-6 36 0M6 34c12-6 25-6 36 0"/><path class="f" d="m42 8 3 9-9-2zM42 18l3 9-9-2zM42 28l3 9-9-2z"/>',
  moonBlade: '<path class="f" d="M30 4C16 5 7 14 7 25s9 19 20 19c6 0 10-2 14-5-13 2-23-5-23-16C18 14 23 8 30 4z"/><path d="M40 6 26 33"/>',

  // ---------- Pháp thuật, trận ----------
  palm: '<rect x="9" y="7" width="30" height="34" rx="4"/><path d="M16 15h16M16 15v18h16V24H23M32 15v5"/>',
  talisman: '<path d="M14 5h20v38l-5-4-5 4-5-4-5 4z"/><path d="M19 12h10M24 12v18M19 19c0 6 10 4 10 10M19 29h4"/>',
  talismanFire: '<path d="M8 10h17v32l-4-3-4 3-4-3-5 3z"/><path d="M12 17h9M16 17v14"/><path class="f" d="M34 8c1 6 8 9 8 18 0 6-4 10-8 10s-8-4-8-10c0-4 3-6 4-9 1 2 2 3 2 3 2-4 1-8 2-12z"/>',
  talismanBolt: '<path d="M8 6h18v36l-4-3-5 3-4-3-5 3z"/><path d="M12 13h10M17 13v18"/><path class="f" d="M38 8 28 26h7l-4 15 13-20h-8z"/>',
  talismanSeal: '<path d="M14 5h20v38l-5-4-5 4-5-4-5 4z"/><path d="m17 13 14 16M31 13 17 29"/>',
  talismanWind: '<path d="M7 9h16v30l-4-3-4 3-4-3-4 3z"/><path d="M11 16h8M15 16v12M27 17h9a4 4 0 1 0-4-4M27 25h14M27 33h9a4 4 0 1 1-4 4"/>',
  talismanGuard: '<path d="M24 4l16 6v12c0 10-6 17-16 22C14 39 8 32 8 22V10z"/><path d="M18 14h12M24 14v18M18 21c0 5 12 3 12 9"/>',
  bagua: '<path d="M16 5h16l11 11v16L32 43H16L5 32V16z"/><path d="M17 12h14M17 36h14M12 17v14M36 17v14"/><circle cx="24" cy="24" r="6"/><circle class="f" cx="24" cy="24" r="2.5"/>',
  baguaLock: '<path d="M16 5h16l11 11v16L32 43H16L5 32V16z"/><rect class="f" x="16" y="22" width="16" height="12" rx="2"/><path d="M19 22v-4a5 5 0 0 1 10 0v4"/>',
  trap: '<circle cx="24" cy="24" r="18"/><path d="M24 6 39.6 33H8.400z"/><circle class="f" cx="24" cy="25" r="4"/>',
  maze: '<path d="M24 24c0-4 6-4 6 1 0 7-12 7-12-1 0-11 18-11 18 1 0 14-24 14-24-2C12 8 31 4 39 14"/>',
  breakArray: '<circle cx="24" cy="24" r="18" stroke-dasharray="19 9"/><path class="f" d="M27 8 15 27h8l-3 14 13-20h-8z"/>',
  fiveRing: spin(5, (d) => `<circle class="f" transform="rotate(${d} 24 24)" cx="24" cy="9" r="5"/>`) + '<path d="m24 9 9 27-23-17h28L15 36z"/>',
  storm: '<path d="M13 23a8 8 0 1 1 3-15 10 10 0 0 1 18 2 7 7 0 1 1 1 13"/><path class="f" d="m26 16-9 14h6l-3 13 12-17h-7z"/><path d="m11 30-3 6M38 30l-3 6"/>',
  spiritArray: '<ellipse cx="24" cy="35" rx="19" ry="7"/><ellipse cx="24" cy="35" rx="9" ry="3"/><path d="M24 27V8M17 15l7-8 7 8M12 26v-7M36 26v-7"/>',
  stars: '<path class="f" d="m24 5 3 8 8 3-8 3-3 8-3-8-8-3 8-3z"/><circle class="f" cx="9" cy="33" r="3"/><circle class="f" cx="22" cy="39" r="3"/><circle class="f" cx="36" cy="33" r="3"/><circle class="f" cx="41" cy="22" r="2.5"/><path d="m9 33 13 6 14-6 5-11"/>',

  // ---------- Thân pháp, hộ thể ----------
  wind: '<path d="M5 17h23a6 6 0 1 0-6-6M5 25h32a6 6 0 1 1-6 6M5 33h14a5 5 0 1 1-5 5"/>',
  cloudStep: '<path d="M12 40a6 6 0 0 1 1-12 9 9 0 0 1 17-3 7 7 0 1 1 5 15z"/><path d="m16 15 8-8 8 8M24 8v11"/>',
  shield: '<path d="M24 4l16 6v12c0 10-6 17-16 22C14 39 8 32 8 22V10z"/><path class="f" d="M24 11v26c-6-4-10-8-10-15v-7z"/>',
  ironSkin: '<path d="M24 4 41 14v20L24 44 7 34V14z"/><path d="M24 13l9 5.500v11L24 35l-9-5.500v-11z"/><path d="M24 4v9M41 14l-8 4.500M41 34l-8-4.500M24 44v-9M7 34l8-4.500M7 14l8 4.5"/>',
  mountain: '<path class="f" d="M4 39 18 12l7 12 5-7 14 22z"/><path d="M8 8c4-3 8-3 12 0M30 8h9"/>',
  guardian: '<path d="M18 9l12 4v9c0 8-5 13-12 17C11 35 6 30 6 22v-9z"/><path class="f" d="M33 9l9 3.500v9c0 8-5 13-11 17-2-1-4-2-5-4 6-4 9-8 9-14V11z"/>',
  goldBody: `<circle cx="24" cy="24" r="8"/>${spin(8, (d) => `<path class="f" transform="rotate(${d} 24 24)" d="m24 4 3 7h-6z"/>`)}<path class="f" d="m24 19 4 5-4 5-4-5z"/>`,
  bell: '<path d="M24 8c9 0 12 7 12 16 0 5 1 8 4 11H8c3-3 4-6 4-11 0-9 3-16 12-16z"/><path class="f" d="M20 38h8a4 4 0 0 1-8 0z"/><path d="M24 4v4M14 26h20M3 14c-1 3-1 6 0 9M45 14c1 3 1 6 0 9"/>',
  rebound: '<path d="M24 6l13 5v10c0 8-5 14-13 18-8-4-13-10-13-18V11z"/><path d="m3 24 14 0M12 19l5 5-5 5M45 24H31M36 19l-5 5 5 5"/>',
  dragon: '<path class="f" d="M10 5c-4 14 0 27 11 38-3-14-4-26-11-38zM24 4c-4 12-2 25 6 37 1-14-1-26-6-37zM37 6c-3 10-3 20 3 30 4-11 3-21-3-30z"/><path d="M6 44h34"/>',

  // ---------- Âm luật, trị thương ----------
  sound: '<path class="f" d="M8 19v10h7l10 8V11l-10 8z"/><path d="M31 17c4 4 4 10 0 14M36 11c8 8 8 18 0 26"/>',
  soundBlade: '<path class="f" d="M14 6c16 4 24 20 14 36 2-14-3-26-14-36z"/><path d="M6 14c8 5 12 14 9 24M36 10c6 8 7 18 3 28"/>',
  leaf: '<path class="f" d="M40 6C18 6 8 16 10 34c14 3 27-6 30-28z"/><path class="cut" d="M32 14C22 20 16 27 12 34"/><path d="M12 34l-5 8"/>',
  wave: '<path d="M4 17c7-8 13-8 20 0s13 8 20 0M4 27c7-8 13-8 20 0s13 8 20 0M4 37c7-8 13-8 20 0s13 8 20 0"/>',
  drop: '<path class="f" d="M24 4c9 12 14 18 14 25a14 14 0 0 1-28 0c0-7 5-13 14-25z"/><path class="cut" d="M17 29a7 7 0 0 0 6 8"/>',
  mirror: '<circle cx="24" cy="20" r="15"/><path d="M24 35v8M16 43h16M16 22c2-6 6-9 11-10M19 27l11-11"/>',
  dew: '<path d="M17 20h14l5 12c0 6-5 11-12 11s-12-5-12-11zM15 15h18"/><path class="f" d="M24 2c3 4 4 6 4 8a4 4 0 0 1-8 0c0-2 1-4 4-8zM24 26l3 4-3 5-3-5z"/>',
  lotus: '<path class="f" d="M24 8c7 8 7 18 0 27-7-9-7-19 0-27z"/><path d="M14 14c-2 9 1 17 10 21M34 14c2 9-1 17-10 21M5 23c1 8 8 13 19 12M43 23c-1 8-8 13-19 12M10 42h28"/>',
  revive: '<path d="M24 42V24M24 30c-9 0-13-5-14-12 9 0 13 4 14 12zM24 24c0-9 5-13 14-14 0 9-5 14-14 14z"/><path d="M8 42h32M15 8l-3-3M24 7V3M33 6l2-3"/>',
  drum: '<ellipse cx="24" cy="14" rx="16" ry="7"/><path d="M8 14v18c0 9 32 9 32 0V14M8 22l8 14M40 22l-8 14M20 38l4-18 4 18"/>',
  windSong: '<path d="M18 36V10l18-4v26"/><circle class="f" cx="13" cy="36" r="5"/><circle class="f" cx="31" cy="32" r="5"/><path d="M4 16h8M3 23h9M40 38h5M37 43h6"/>',
  zither: '<path d="M4 31 38 8c4-1 7 3 5 6L12 40c-5 1-9-5-8-9z"/><path d="m11 35 29-23M8 33l30-23M31 12l4 6M14 25l5 6"/>',
  dream: '<path d="M6 24c10-14 26-14 36 0-10 14-26 14-36 0z"/><path d="M24 24c0-3 4-3 4 1 0 5-9 5-9-1 0-7 12-7 12 1"/>',
  brokenString: '<path d="M6 12h36M6 36h36M6 24h11l4-6M42 24H31l-4 6"/><path class="f" d="m22 16 7 8h-4l3 9-8-9h4z"/>',
  ambush: `<circle class="f" cx="24" cy="24" r="4"/>${spin(8, (d) => `<path transform="rotate(${d} 24 24)" d="M24 3v9M21 9l3 4 3-4"/>`)}`,
  halo: `<circle cx="24" cy="26" r="9"/>${spin(12, (d) => `<path transform="rotate(${d} 24 26)" d="M24 12V6"/>`)}<path class="f" d="M24 20c4 4 4 8 0 12-4-4-4-8 0-12z"/>`,
  calm: '<circle cx="24" cy="24" r="18"/><path class="f" d="M24 6a9 9 0 0 1 0 18 9 9 0 0 0 0 18 18 18 0 0 1 0-36z"/><circle class="f" cx="24" cy="33" r="2.5"/>',
  wheel: `<circle cx="24" cy="24" r="17"/><circle cx="24" cy="24" r="5"/>${spin(8, (d) => `<path transform="rotate(${d} 24 24)" d="M24 19V3"/>`)}`,

  // ---------- Hồn, huyết, độc ----------
  soul: wisp(24, 27, 1.5) + '<path d="M9 12c-3 4-4 8-3 13M39 12c3 4 4 8 3 13"/>',
  soulBolt: wisp(32, 17, 1.05) + '<path d="M22 24 6 40M28 31 16 43M17 18 5 30"/>',
  curse: '<path d="M4 24c10-13 30-13 40 0-10 13-30 13-40 0z"/><circle class="f" cx="24" cy="24" r="6"/><path d="M24 4v6M10 8l3 5M38 8l-3 5M20 36v8M28 36v5"/>',
  banner: '<path d="M12 4v40M8 4h30"/><path class="f" d="M15 8h22v22l-5-4-6 8-6-7-5 5z"/>',
  shadowStep: '<path class="f" d="M31 5c-8 2-13 9-13 17s5 15 13 17c-14 4-26-5-26-17S17 1 31 5z"/><path d="M26 16h17M28 24h12M26 32h17"/>',
  summon: '<ellipse cx="24" cy="38" rx="17" ry="6"/>' + wisp(24, 20, 1.15),
  army: wisp(24, 19, 1) + wisp(10, 30, 0.8) + wisp(38, 30, 0.8) + '<path d="M5 43h38"/>',
  pact: '<path d="M18 30a8 8 0 1 1 5-14M30 18a8 8 0 1 1-5 14"/><path d="M17 24h14"/><path class="f" d="M24 4l3 4-3 4-3-4zM24 36l3 4-3 4-3-4z"/>',
  crown: '<path class="f" d="M6 14l9 9 9-15 9 15 9-9-4 22H10z"/><path d="M10 41h28"/>',
  bloodDrop: '<path class="f" d="M24 4c8 11 12 16 12 23a12 12 0 0 1-24 0c0-7 4-12 12-23z"/><path d="M8 40c9 5 23 5 32 0"/>',
  bloodCurse: '<path class="f" d="M24 11c6 8 8 11 8 15a8 8 0 0 1-16 0c0-4 2-7 8-15z"/><circle cx="24" cy="24" r="19" stroke-dasharray="12 5"/>',
  bloodSea: '<path class="f" d="M24 3c5 7 7 10 7 13a7 7 0 0 1-14 0c0-3 2-6 7-13zM4 31c7-7 13-7 20 0s13 7 20 0v13H4z"/>',
  hidden: '<path d="M5 24c10-13 28-13 38 0-3 4-7 7-11 8M22 33C15 33 9 29 5 24"/><path d="M10 42 38 6"/><circle cx="24" cy="24" r="5"/>',
  twins: '<path d="M17 6l11 18-11 18L6 24z"/><path class="f" d="M31 6l11 18-11 18-4-7 7-11-7-11z"/>',
  mark: '<circle cx="24" cy="24" r="15"/><path d="M24 3v12M24 33v12M3 24h12M33 24h12"/><path class="f" d="m24 19 5 5-5 5-5-5z"/>',
  throat: '<path class="f" d="M4 27C18 25 34 17 44 6 40 23 22 34 4 27z"/><path d="M12 39h4M22 38h5M33 34h6"/>',
  poison: '<path d="M19 6h10M21 6v10L10 35c-2 5 1 8 5 8h18c4 0 7-3 5-8L27 16V6"/><path class="f" d="M14 32h20l3 6c0 2-1 3-4 3H15c-3 0-4-1-4-3z"/>',
  poisonCloud: '<path d="M12 30a7 7 0 0 1 1-14 10 10 0 0 1 19-2 8 8 0 1 1 3 16z"/><circle class="f" cx="16" cy="38" r="3"/><circle class="f" cx="26" cy="41" r="2.5"/><circle class="f" cx="35" cy="37" r="3"/>',
  venomHeart: '<path d="M24 42C9 32 5 24 8 16c3-7 12-7 16 0 4-7 13-7 16 0 3 8-1 16-16 26z"/><path class="f" d="M24 18c4 6 6 8 6 11a6 6 0 0 1-12 0c0-3 2-5 6-11z"/>',
  needle: '<path class="f" d="M43 5 17 33l-4-2zM13 31l4 2-9 10z"/><path d="M33 29c3 4 4 6 4 8a4 4 0 0 1-8 0c0-2 1-4 4-8z"/>',
  chain: '<rect x="4" y="18" width="16" height="12" rx="6"/><rect x="28" y="18" width="16" height="12" rx="6"/><path d="M15 24h18M10 8l4 5M38 8l-4 5M10 40l4-5M38 40l-4-5"/>',
  sevenSteps: '<path d="M6 40C10 26 20 36 23 24S38 20 42 8"/><circle class="f" cx="6" cy="40" r="3"/><circle class="f" cx="14" cy="32" r="3"/><circle class="f" cx="22" cy="28" r="3"/><circle class="f" cx="28" cy="20" r="3"/><circle class="f" cx="36" cy="17" r="3"/><circle class="f" cx="42" cy="8" r="3.5"/>',

  // ---------- Vật phẩm ----------
  hood: '<path class="f" d="M9 30C8 14 15 6 24 6s16 8 15 24l-6-3H15z"/><path d="M9 30l-3 10M39 30l3 10M18 34h12"/>',
  robe: '<path d="M17 6 5 14l5 9 4-2v22h20V21l4 2 5-9L31 6c-3 5-11 5-14 0z"/><path d="M18 8l6 15 6-15M14 30h20"/>',
  boots: '<path class="f" d="M12 6h13v20c5 4 14 4 16 13H10c-1-12 2-20 2-33z"/><path d="M8 43h34"/>',
  ring: '<circle cx="24" cy="30" r="13"/><path class="f" d="m24 4 8 7-8 9-8-9z"/>',
  flute: '<path d="M6 38 38 6l5 5-32 32z"/><path class="f" d="M33 14.500a2 2 0 1 0 .1 0M26 21.500a2 2 0 1 0 .1 0M19 28.500a2 2 0 1 0 .1 0"/>',
  compass: '<circle cx="24" cy="24" r="19"/><path class="f" d="m32 12-5 15-11 9 5-15z"/><path d="M24 5v4M24 39v4M5 24h4M39 24h4"/>',
  pill: '<circle class="f" cx="24" cy="26" r="13"/><path class="cut" d="M17 26c0-5 3-7 7-8"/><path d="M10 9c3 3 3-3 6 0M22 6c3 3 3-3 6 0M33 9c3 3 3-3 6 0"/>',
  gourd: '<path class="f" d="M24 11c5 0 8 3 8 7 0 3-2 4-2 6 6 2 9 6 9 11 0 6-6 9-15 9S9 41 9 35c0-5 3-9 9-11 0-2-2-3-2-6 0-4 3-7 8-7z"/><path d="M24 11c0-4 2-6 6-7M17 24h14"/>',
  hide: '<path class="f" d="M10 6l8 5h12l8-5 3 9-5 7 1 12 5 7-9 1-5-5h-8l-5 5-9-1 5-7 1-12-5-7z"/>',
  fur: '<path d="M10 42C10 28 18 14 34 6c2 14-4 28-24 36z"/><path d="M10 42 28 16M17 32l-3-9M23 24l-2-9M17 32l10 0M23 24h10"/>',
  vial: '<path d="M18 5h12M20 5v11c-7 3-10 8-10 14 0 8 6 13 14 13s14-5 14-13c0-6-3-11-10-14V5"/><path class="f" d="M13 29c7-4 15 4 22 0 1 7-4 12-11 12s-12-5-11-12z"/>',
  stone: '<path d="M14 9l18-3 11 15-6 19-21 3L4 26z"/><path d="M14 9l5 14-3 20M19 23l24-2M19 23 4 26M32 6 19 23"/>',
  gem: '<path d="M14 8h20l10 12-20 23L4 20z"/><path class="f" d="M16 20h16l-8 20z"/><path d="M4 20h40M14 8l2 12M34 8l-2 12"/>',
  sand: '<path d="M10 14c0-5 28-5 28 0l3 18c0 12-34 12-34 0z"/><path d="M12 18c6 4 18 4 24 0"/><circle class="f" cx="18" cy="31" r="2.5"/><circle class="f" cx="26" cy="28" r="2.5"/><circle class="f" cx="31" cy="34" r="2.5"/><circle class="f" cx="22" cy="37" r="2.5"/>',
  cloud: '<path d="M13 38a8 8 0 0 1 1-16 11 11 0 0 1 21-3 9 9 0 1 1 1 19z"/><path d="M19 31c0-4 6-4 6 0 0 5-9 4-9-1"/>',
  meat: '<path class="f" d="M30 6c9 0 13 6 12 13-1 10-13 17-21 14-8-3-6-12-1-18 3-4 5-9 10-9z"/><path class="cut" d="M29 13c4 0 6 2 6 5"/><path d="m18 31-9 8M6 36l6 7"/>',
  crystal: '<path d="M24 3l8 10v22l-8 10-8-10V13z"/><path d="M24 3v42M16 13l8 5 8-5M12 22l-7 6v9l8 5M36 22l7 6v9l-8 5"/>',
  ember: '<path class="f" d="M25 3c2 9 13 13 13 26 0 9-6 15-14 15S10 38 10 29c0-7 5-9 7-15 2 3 4 5 5 5 4-5 2-11 3-16z"/><path class="cut" d="M24 38c-4-4-3-8 1-12 3 4 4 8-1 12z"/>',
  fang: '<path class="f" d="M12 6c10 2 24 14 22 38C24 32 12 24 12 6z"/><path d="M8 6h14"/>',
  web: '<path d="M24 5v38M7.500 14.500l33 19M7.500 33.500l33-19"/><path d="M24 14l8.500 5v10L24 34l-8.500-5V19zM24 8l14 8v16l-14 8-14-8V16z"/>',
  scale: '<path d="M24 4c12 8 16 16 14 27-4 8-9 11-14 13-5-2-10-5-14-13C8 20 12 12 24 4z"/><path d="M14 20c6 5 14 5 20 0M12 30c7 5 17 5 24 0"/>',
  feather: '<path class="f" d="M42 5C24 6 11 16 11 35c17 1 30-9 31-30z"/><path class="cut" d="M34 13 14 32"/><path d="M14 32 5 43"/>',
  orb: '<circle cx="24" cy="24" r="17"/><circle class="f" cx="24" cy="24" r="8"/><path d="M12 18c2-4 5-6 9-7"/>',
  chest: '<path d="M6 20c0-8 5-11 10-11h16c5 0 10 3 10 11v19H6z"/><path d="M6 22h14M28 22h14"/><rect class="f" x="20" y="18" width="8" height="10" rx="1"/>',
  saddle: '<path d="M13 7C5 20 6 36 17 42l3-6c-6-5-6-16 0-26zM35 7c8 13 7 29-4 35l-3-6c6-5 6-16 0-26z"/><path d="M12 19h.1M12 29h.1M36 19h.1M36 29h.1"/>',
  egg: '<path d="M24 4c9 8 14 17 14 25a14 15 0 0 1-28 0c0-8 5-17 14-25z"/><path d="m11 26 6-4 5 6 5-6 5 6 6-4"/>',

  // ---------- Trạng thái: hình đặc, ít nét để đọc được ở cỡ nhỏ ----------
  stStun: '<path class="f" d="m24 3 6 14 15 1-11 10 3 15-13-8-13 8 3-15L3 18l15-1z"/>',
  stRoot: '<path class="f" d="M20 4h8v17c8 1 14 6 16 15l-6 2c-2-6-5-8-9-9l3 15h-7l-1-12-1 12h-7l3-15c-4 1-7 3-9 9l-6-2c2-9 8-14 16-15z"/>',
  stSlow: '<path class="f" d="M9 3h30v6h-3c0 8-5 11-8 15 3 4 8 7 8 15h3v6H9v-6h3c0-8 5-11 8-15-3-4-8-7-8-15H9z"/>',
  stSilence: '<path class="f" d="M4 17h9l12-11v36L13 31H4z"/><path stroke-width="5" d="m31 17 13 14M44 17 31 31"/>',
  stConfuse: '<path stroke-width="5" d="M24 25c0-5 8-4 8 2 0 9-16 9-16-2 0-15 26-14 26 3 0 8-5 13-11 15"/>',
  stBind: '<path stroke-width="5" d="M14 14 34 34M34 14 14 34"/><rect stroke-width="4" x="5" y="5" width="38" height="38" rx="4"/>',
  stDot: '<path class="f" d="M14 4c6 9 9 13 9 18a9 9 0 0 1-18 0c0-5 3-9 9-18zM35 20c5 8 8 11 8 16a8 8 0 0 1-16 0c0-5 3-8 8-16z"/>',
  stHot: '<path class="f" d="M17 4h14v13h13v14H31v13H17V31H4V17h13z"/>',
  stBuff: '<path class="f" d="m24 3 19 19-6 6-13-13-13 13-6-6zM24 21l19 19-6 6-13-13-13 13-6-6z"/>',
  stStealth: '<path class="f" d="M24 11c9 0 16 5 21 13-5 8-12 13-21 13S8 32 3 24c5-8 12-13 21-13z"/><path class="cut" stroke-width="5" d="M10 43 38 5"/>',
  stShield: '<path class="f" d="M24 3l18 6v14c0 11-7 18-18 23C13 41 6 34 6 23V9z"/>',
  stGuard: '<path stroke-width="5" d="M24 5l17 6v12c0 10-7 16-17 21C14 39 7 33 7 23V11z"/><path class="f" d="M20 14h8v7h7v7h-7v7h-8v-7h-7v-7h7z"/>',
  stMark: '<circle stroke-width="5" cx="24" cy="24" r="14"/><circle class="f" cx="24" cy="24" r="5"/><path stroke-width="5" d="M24 2v9M24 37v9M2 24h9M37 24h9"/>',

  // ---------- Bản đồ ----------
  map: '<path d="M5 11 17 6l14 5 12-5v31l-12 5-14-5-12 5z"/><path d="M17 6v31M31 11v31"/><path class="f" d="m24 16 3 5-3 5-3-5z"/>',
  village: '<path class="f" d="M3 23 15 11l12 12h-3v15H6V23zM29 38V27l-4-4 9-9 11 11h-3v13z"/>',
  gate: '<path class="f" d="M3 8c14 4 28 4 42 0l-2 8H5zM10 18h6v26h-6zM32 18h6v26h-6zM12 21h24v5H12z"/>',
  cave: '<path class="f" fill-rule="evenodd" d="M3 42C6 22 14 6 25 6s18 16 20 36H33c0-10-3-17-9-17s-9 7-9 17z"/>',
  altar: '<path class="f" d="M27 2 14 21h8l-3 12 14-19h-8zM5 36h38v7H5z"/>',
  pavilion: '<path class="f" d="M24 3c4 6 11 9 21 10l-3 6H6l-3-6C13 12 20 9 24 3zM10 21h5v14h-5zM33 21h5v14h-5zM4 36h40v7H4z"/>',
  anvil: '<path class="f" d="M4 12h40v8c-9 0-13 4-13 9h4v5H15v-5h4c0-5-5-9-15-9zM11 37h28v6H11z"/>',

  // ---------- Giao diện ----------
  bag: '<path d="M17 16C8 22 4 29 6 36c2 9 34 9 36 0 2-7-2-14-11-20z"/><path class="f" d="M14 5l5 3 5-4 5 4 5-3-4 11H18z"/><path d="M20 26c0 5 8 3 8 8M24 23v14"/>',
  person: '<rect x="8" y="5" width="32" height="38" rx="3"/><path d="M15 14h18M15 22h18M15 30h10"/><path class="f" d="m33 28 3 4-3 4-3-4z"/>',
  book: '<path d="M24 11C18 6 11 6 5 8v31c6-2 13-2 19 3 6-5 13-5 19-3V8c-6-2-13-2-19 3zM24 11v31"/><path d="M10 16c4-1 7 0 9 1M10 24c4-1 7 0 9 1M29 17c3-1 6-2 9-1M29 25c3-1 6-2 9-1"/>',
  scroll: '<path d="M12 8h24v32H12zM8 8h32M8 40h32"/><path d="M18 17h12M18 24h12M18 31h7"/>',
  calendar: '<rect x="6" y="9" width="36" height="33" rx="3"/><path d="M6 19h36M15 4v9M33 4v9"/><path d="m16 30 6 6 11-11"/>',
  knot: '<path d="M24 8 36 20 24 32 12 20zM24 14l6 6-6 6-6-6z"/><path d="M12 20c-9-9 3-17 12-12M36 20c9-9-3-17-12-12M24 32v5M19 37h10M20 37v7M24 37v7M28 37v7"/>',
  medal: '<path d="M14 4l6 14M34 4l-6 14M20 4h8"/><circle cx="24" cy="30" r="13"/><path class="f" d="m24 22 2.5 5.5 6 .7-4.5 4 1.2 6L24 35l-5.2 3.2 1.2-6-4.5-4 6-.7z"/>',
  horns: '<path class="f" d="M5 6c0 11 4 15 11 17l-2 8 10 13 10-13-2-8c7-2 11-6 11-17-6 6-10 8-15 8h-8C15 14 11 12 5 6z"/><path class="cut" d="m17 27 4 3M31 27l-4 3"/>',
  guild: '<path d="M12 4v40M12 8h28l-7 9 7 9H12"/><path class="f" d="m22 12 3 5-3 5-3-5z"/>',
  gear: `<circle cx="24" cy="24" r="6"/><circle cx="24" cy="24" r="13"/>${spin(8, (d) => `<path transform="rotate(${d} 24 24)" d="M24 11V4"/>`)}`,
  help: '<circle cx="24" cy="24" r="19"/><path d="M17 18c1-9 15-8 14 1-1 5-7 5-7 11"/><circle class="f" cx="24" cy="37" r="2"/>',
} satisfies Record<string, string>;

export type Glyph = keyof typeof GLYPHS;
export const GLYPH_IDS = Object.keys(GLYPHS) as Glyph[];

export const glyph = (id: Glyph): string => `<svg class="gl" viewBox="0 0 48 48" aria-hidden="true">${GLYPHS[id]}</svg>`;

/** Mỗi chiêu một hình; trong cùng thanh kỹ năng không hình nào lặp lại (tests/icons.test.ts). */
export const SKILL_GLYPHS: Record<string, Glyph> = {
  lt_basic: 'sword', lt_luu_van: 'slashes', lt_phi_kiem: 'flySword', lt_kiem_khi: 'swordRing', lt_lang_khong: 'cloudStep', lt_van_kiem: 'swordFan',
  pha_quan_6: 'throat', pha_quan_7: 'armorBreak', pha_quan_8: 'swordStar',
  kiem_tran_6: 'swordRain', kiem_tran_7: 'swordSquare', kiem_tran_8: 'stars',
  kiem_tam_6: 'swordShield', kiem_tam_7: 'leaf', kiem_tam_8: 'swordHeart',
  hn_basic: 'staff', hn_hang_ma: 'staffTwin', hn_hong_chung: 'bell', hn_kim_cang: 'shield', hn_thiet_bo: 'ironSkin', hn_dinh_than: 'palm',
  bat_dong_6: 'mountain', bat_dong_7: 'guardian', bat_dong_8: 'goldBody',
  phuc_ma_6: 'bladeFlurry', phuc_ma_7: 'rebound', phuc_ma_8: 'dragon',
  tu_bi_6: 'halo', tu_bi_7: 'calm', tu_bi_8: 'wheel',
  tc_basic: 'talisman', tc_hoa_phu: 'talismanFire', tc_khon_tran: 'trap', tc_me_tran: 'maze', tc_don_phu: 'talismanWind', tc_pha_tran: 'breakArray',
  bat_quai_6: 'chain', bat_quai_7: 'talismanSeal', bat_quai_8: 'baguaLock',
  ngu_hanh_6: 'talismanBolt', ngu_hanh_7: 'fiveRing', ngu_hanh_8: 'storm',
  thien_dien_6: 'spiritArray', thien_dien_7: 'talismanGuard', thien_dien_8: 'stars',
  bt_basic: 'sound', bt_thanh_am: 'soundBlade', bt_xuan_phong: 'leaf', bt_luu_thuy: 'wave', bt_tinh_thuy: 'drop', bt_thuy_kinh: 'mirror',
  hoi_xuan_6: 'dew', hoi_xuan_7: 'lotus', hoi_xuan_8: 'revive',
  co_vu_6: 'drum', co_vu_7: 'windSong', co_vu_8: 'zither',
  loan_am_6: 'dream', loan_am_7: 'brokenString', loan_am_8: 'ambush',
  um_basic: 'soul', um_u_hon: 'soulBolt', um_thuc_cot: 'curse', um_hap_huyet: 'banner', um_quy_anh: 'shadowStep', um_chieu_hon: 'summon',
  van_doc_6: 'poison', van_doc_7: 'poisonCloud', van_doc_8: 'venomHeart',
  bach_quy_6: 'army', bach_quy_7: 'pact', bach_quy_8: 'crown',
  huyet_te_6: 'bloodDrop', huyet_te_7: 'bloodCurse', huyet_te_8: 'bloodSea',
  ha_basic: 'daggers', ha_song_nhan: 'bladeFlurry', ha_boi_thu: 'daggerBack', ha_huyet_anh: 'shadowStep', ha_an_than: 'hidden', ha_phan_than: 'twins',
  am_sat_6: 'throat', am_sat_7: 'mark', am_sat_8: 'moonBlade',
  lien_hoan_6: 'slashes', lien_hoan_7: 'wind', lien_hoan_8: 'daggerStorm',
  doc_nhan_6: 'needle', doc_nhan_7: 'chain', doc_nhan_8: 'sevenSteps',
};

const SECT_WEAPONS: Record<string, Glyph> = { lang_tieu: 'sword', huyen_nham: 'staff', thien_co: 'talisman', bich_thuy: 'zither', u_minh: 'banner', huyet_anh: 'daggers' };
const SLOT_GLYPHS: Record<string, Glyph> = { head: 'hood', body: 'robe', feet: 'boots', ring: 'ring' };
/** Vật phẩm lẻ; trang bị thường suy từ ô mặc và môn phái. */
export const ITEM_GLYPHS: Record<string, Glyph> = {
  w_thien_co_2: 'compass', w_thien_co_3: 'bagua', w_bich_thuy_1: 'flute', w_u_minh_2: 'orb',
  pot_hp_1: 'pill', pot_hp_2: 'pill', pot_hp_3: 'pill', pot_mp_1: 'gourd', pot_mp_2: 'gourd', pot_mp_3: 'gourd',
  tay_tuy_dan: 'calm', dan_truc_co: 'lotus', dan_ngung_dan: 'orb', dan_ket_anh: 'goldBody', dan_hoa_than: 'stars',
  mat_da_tru: 'hide', mat_long_soi: 'fur', mat_hac_mao: 'fur', mat_loi_lan: 'scale', mat_ngan_ti: 'web', mat_moc_dich: 'vial', mat_vu_lo: 'leaf', dan_vu_lo: 'lotus', mat_thach_phien: 'stone', mat_luyen_thach: 'crystal', mat_ho_phu: 'talismanGuard',
  mat_tier_4: 'sand', mat_tier_5: 'gem', mat_tier_6: 'cloud', mat_tier_7: 'crystal',
  q_thit_tru: 'meat', q_moc_tinh: 'leaf', q_hoa_tam: 'ember',
  q_suong_lam: 'fang', q_hong_son: 'hide', q_bac_dam: 'drop', q_loi_dinh: 'stone', q_thien_hoa: 'ember', q_xich_van: 'scale', q_bich_nham: 'gem', q_hoa_mong: 'sand',
  q_kim_sa: 'feather', q_da_nguyet: 'moonBlade', q_thien_kieu: 'stars', q_han_son: 'crystal', q_u_coc: 'orb', q_huyet_ai: 'bloodCurse', q_van_phong: 'fang', q_vo_cuc: 'calm',
  q_tich_van: 'cloud', q_tan_tinh: 'stars', q_co_moc: 'leaf', q_nhat_thuc: 'ember', q_quy_khu: 'wave',
  daily_luyen_khi: 'chest', daily_truc_co: 'chest', daily_kim_dan: 'chest', daily_nguyen_anh: 'chest', daily_hoa_than: 'chest',
  mount_van_ma: 'saddle', mount_ngoc_loc: 'saddle', mount_tu_lan: 'saddle', pet_tuyet_tho: 'egg', pet_linh_ho: 'egg', pet_thanh_dieu: 'egg',
};

/** Trạng thái trên người: mỗi loại một khối hình riêng, không chỉ khác màu. */
export const STATUS_GLYPHS: Record<StatusType, Glyph> = {
  stun: 'stStun', root: 'stRoot', slow: 'stSlow', silence: 'stSilence', confuse: 'stConfuse', bind: 'stBind', dot: 'stDot',
  hot: 'stHot', buff: 'stBuff', stealth: 'stStealth', shield: 'stShield', guard: 'stGuard', mark: 'stMark',
};

/** null khi chưa có hình; nơi gọi tự lùi về chữ. */
export function itemGlyph(def: Pick<ItemDef, 'id' | 'slot' | 'sectId'>): Glyph | null {
  return ITEM_GLYPHS[def.id] ?? (def.slot === 'weapon' ? SECT_WEAPONS[def.sectId ?? ''] : def.slot ? SLOT_GLYPHS[def.slot] : undefined) ?? null;
}

/** Hình chiêu cho cửa sổ và thanh kỹ năng: nền theo hệ của chiêu. */
export function skillIcon(sk: SkillDef, root: ElementId | null | undefined): string {
  const e = skillElement(sk, root);
  const id = SKILL_GLYPHS[sk.id];
  return `<span class="sk-icon${e === 'all' ? ' all' : ''}" style="--el:${e && e !== 'all' ? ELEMENTS[e].css : 'var(--text)'}">${id ? glyph(id) : sk.name}${photo(skillPhoto(sk.id))}</span>`;
}
