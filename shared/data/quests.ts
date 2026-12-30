import { HUNTING_GROUNDS } from './monsters';
import { doneCount, type FieldSite } from '../field';
import { MAX_LEVEL, expToNext } from '../progression';

/**
 * Nhiệm vụ. Chuỗi chính dẫn người chơi từ quảng trường qua lần lượt các vùng quái.
 * Mục tiêu: giết quái, thu thập vật phẩm (đếm trực tiếp trong túi), nói chuyện với NPC.
 */

export type Objective =
  | { type: 'kill'; monster: string; count: number }
  | { type: 'collect'; item: string; count: number }
  | { type: 'talk'; npc: string }
  /** Việc tại chỗ (dẫn sét, giải ảo). Tín vật `item` nhặt từ bản cũ vẫn được tính. */
  | { type: 'field'; site: FieldSite; count: number; item: string };

export interface QuestReward {
  exp: number;
  gold: number;
  items?: { id: string; n: number }[];
  /** Thưởng vũ khí bậc này đúng môn phái của người nhận. */
  weaponTier?: number;
}

export interface QuestDef {
  id: string;
  name: string;
  zoneId?: string;
  giver: string;
  turnIn: string;
  level: number;
  /** Nhiệm vụ phải xong trước. */
  requires?: string;
  /** Bậc hảo cảm cần có với người giao (nhiệm vụ riêng, xem shared/kin.ts). */
  bond?: number;
  objectives: Objective[];
  rewards: QuestReward;
  /** Lời NPC khi giao nhiệm vụ. */
  offer: string;
  /** Lời NPC khi chưa xong. */
  progress: string;
  /** Lời NPC khi trả nhiệm vụ. */
  complete: string;
  /** Mô tả ngắn hiện trong nhật ký nhiệm vụ. */
  hint: string;
}

/** Tin tuần tra và mục đích dùng tín vật tại từng chặng. */
const FIELD_NOTES: Record<string, [string, string]> = {
  suong_lam: ['Dấu chân của toán trinh sát mất hút bên khe nước đóng băng.', 'tìm cách phá lớp băng phủ lối qua khe'],
  hong_son: ['Đàn lợn đỏ húc đổ cả dãy cọc chắn lũ trên đồi.', 'bọc lại những tấm khiên đã nứt'],
  bac_dam: ['Ánh bạc trên mặt đầm dẫn người hái thuốc đi lạc mỗi đêm.', 'luyện thuốc sáng mắt cho đội tìm kiếm'],
  loi_dinh: ['Đỉnh núi vừa dứt sấm thì những pho tượng đá bắt đầu chuyển động.', 'dẫn sét ra khỏi tháp canh'],
  thien_hoa: ['Vết cháy trên đường núi có hình móng sói. Kho lương nằm ngay cuối dốc.', 'xác định nguồn lửa đang lan xuống núi'],
  xich_van: ['Thủ lĩnh Xích Giáp đã phá ba lớp cửa ải. Đội giữ thành cần viện binh.', 'gia cố chốt cửa trước đợt công kích tới'],
  bich_nham: ['Thợ mỏ nghe tiếng bước chân sau vách đá. Đã hai ngày họ chưa thể ra ngoài.', 'dò vị trí đường hầm bị lấp'],
  hoa_mong: ['Một làn phấn hồng phủ kín rừng. Những người ngủ dưới tán cây đều không tỉnh lại.', 'điều chế hương giải mộng'],
  kim_sa: ['Bầy thú lông vàng đã chiếm bến đò. Người lái đò đang mắc kẹt bên kia.', 'dệt dây neo chịu được cát cuốn'],
  da_nguyet: ['Sói bạc tru đúng canh ba. Đêm nay ta phải đưa dân làng qua trảng.', 'khắc bùa giữ yên đàn ngựa'],
  thien_kieu: ['Thiên Tinh Quân đã đảo hướng tinh bàn. Không ai xác định được lối qua cầu.', 'đặt lại sao dẫn đường trên tinh bàn'],
  han_son: ['Băng trên đường núi đang trườn ngược dốc. Có thứ gì đó điều khiển nó.', 'cầm cơn sốt lạnh của lính gác'],
  u_coc: ['Tiếng gọi người thân vọng ra từ đáy cốc. Đừng đáp lời, đó là bẫy.', 'dẫn những hồn lạc về đèn an tức'],
  huyet_ai: ['Dấu ấn đỏ đã hiện trên cổng ải. Lang Vương đang gọi bầy về.', 'xóa ấn triệu hồi trên cổng'],
  van_phong: ['Trên đèo có tiếng gió rít cả lúc trời lặng. Đội tiền vệ vừa phát tín hiệu cầu cứu.', 'làm còi hiệu xuyên qua gió đèo'],
  vo_cuc: ['Thạch Vương đã thức tỉnh. Hạ nó trước khi trận nhãn dưới đài vỡ tan.', 'khép trận nhãn và trả bình yên cho sơn môn'],
  tich_van: ['Mây đáp xuống đất rồi không bay lên nữa. Người đi vào đó không nghe thấy cả tiếng bước chân mình.', 'gọi mây tan khỏi lối lên núi'],
  tan_tinh: ['Đêm qua một ngôi sao vỡ rơi xuống gò. Sáng nay các mảnh vỡ biết đi.', 'ghép lại bản đồ sao đã mất một góc'],
  co_moc: ['Cây trong rừng già đi trăm năm chỉ sau một đêm, và lũ thú ăn rễ thì lớn gấp đôi.', 'giữ cho gốc cây cổ nhất còn nảy chồi'],
  nhat_thuc: ['Trên đồng ấy mặt trời lặn giữa trưa. Đá hút nắng, và đang đứng dậy.', 'trả nắng lại cho mùa màng của thôn'],
  quy_khu: ['Nước từ mọi khe suối đổ về vực mà vực không đầy. Kẻ canh vực đã mở mắt.', 'đóng miệng vực trước khi nó nuốt tới sơn môn'],
};

/** Vùng có việc riêng thay cho vòng săn rồi nhặt. */
const FIELD_WORK: Record<FieldSite, { name: string; offer: string; hint: string; progress: string; complete: string }> = {
  loi_dinh: {
    name: 'Dẫn sét khỏi tháp canh',
    offer: 'Sét cứ nhằm tháp canh mà đánh, lính gác không dám lên. Ta đã dựng ba cột sắt trên Đỉnh Lôi Âm. Hãy cắm bùa, đứng cạnh cột cho sét ngắm vào ngươi, rồi rời đi trước khi nó giáng xuống. Mỗi cột cần hai tia.',
    hint: 'Dẫn sét vào ba cột sắt trên Đỉnh Lôi Âm (93, -301).',
    progress: 'Sét rơi xa cột thì uổng, đứng lì tại chỗ thì cháy áo. Đứng cạnh cột, thấy vòng sáng hiện thì rời ra.',
    complete: 'Đêm qua sấm vẫn nổ mà tháp canh không còn rung. Lính gác nhờ ta cảm ơn ngươi.',
  },
  hoa_mong: {
    name: 'Giải mộng Rừng Hoa',
    offer: 'Người ngủ dưới tán hoa đều bị mộng giữ lại. Ta đặt sẵn ba lư hương trong Rừng Hoa Mộng. Châm hương lên, hoa sẽ hiện ra, chỉ một bông là thật. Nghe lời hương mách rồi chạm đúng bông đó hai lần, mộng sẽ tan.',
    hint: 'Châm ba lư hương ở Rừng Hoa Mộng (355, 174), tìm bông hoa thật.',
    progress: 'Đừng vội chạm. Mỗi lư hương mách một dấu hiệu khác nhau.',
    complete: 'Họ tỉnh cả rồi! Ai cũng kể mơ thấy một người đi qua, bẻ gãy từng lớp mộng. Là ngươi đấy.',
  },
};

function expeditionQuests(): QuestDef[] {
  const result: QuestDef[] = [];
  let requires = 'lang_vuong';
  for (const [i, g] of HUNTING_GROUNDS.entries()) {
    const { monster, minLevel, maxLevel, relic } = g;
    const [report, purpose] = FIELD_NOTES[g.id];
    // Two-objective zones have no report quest. Pay a larger share per objective.
    const share = i % 2 === 0 ? 0.65 : 0.95;
    const reward = (level: number) => ({
      exp: Math.round(expToNext(Math.min(level, MAX_LEVEL - 1)) * share), gold: level * 12,
    });
    const huntId = g.id + '_hunt';
    const count = monster.boss ? 1 : 5;
    const hint = 'Hạ ' + count + ' ' + monster.name + ' tại ' + g.name + ' (' + g.x + ', ' + g.z + ').';
    result.push({
      id: huntId, zoneId: g.id, name: 'Mở đường qua ' + g.name, requires, level: minLevel,
      giver: 'ly_tuan_son', turnIn: 'ly_tuan_son',
      objectives: [{ type: 'kill', monster: monster.id, count }], rewards: reward(minLevel),
      offer: report + ' ' + hint,
      progress: hint, hint, complete: 'Ta sẽ báo cho đội tuần tra ở ' + g.name + ' biết đường đã an toàn.',
    });
    if (i % 2 === 0) {
      result.push({
        id: g.id + '_report', zoneId: g.id, name: 'Tin từ ' + g.name, requires: huntId,
        level: minLevel + 1, giver: 'ly_tuan_son', turnIn: 'van_hac',
        objectives: [{ type: 'talk', npc: 'van_hac' }], rewards: reward(minLevel + 1),
        offer: 'Báo cho trưởng lão biết dấu vết của ' + monster.name + ' ở ' + g.name + '.',
        hint: 'Tìm Vân Hạc ở quảng trường.', progress: 'Trưởng lão đang đợi tin.',
        complete: 'Ta sẽ đưa ' + g.name + ' vào tuyến tuần tra.',
      });
    }
    const amount = monster.boss ? 1 : 3;
    const collect = 'Thu ' + amount + ' ' + relic + ' từ ' + monster.name + ' ở ' + g.name + '.';
    requires = g.id + '_relic';
    const work = FIELD_WORK[g.id as FieldSite];
    if (work) {
      result.push({
        id: requires, zoneId: g.id, requires: huntId, level: maxLevel, giver: 'thanh_y', turnIn: 'thanh_y',
        objectives: [{ type: 'field', site: g.id as FieldSite, count: 3, item: 'q_' + g.id }],
        rewards: { ...reward(maxLevel), items: [{ id: 'mat_tier_' + g.tier, n: 3 }] },
        ...work,
      });
      continue;
    }
    result.push({
      id: requires, zoneId: g.id, name: 'Truy tìm ' + relic, requires: huntId, level: maxLevel,
      giver: 'thanh_y', turnIn: 'thanh_y',
      objectives: [{ type: 'collect', item: 'q_' + g.id, count: amount }],
      rewards: { ...reward(maxLevel), items: [{ id: 'mat_tier_' + g.tier, n: 3 }] },
      offer: 'Ta cần ' + relic + ' để ' + purpose + '. ' + collect, hint: collect,
      progress: collect, complete: 'Đủ rồi! Giờ ta có thể ' + purpose + '.',
    });
  }
  return result;
}

export const QUESTS: readonly QuestDef[] = [
  {
    id: 'nhap_mon', zoneId: 'doi_bac',
    name: 'Bái kiến sơn môn',
    giver: 'van_hac',
    turnIn: 'han_thiet',
    level: 1,
    objectives: [{ type: 'talk', npc: 'han_thiet' }],
    rewards: { exp: 60, gold: 20, weaponTier: 1 },
    offer: 'Đệ tử mới nhập môn, việc đầu tiên là có binh khí vừa tay. Đến lò rèn phía đông, Hàn Thiết sẽ lo cho ngươi.',
    progress: 'Lò rèn của Hàn Thiết ở phía đông quảng trường.',
    complete: 'Vân Hạc trưởng lão gửi ngươi tới à? Đây, cầm lấy món này. Đừng làm mẻ lưỡi trong tuần đầu là được.',
    hint: 'Gặp thợ rèn Hàn Thiết ở phía đông quảng trường.',
  },
  {
    id: 'duoc_diem', zoneId: 'rung_truc_dong',
    name: 'Ghé dược điếm',
    giver: 'han_thiet',
    turnIn: 'ba_to',
    level: 1,
    requires: 'nhap_mon',
    objectives: [{ type: 'talk', npc: 'ba_to' }],
    rewards: { exp: 60, gold: 0, items: [{ id: 'pot_hp_1', n: 5 }, { id: 'pot_mp_1', n: 5 }] },
    offer: 'Binh khí có rồi, còn thiếu thuốc. Ra ngoài kia mà không mang đan dược thì khổ. Bà Tô ở ngay cạnh đây.',
    progress: 'Dược điếm của Bà Tô ở phía đông nam quảng trường.',
    complete: 'Lại một đứa nhỏ lên núi. Cầm mấy viên đan này, bị thương thì nhấn phím H, cạn linh lực thì phím J.',
    hint: 'Gặp Bà Tô ở dược điếm.',
  },
  {
    id: 'nan_lon_rung', zoneId: 'rung_truc_dong',
    name: 'Nạn lợn rừng',
    giver: 'ly_tuan_son',
    turnIn: 'ly_tuan_son',
    level: 1,
    requires: 'nhap_mon',
    objectives: [{ type: 'kill', monster: 'da_tru', count: 6 }],
    rewards: { exp: 220, gold: 30, items: [{ id: 'feet_1', n: 1 }] },
    offer: 'Lợn rừng ở rừng trúc phía tây nam phá hết ruộng rau của sơn môn. Hạ sáu con cho ta.',
    progress: 'Rừng trúc ở phía tây nam, ra khỏi cổng núi rồi rẽ trái.',
    complete: 'Tốt lắm. Đôi giày này đi đường núi êm chân hơn.',
    hint: 'Hạ Dã Trư ở rừng trúc phía tây nam quảng trường.',
  },
  {
    id: 'thit_tru', zoneId: 'doi_bac',
    name: 'Thịt rừng bồi bổ',
    giver: 'ba_to',
    turnIn: 'ba_to',
    level: 1,
    requires: 'duoc_diem',
    objectives: [{ type: 'collect', item: 'q_thit_tru', count: 5 }],
    rewards: { exp: 220, gold: 25, items: [{ id: 'pot_hp_1', n: 5 }] },
    offer: 'Lão thân muốn nấu nồi canh bổ cho đám đệ tử tuần sơn. Mang về năm miếng thịt Dã Trư nhé.',
    progress: 'Dã Trư ở rừng trúc phía tây nam. Không phải con nào cũng còn thịt ngon đâu.',
    complete: 'Thịt tươi lắm. Đây là phần của ngươi.',
    hint: 'Thu thập Thịt Dã Trư từ Dã Trư.',
  },
  {
    id: 'soi_xanh', zoneId: 'thao_nguyen_lang',
    name: 'Sói xanh quấy nhiễu',
    giver: 'ly_tuan_son',
    turnIn: 'ly_tuan_son',
    level: 3,
    requires: 'nan_lon_rung',
    objectives: [{ type: 'kill', monster: 'thanh_lang', count: 8 }],
    rewards: { exp: 1200, gold: 70, items: [{ id: 'body_1', n: 1 }] },
    offer: 'Bầy Thanh Lang ở thảo nguyên phía tây đã tấn công người hái thuốc. Chúng chủ động lao vào người, đừng đi một mình khi còn yếu.',
    progress: 'Thảo nguyên sói ở thẳng phía tây cổng núi.',
    complete: 'Thảo nguyên yên được ít lâu rồi. Áo này của đội tuần sơn, ngươi mặc đi.',
    hint: 'Hạ Thanh Lang ở thảo nguyên phía tây.',
  },
  {
    id: 'moc_linh', zoneId: 'moc_linh_lam',
    name: 'Tinh hoa Mộc Linh',
    giver: 'thanh_y',
    turnIn: 'thanh_y',
    level: 5,
    requires: 'soi_xanh',
    objectives: [{ type: 'collect', item: 'q_moc_tinh', count: 6 }],
    rewards: { exp: 4700, gold: 110, items: [{ id: 'head_moc_linh', n: 1 }, { id: 'pot_mp_2', n: 3 }] },
    offer: 'Mộc Linh trong rừng tây bắc bị tà khí làm cuồng. Lấy Mộc Linh Tinh trong thân chúng về đây, ta sẽ tịnh hóa.',
    progress: 'Mộc Linh đánh từ xa bằng gai gỗ. Áp sát nhanh thì đỡ khổ.',
    complete: 'Linh khí trong hạt này vẫn trong. Cảm ơn ngươi, chiếc mũ lá này giúp tâm thần yên tĩnh.',
    hint: 'Thu thập Mộc Linh Tinh từ Mộc Linh ở rừng phía tây bắc.',
  },
  {
    id: 'thach_tam', zoneId: 'thach_coc',
    name: 'Lõi đá Thạch Khôi',
    giver: 'han_thiet',
    turnIn: 'han_thiet',
    level: 8,
    requires: 'moc_linh',
    objectives: [{ type: 'collect', item: 'q_hoa_tam', count: 5 }],
    rewards: { exp: 2600, gold: 150, weaponTier: 2 },
    offer: 'Lò rèn cần lửa mạnh hơn. Hỏa Thạch Tâm trong người Thạch Khôi ở thạch cốc phía tây xa là thứ ta cần. Năm viên.',
    progress: 'Thạch Khôi da dày, chém chậm mà đau. Đừng đứng đỡ đòn.',
    complete: 'Lửa này đủ rèn binh khí tốt rồi. Đây, món đầu tiên ra lò là của ngươi.',
    hint: 'Thu thập Hỏa Thạch Tâm từ Thạch Khôi ở thạch cốc phía tây xa.',
  },
  {
    id: 'hac_lang', zoneId: 'hac_phong_coc',
    name: 'Bầy sói Hắc Phong',
    giver: 'ly_tuan_son',
    turnIn: 'ly_tuan_son',
    level: 9,
    requires: 'thach_tam',
    objectives: [{ type: 'kill', monster: 'hac_lang', count: 8 }],
    rewards: { exp: 11500, gold: 200, items: [{ id: 'body_2', n: 1 }] },
    offer: 'Sói đen ở Hắc Phong Cốc phía tây bắc xa đang tụ thành bầy lớn. Phải chặn trước khi chúng tràn xuống.',
    progress: 'Hắc Phong Cốc nằm sau rừng Mộc Linh. Cẩn thận con đầu đàn.',
    complete: 'Ngươi tiến bộ nhanh thật. Trưởng lão Vân Hạc đang muốn gặp ngươi.',
    hint: 'Hạ Hắc Lang ở Hắc Phong Cốc.',
  },
  {
    id: 'lang_vuong', zoneId: 'lang_vuong',
    name: 'Hắc Phong Lang Vương',
    giver: 'van_hac',
    turnIn: 'van_hac',
    level: 10,
    requires: 'hac_lang',
    objectives: [{ type: 'kill', monster: 'hac_phong_vuong', count: 1 }],
    rewards: { exp: 6000, gold: 500, weaponTier: 3, items: [{id:"mount_van_ma",n:1},{id:"pet_tuyet_tho",n:1}] },
    offer: 'Con sói đầu đàn ở Hắc Phong Cốc đã thành tinh. Nó hống một tiếng là cả vùng xung quanh chấn động. Hạ nó, hoặc rủ thêm đồng môn.',
    progress: 'Khi Lang Vương tụ tuyệt kỹ, đánh liên tiếp để phá thế hoặc núp sau một trong hai tảng đá phía đông và tây bãi.',
    complete: 'Ngươi xứng danh Diệt Lang. Mở Thành tựu (Y) để xem manh mối bí cảnh.',
    hint: 'Hạ Hắc Phong Lang Vương ở giữa Hắc Phong Cốc.',
  },
  // Nhánh phụ của lò rèn: không nằm trên tuyến chính nên bỏ qua vẫn đi tiếp được.
  {
    id: 'da_biet_di', zoneId: 'nham_ai',
    name: 'Đá biết đi',
    giver: 'han_thiet',
    turnIn: 'han_thiet',
    level: 10,
    requires: 'thach_tam',
    objectives: [{ type: 'kill', monster: 'nham_lang', count: 6 }],
    rewards: { exp: 8600, gold: 220, items: [{ id: 'mat_luyen_thach', n: 6 }] },
    offer: 'Xe đá của ta bị chặn ở Nham Ải, phía tây Thạch Cốc. Phu xe thề là sói, mà búa bổ vào thì tóe lửa. Ngươi ra đó dẹp sáu con giúp ta.',
    progress: 'Con nào cào đất cúi đầu là sắp húc. Né sang bên, đừng lùi thẳng.',
    complete: 'Mảnh này rắn hơn đá Thạch Khôi. Sói thường không mọc được thứ này, hẳn có con đầu đàn.',
    hint: 'Hạ Nham Lang ở Nham Ải, phía tây Thạch Cốc.',
  },
  {
    id: 'nham_giac', zoneId: 'dai_nham_giac',
    name: 'Bốn sừng trên bãi đá',
    giver: 'han_thiet',
    turnIn: 'han_thiet',
    level: 12,
    requires: 'da_biet_di',
    objectives: [{ type: 'kill', monster: 'nham_giac_vuong', count: 1 }],
    rewards: { exp: 6000, gold: 500, items: [{ id: 'body_thach_tam', n: 1 }] },
    offer: 'Cuối Nham Ải có con sói bốn sừng khoác giáp đá. Giáp còn thì nó đánh phía trước. Giáp vỡ rồi thì coi chừng cái đuôi. Rủ thêm đồng môn mà đi.',
    progress: 'Nó quay lưng giơ đuôi là phải chạy lên phía đầu nó, nghe chưa.',
    complete: 'Giáp vỡ thành từng tảng thế này à... Ta mài lại cho ngươi một bộ, mặc vào mà nhớ mùi đá.',
    hint: 'Hạ Nham Giác Vương ở cuối Nham Ải.',
  },
  ...expeditionQuests(),
  // ---------- Nhiệm vụ riêng, mở khi đã thân thiết ----------
  {
    id: 'kin_van_hac', name: 'Chén trà thứ hai', giver: 'van_hac', turnIn: 'van_hac', level: 7, bond: 2,
    objectives: [{ type: 'talk', npc: 'ba_to' }, { type: 'kill', monster: 'thach_khoi', count: 6 }],
    rewards: { exp: 4000, gold: 200, items: [{ id: 'tay_tuy_dan', n: 1 }] },
    offer: 'Sư đệ ta từng hay ngồi ở thạch cốc phía tây. Nay nơi ấy đầy Thạch Khôi. Xin giúp ta ít trà ở chỗ Bà Tô, dọn chỗ đó, rồi rót một chén để lại.',
    progress: 'Trà thì ở dược điếm, còn chỗ ngồi cũ của đệ ấy ở thạch cốc phía tây xa.',
    complete: 'Chén trà cạn rồi? ...Gió ở đó khô lắm. Chắc là gió thôi.',
    hint: 'Xin trà của Bà Tô, dọn Thạch Khôi ở thạch cốc.',
  },
  {
    id: 'kin_han_thiet', name: 'Lửa mười năm', giver: 'han_thiet', turnIn: 'han_thiet', level: 7, bond: 2,
    objectives: [{ type: 'talk', npc: 'ly_tuan_son' }, { type: 'kill', monster: 'thach_khoi', count: 8 }],
    rewards: { exp: 4000, gold: 100, items: [{ id: 'mat_luyen_thach', n: 12 }] },
    offer: 'Muốn rèn lại đao thì phải biết nó gãy thế nào. Người duy nhất thấy là lão Lý. Ta không đi hỏi đâu. Ngươi đi. Tiện đập tám con Thạch Khôi cho ta lấy đá tôi.',
    progress: 'Hỏi lão Lý chưa? Hỏi rồi thì đập đá đi.',
    complete: 'Lão nói đao chặn ba nhát mới gãy à. Ba nhát... Thằng bé đứng lại chặn hậu. Lửa của ta không non.',
    hint: 'Hỏi Lý Tuần Sơn về thanh đao, hạ Thạch Khôi ở thạch cốc.',
  },
  {
    id: 'kin_ba_to', name: 'Thuốc trao tận tay', giver: 'ba_to', turnIn: 'ba_to', level: 7, bond: 2,
    objectives: [{ type: 'talk', npc: 'van_hac' }, { type: 'talk', npc: 'ly_tuan_son' }, { type: 'kill', monster: 'thanh_lang', count: 6 }],
    rewards: { exp: 4000, gold: 100, items: [{ id: 'pot_hp_2', n: 12 }, { id: 'pot_mp_2', n: 12 }] },
    offer: 'Ông già ngoài cổng ho mấy đêm nay, còn cậu Lý thì vai cũ lại đau. Đem thuốc cho hai người đó giúp lão thân, cứ bảo là hàng sắp hỏng. Mà đường tây có sói, dọn luôn cho xe chở thảo.',
    progress: 'Đưa thuốc rồi chứ? Nhớ nói là hàng sắp hỏng đấy nhé.',
    complete: 'Hai người đó tin thật à? Ha! ...Cái gì, cả hai đều gửi lời cảm ơn? Đồ lắm chuyện.',
    hint: 'Đưa thuốc cho Vân Hạc và Lý Tuần Sơn, hạ Thanh Lang ở thảo nguyên.',
  },
  {
    id: 'kin_ly_tuan_son', name: 'Đường tuần cũ', giver: 'ly_tuan_son', turnIn: 'ly_tuan_son', level: 9, bond: 2,
    objectives: [{ type: 'kill', monster: 'thanh_lang', count: 6 }, { type: 'kill', monster: 'hac_lang', count: 8 }],
    rewards: { exp: 5000, gold: 400, items: [{ id: 'mat_ho_phu', n: 3 }] },
    offer: 'Đường tuần đêm bỏ hoang mười năm. Ta muốn đi lại nó một lần. Dọn thảo nguyên và Hắc Phong Cốc, phần còn lại ta tự đi. Đây không phải quân lệnh, là ta nhờ.',
    progress: 'Từ thảo nguyên tới Hắc Phong Cốc. Đúng con đường em ta đã đi.',
    complete: 'Ta đi hết rồi. Cuối đường có một cành trúc, ai đó cắm từ lâu. Hóa ra không phải chỉ mình ta nhớ.',
    hint: 'Hạ Thanh Lang ở thảo nguyên và Hắc Lang ở Hắc Phong Cốc.',
  },
  {
    id: 'kin_thanh_y', name: 'Đất cháy', giver: 'thanh_y', turnIn: 'thanh_y', level: 7, bond: 2,
    objectives: [{ type: 'talk', npc: 'han_thiet' }, { type: 'kill', monster: 'moc_linh', count: 8 }],
    rewards: { exp: 4000, gold: 100, items: [{ id: 'pot_mp_3', n: 4 }, { id: 'pot_hp_3', n: 4 }] },
    offer: 'Ta muốn trồng lại vườn! Nhưng cuốc gãy rồi, ngươi hỏi Hàn Thiết giúp ta một cái được không? Với lại Mộc Linh nhiễm tà vẫn quanh quẩn ở đó. Đánh chúng tỉnh lại thôi, đừng giận chúng nhé.',
    progress: 'Hàn Thiết trông dữ vậy thôi, xin cuốc là cho đấy. Mộc Linh thì ở rừng tây bắc.',
    complete: 'Hàn Thiết rèn cho ta cuốc mới à? Có khắc cả một chiếc lá này. Ông ấy bảo là... vết búa lỡ tay? Ừ, tất nhiên rồi.',
    hint: 'Xin cuốc của Hàn Thiết, hạ Mộc Linh ở rừng Mộc Linh.',
  },
  {
    id: 'kin_to_lam', name: 'Đường về theo tiếng chuông', giver: 'to_lam', turnIn: 'to_lam', level: 7, bond: 2,
    objectives: [{ type: 'talk', npc: 'van_hac' }, { type: 'talk', npc: 'ly_tuan_son' }],
    rewards: { exp: 1800, gold: 60, items: [{ id: 'pot_mp_2', n: 2 }] },
    offer: 'Sương xuống là chẳng thấy cổng núi nữa. Hỏi Vân Hạc về giờ chuông chiều và Lý Tuần Sơn xem đi tới đâu còn nghe rõ nhé.',
    progress: 'Ta đang chờ tin từ trưởng lão và đội tuần sơn.',
    complete: 'Tận khúc quanh phía tây vẫn nghe được ư? Ta sẽ chấm một giọt mực vàng ở đó. Từ nay ai lạc cũng biết lúc nào cần lắng tai.',
    hint: 'Hỏi Vân Hạc và Lý Tuần Sơn rồi trở lại gặp Tố Lam.',
  },
];

const byId = new Map(QUESTS.map((q) => [q.id, q]));
// Tuyến thôn bị tập kích được lưu riêng. Khóa và tiến độ cũ vẫn dùng cho phần thưởng tuyến chính.
export const OPENING_QUEST_IDS: Readonly<Record<string,string>> = {
  nhap_mon:'nhap_mon', duoc_diem:'duoc_diem', nan_lon_rung:'nan_lon_rung',
  thit_tru:'thit_tru', soi_xanh:'soi_xanh', moc_linh:'moc_linh',
  thach_tam:'thach_tam', hac_lang:'hac_lang', lang_vuong:'lang_vuong',
};

export function savedQuestId(id: string): string {
  return Object.hasOwn(OPENING_QUEST_IDS,id) ? OPENING_QUEST_IDS[id] : id;
}

export function getQuest(id: string): QuestDef | undefined {
  return byId.get(id);
}

/** Trạng thái nhiệm vụ của một nhân vật (lưu trong file nhân vật). */
export interface QuestLog {
  /** Nhiệm vụ đang làm: id → tiến độ từng mục tiêu (số quái đã giết / đã nói chuyện). */
  active: Record<string, number[]>;
  done: string[];
}

export function emptyQuestLog(): QuestLog {
  return { active: {}, done: [] };
}

/** Lý do chưa nhận được nhiệm vụ, hoặc null nếu nhận được. */
export function questAvailability(q: QuestDef, log: QuestLog, level: number, bondLevelOf?: (npc: string) => number): string | null {
  if (log.done.includes(q.id)) return 'Đã hoàn thành.';
  if (log.active[q.id]) return 'Đang làm.';
  if (q.requires && !log.done.includes(q.requires)) return `Cần hoàn thành "${getQuest(q.requires)?.name}" trước.`;
  if (q.bond && (bondLevelOf?.(q.giver) ?? 0) < q.bond) return 'Cần thân thiết hơn.';
  if (level < q.level) return `Cần đạt cấp ${q.level}.`;
  return null;
}

/** Tiến độ hiện tại của từng mục tiêu; mục tiêu thu thập đếm trực tiếp trong túi. */
export function objectiveProgress(q: QuestDef, prog: number[], countInBag: (id: string) => number): number[] {
  return q.objectives.map((o, i) => {
    if (o.type === 'collect') return Math.min(o.count, countInBag(o.item));
    if (o.type === 'talk') return Math.min(1, prog[i] ?? 0);
    if (o.type === 'field') return Math.min(o.count, doneCount(prog[i] ?? 0) + countInBag(o.item));
    return Math.min(o.count, prog[i] ?? 0);
  });
}

export function objectiveTarget(o: Objective): number {
  return o.type === 'talk' ? 1 : o.count;
}

export function questComplete(q: QuestDef, prog: number[], countInBag: (id: string) => number): boolean {
  const p = objectiveProgress(q, prog, countInBag);
  return q.objectives.every((o, i) => p[i] >= objectiveTarget(o));
}
