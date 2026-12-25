import { REALMS } from './progression';

export const TRIAL_LEVEL = REALMS.find(r => r.id === 'truc_co')!.minLevel;
export const ALTAR = { x: -90, z: -32 };
export const MASTER = { x: 0, z: -14 };
const gate = { x: -46, z: 8 };
const cave = { x: -106, z: -33 };
const place = (x: number, z: number) => ({ x,z });
export const episodes = {
  alarm: ['Trống báo nguy', 'Lý Tuần Sơn gọi cứu viện! Đến gặp anh ở cổng tây khi thú rừng tràn xuống thôn.', place(-21,7)],
  boar: ['Mũi nanh trong sương', 'Đứng ngoài cổng. Khi thấy vệt húc, né ngang bằng Shift và phím hướng. Không cần giết Dã Trư.', gate],
  choice: ['Một người, hai ngả', 'Lý Tuần Sơn chỉ về phía con dốc. Một dân làng bị thương, trong khi cổng thôn sắp vỡ.', gate],
  rescue: ['Dưới chân dốc', 'Tìm người bị thương và dùng băng vải của đội tuần sơn.', place(-50,15)],
  gate: ['Giữ cổng tây', 'Hạ hai đợt sói trước khi chúng phá cổng. Đừng rời vòng phòng thủ.', gate],
  chief: ['Nanh Chúa', 'Dùng chiêu môn phái khi Nanh Chúa lấy đà để phá thế. Dùng Tab chọn quái, phím 1 đánh thường.', place(-55,7)],
  mentor: ['Kiếm dẫn đường', 'Gặp Vân Hạc ở quảng trường để mượn phi kiếm. Đi theo kiếm quang của sư phụ.', MASTER],
  seal: ['Ba ấn cửa động', 'Bia đá ghi “Trời sinh đất, đất dưỡng người”. Chạm ba ấn đúng thứ tự.', cave],
  defend: ['Cửa động rung chuyển', 'Thử pháp bảo trên chiêu số 2. Bảo vệ trận pháp qua hai đợt Hắc Lang.', cave],
  fox: ['Dấu chân dưới trăng', 'Tiếng tru của Lang Vương vọng từ Hắc Phong Cốc. Một con cáo mắc bẫy giữ nửa cuộn lụa.', place(-98,-25)],
  friend: ['Lời hẹn của yêu hồ', 'Con cáo bạn cứu đang chờ bên lôi đài. Nó biết nơi giấu nửa quyển thứ hai.', ALTAR],
  elder: ['Lời giải của Vân Hạc', 'Bạn đã báo sư môn. Vân Hạc đọc được mật thư khâu trong bẫy cáo. Về gặp ông.', MASTER],
  scroll: ['Tàn quyển thứ hai', 'Tới chân bia phía tây động phủ. Ghép hai nửa Thiên Lôi Quyết.', place(-111,-38)],
  done: ['Dấu ấn Lang Vương', 'Đã lĩnh ngộ Thiên Lôi Quyết. Trở lại quảng trường để theo tuyến chính đến Hắc Phong Cốc.', MASTER],
} as const;
export type Stage = keyof typeof episodes;
export const relics = {
  ember: ['Hỏa Ấn', 'Chiêu 2 đánh thêm một đòn 55% công lên mục tiêu.'],
  jade: ['Ngọc Hộ Thân', 'Chiêu 2 tạo khiên bằng 10% máu tối đa trong 4 giây.'],
  storm: ['Thiên Lôi Quyết', 'Chiêu 2 đánh lan 80% công lên tối đa ba quái khác trong 6 m.'],
} as const;
export type Relic = keyof typeof relics;
export interface Journey {
  stage: Stage;
  paused?: boolean;
  altar?: boolean;
  branch?: 'rescue' | 'gate';
  seal?: number;
  fox?: 'friend' | 'elder';
  relic?: Relic;
  ascended?: boolean;
}
export type Trial = 'boar' | 'gate' | 'chief' | 'defend' | 'flight' | 'lightning' | 'demon';
export interface JourneyView extends Journey {
  trial?: Trial;
  enemy?: number;
  until?: number;
  wave?: number;
  bolt?: { x:number; z:number; at:number };
  ward?: number;
}
export function hasRelic(j: Journey) {
  return ['defend','fox','friend','elder','scroll','done'].includes(j.stage);
}
export function readJourney(raw: Journey | undefined): Journey {
  if (!raw || typeof raw.stage !== 'string' || !Object.hasOwn(episodes,raw.stage)) return { stage:'alarm', paused:true };
  const j: Journey = { stage:raw.stage };
  if (raw.paused === true) j.paused = true;
  if (raw.ascended === true) j.ascended = true;
  else if (raw.altar === true) j.altar = true;
  if (raw.branch === 'rescue' || raw.branch === 'gate') j.branch = raw.branch;
  if (raw.fox === 'friend' || raw.fox === 'elder') j.fox = raw.fox;
  if (j.stage === 'seal' && (raw.seal === 1 || raw.seal === 2)) j.seal = raw.seal;
  if (hasRelic(j) && (raw.relic === 'ember' || raw.relic === 'jade' || (raw.relic === 'storm' && j.stage === 'done'))) j.relic = raw.relic;
  return j;
}

export function destination(j: JourneyView, level: number) {
  if (j.trial === 'flight') return cave;
  if (j.trial === 'lightning' || j.trial === 'demon' || (atAltar(j,level) && !j.trial)) return ALTAR;
  return episodes[j.stage][2];
}

export function atAltar(j: Journey, level: number) {
  return (j.stage === 'done' || j.altar === true) && level >= TRIAL_LEVEL && !j.ascended;
}

export const interactions: Partial<Record<Stage, Record<string,string>>> = {
  alarm: { start:'Nhận lệnh' }, boar:{ start:'Dụ Dã Trư' },
  choice: { rescue:'Cứu dân làng', gate:'Giữ cổng' },
  rescue: { start:'Băng bó' }, gate: { start:'Đón đàn sói' }, chief:{ start:'Khiêu chiến' },
  mentor:{ start:'Theo sư phụ' }, seal:{ earth:'Địa', human:'Nhân', sky:'Thiên' },
  defend:{ start:'Giữ trận' }, fox:{ friend:'Gỡ bẫy', elder:'Báo sư môn' },
  friend:{ start:'Theo dấu cáo' }, elder:{ start:'Đọc mật thư' }, scroll:{ start:'Ghép công pháp' },
};
