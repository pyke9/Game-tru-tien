/**
 * Kỳ ngộ: chuyện gặp dọc đường, chỉ riêng người gặp thấy. Bốn chuyện chính có đoạn sau tùy lựa chọn cũ,
 * ba chuyện nhỏ có thể gặp lại. Vàng tính theo đơn vị trong FATE.gold, tâm cảnh theo điểm, exp theo phần của cấp hiện tại.
 */

export interface FateOutcome {
  text: string;
  gold?: number;
  items?: { id: string; n: number }[];
  mind?: number;
  /** Phần tu vi của cấp hiện tại. */
  exp?: number;
  /** Phần sinh lực tối đa được hồi (dương) hoặc mất (âm, không bao giờ gục). */
  hp?: number;
  bond?: Record<string, number>;
}

export interface FateChoice {
  id: string;
  label: string;
  /** Trả ngay khi chọn. */
  cost?: { gold?: number; item?: { id: string; n: number } };
  /** Tỉ lệ thành; không thành thì nhận `lose`. */
  odds?: number;
  /** Phải thắng trận riêng mới được `out`. */
  fight?: { monster: string; n: number; hp?: number; atk?: number; name: string };
  out: FateOutcome;
  lose?: FateOutcome;
}

/** Hình dựng tại chỗ (client/src/entities/fateScene.ts). */
export type FateLook = 'elder' | 'merchant' | 'youth' | 'cart' | 'sword' | 'pup' | 'wolf' | 'chest' | 'spring';

export interface FateDef {
  id: string;
  title: string;
  look: FateLook;
  level: number;
  /** Chuyện nhỏ, gặp lại được, không để lại hậu quả. */
  again?: boolean;
  /** Đoạn sau của một chuyện cũ. */
  after?: { id: string; choices: string[] };
  text: string;
  choices: FateChoice[];
}

export const FATES: readonly FateDef[] = [
  // ---------- Lão ăn xin ----------
  {
    id: 'lao_an_xin', title: 'Lão ăn xin gậy trúc', look: 'elder', level: 2,
    text: 'Một lão già rách rưới ngồi giữa đường, chìa cái bát mẻ ra. "Cậu trẻ, cho lão chút gì được không? Lão không trả lại được đâu nhé."',
    choices: [
      { id: 'vang', label: 'Cho vàng', cost: { gold: 6 }, out: { text: 'Lão cười, thiếu mất cái răng cửa. "Người cho mà không hỏi lại là người đi được xa."', mind: 4 } },
      { id: 'dan', label: 'Cho một viên Hồi Xuân Đan', cost: { item: { id: 'pot_hp_1', n: 1 } }, out: { text: 'Lão nuốt viên đan như nuốt kẹo. "Lửa hơi già. Nhưng lòng thì vừa."', mind: 3 } },
      { id: 'qua', label: 'Đi qua', out: { text: 'Sau lưng ngươi, tiếng gậy trúc gõ xuống đá đều đều, rồi im hẳn.' } },
    ],
  },
  {
    id: 'lao_ta_on', title: 'Bát mẻ đã đầy', look: 'elder', level: 2, after: { id: 'lao_an_xin', choices: ['vang', 'dan'] },
    text: 'Vẫn lão già ấy, nhưng lần này lão đứng thẳng, và cỏ quanh chân lão không hề lay. "Lão bảo không trả lại được, là lão nói dối. Chọn đi: một thứ cầm trên tay, hay một câu để trong lòng?"',
    choices: [
      { id: 'vat', label: 'Thứ cầm trên tay', out: { text: 'Lão thả vào tay ngươi mấy lá bùa còn ấm. Chớp mắt đã không thấy lão đâu.', items: [{ id: 'mat_ho_phu', n: 2 }] } },
      { id: 'loi', label: 'Câu để trong lòng', out: { text: '"Lôi kiếp không giết ai. Người ta chết vì quay đầu nhìn xem ai còn đứng sau lưng mình."', mind: 18 } },
    ],
  },
  {
    id: 'lao_gap_nan', title: 'Tiếng gậy trúc trong bầy sói', look: 'elder', level: 2, after: { id: 'lao_an_xin', choices: ['qua'] },
    text: 'Bầy sói vây kín một bóng người rách rưới. Lão nhận ra ngươi, và không hề kêu cứu. "Cứ đi tiếp đi, lão quen rồi."',
    choices: [
      { id: 'cuu', label: 'Xông vào cứu', fight: { monster: 'thanh_lang', n: 2, name: 'Sói đói' }, out: { text: '"Lần trước ngươi đi qua, lần này ngươi dừng lại. Lão chỉ nhớ lần sau thôi." Lão chỉ cho ngươi một lối thở mới.', mind: 10, exp: 0.05 }, lose: { text: 'Khi ngươi gượng dậy, bầy sói đã tan. Trên đất chỉ còn cái bát mẻ.', mind: -4 } },
      { id: 'qua', label: 'Lại đi qua', out: { text: 'Ngươi bước nhanh hơn. Cả đêm ấy ngươi nghe tiếng gậy trúc trong mơ.', mind: -12 } },
    ],
  },
  // ---------- Xe hàng ----------
  {
    id: 'xe_hang', title: 'Xe hàng giữa bầy sói', look: 'cart', level: 3,
    text: 'Một chiếc xe đổ nghiêng, hàng hóa vung vãi. Người chủ xe trèo trên cây gần đó, dưới gốc là tiếng gầm gừ. Chưa con sói nào để ý tới ngươi.',
    choices: [
      { id: 'danh', label: 'Đánh đuổi bầy sói', fight: { monster: 'thanh_lang', n: 2, name: 'Sói cướp đường' }, out: { text: 'Người chủ xe tụt xuống, tay còn run. "Ta tên Hồ Phúc. Ơn này ta nhớ cả đời!"', gold: 6, bond: { ly_tuan_son: 3 } }, lose: { text: 'Bầy sói đông hơn ngươi tưởng. Xe hàng bị xé nát, người chủ xe chạy thoát trong đêm.' } },
      { id: 'lay', label: 'Lặng lẽ lấy hàng rồi đi', out: { text: 'Bao vàng nặng tay hơn ngươi nghĩ. Từ trên cây, có người đã nhìn thấy mặt ngươi.', gold: 24, mind: -8 } },
      { id: 'bao', label: 'Đi báo đội tuần sơn', out: { text: 'Đội tuần sơn tới kịp cứu người, xe thì không. Lý Tuần Sơn ghi tên người báo tin vào sổ.', bond: { ly_tuan_son: 5 } } },
    ],
  },
  {
    id: 'xe_ta_on', title: 'Hồ Phúc trở lại', look: 'merchant', level: 3, after: { id: 'xe_hang', choices: ['danh'] },
    text: 'Hồ Phúc nhảy xuống xe, hớn hở: "Tìm ân nhân mãi! Chuyến này ta lãi lớn. Ngài lấy phần lãi, hay để ta chở thuốc cho dược điếm trên núi không lấy tiền công?"',
    choices: [
      { id: 'lai', label: 'Nhận phần lãi', out: { text: 'Hồ Phúc đếm vàng rất nhanh, rồi lén bỏ thêm một nắm.', gold: 22 } },
      { id: 'cho', label: 'Chở thuốc cho dược điếm', out: { text: 'Chiều hôm ấy, Bà Tô đếm bao thảo dược ba lần vẫn chưa tin.', bond: { ba_to: 8, thanh_y: 4 } } },
    ],
  },
  {
    id: 'xe_doi_no', title: 'Người trên cây năm ấy', look: 'merchant', level: 3, after: { id: 'xe_hang', choices: ['lay'] },
    text: 'Người đàn ông chặn đường ngươi, tay không tấc sắt. "Ta không đánh lại ngươi. Ta chỉ muốn hỏi: số vàng ấy là tiền thuốc của con ta. Ngươi có biết không?"',
    choices: [
      { id: 'tra', label: 'Trả lại gấp rưỡi', cost: { gold: 36 }, out: { text: 'Người ấy cầm túi vàng, cúi đầu rất lâu. Vai ngươi bỗng nhẹ hẳn.', mind: 20, bond: { ly_tuan_son: 4 } } },
      { id: 'choi', label: 'Nói là nhầm người', out: { text: 'Người ấy gật đầu, như thể đã đoán trước. Hôm sau cả chợ kể chuyện này.', mind: -10, bond: { ly_tuan_son: -5, ba_to: -5, thanh_y: -5 } } },
      { id: 'thuoc', label: 'Đưa hai viên Đại Hồi Xuân Đan cho đứa bé', cost: { item: { id: 'pot_hp_2', n: 2 } }, out: { text: '"Vàng thì ta không lấy nữa." Người ấy nắm chặt lọ đan rồi chạy đi.', mind: 8, bond: { ba_to: 3 } } },
    ],
  },
  // ---------- Tàn kiếm ----------
  {
    id: 'kiem_gay', title: 'Tàn kiếm phát sáng', look: 'sword', level: 5,
    text: 'Một thanh kiếm gãy cắm giữa đá, ánh xanh thở nhè nhẹ. Khi ngươi chạm vào, có giọng nói rất khẽ: "Đưa ta đi. Hoặc chôn ta. Đừng để ta đứng một mình ở đây nữa."',
    choices: [
      { id: 'giu', label: 'Mang tàn hồn theo', out: { text: 'Kiếm khí tràn vào kinh mạch, lạnh buốt. Ngươi mạnh lên, và đêm về không còn mơ giấc mơ của riêng mình.', exp: 0.08, mind: -10 } },
      { id: 'chon', label: 'Chôn cất đàng hoàng', out: { text: 'Ngươi đắp mộ, cắm một cành trúc. Gió ngừng một nhịp, như có người cúi chào.', mind: 8 } },
      { id: 'lo', label: 'Mang về cho Hàn Thiết', out: { text: 'Hàn Thiết cầm kiếm bằng hai tay, việc mà ông không làm với thứ gì khác.', bond: { han_thiet: 7 } } },
    ],
  },
  {
    id: 'kiem_doi_xac', title: 'Tàn hồn đòi thân xác', look: 'sword', level: 5, after: { id: 'kiem_gay', choices: ['giu'] },
    text: 'Bóng kiếm tách khỏi ngươi, đứng thành hình người. "Ta ở nhờ đủ lâu rồi. Thân này, ngươi nhường ta một nửa nhé?"',
    choices: [
      { id: 'danh', label: 'Đánh cho nó phục', fight: { monster: 'hac_lang', n: 1, hp: 2.4, atk: 1.15, name: 'Kiếm hồn' }, out: { text: 'Kiếm hồn quỳ xuống. "Được. Từ nay ta theo sau, không theo trong." Nó để lại phần tinh túy của mình.', items: [{ id: 'mat_luyen_thach', n: 8 }, { id: 'mat_ho_phu', n: 1 }] }, lose: { text: 'Kiếm hồn rút một phần tu vi rồi bỏ đi. Kinh mạch ngươi trống rỗng, nhưng yên tĩnh.', mind: -10 } },
      { id: 'tha', label: 'Dùng tâm cảnh tiễn nó đi', out: { text: 'Ngươi ngồi xuống, kể cho nó nghe trận đánh cuối cùng nó đã quên. Nghe xong, nó tan vào nắng.', mind: 12 } },
    ],
  },
  {
    id: 'kiem_bao_mong', title: 'Cành trúc trên mộ kiếm', look: 'sword', level: 5, after: { id: 'kiem_gay', choices: ['chon'] },
    text: 'Cành trúc ngươi cắm hôm nọ đã nảy lá. Giọng nói cũ vang lên, ấm hơn: "Ta nhớ ra rồi. Dưới chân ngươi là chỗ ta giấu đồ. Còn đây là bộ kiếm ta chưa kịp dạy ai."',
    choices: [
      { id: 'do', label: 'Đào chỗ giấu đồ', out: { text: 'Một hộp sắt gỉ, bên trong gói kỹ những viên đá còn nguyên hơi lửa.', items: [{ id: 'mat_luyen_thach', n: 5 }], gold: 8 } },
      { id: 'hoc', label: 'Học bộ kiếm', out: { text: 'Ngươi múa theo tới lúc trời ngả. Khi thu kiếm, trên mộ có thêm một chiếc lá.', exp: 0.1 } },
    ],
  },
  // ---------- Sói con ----------
  {
    id: 'soi_con', title: 'Sói con bên khóm linh thảo', look: 'pup', level: 4,
    text: 'Một con sói con kẹt chân trong bẫy, ngay cạnh khóm linh thảo quý. Nó nhe răng sữa, cố che khóm cỏ sau lưng, dù chẳng che được bao nhiêu.',
    choices: [
      { id: 'hai', label: 'Hái linh thảo, mặc nó', out: { text: 'Thảo còn đẫm sương. Khi ngươi quay đi, trong rừng có một tiếng tru đáp lại tiếng rên.', items: [{ id: 'mat_moc_dich', n: 6 }], gold: 8 } },
      { id: 'chua', label: 'Gỡ bẫy và băng bó', cost: { item: { id: 'pot_hp_1', n: 1 } }, out: { text: 'Nó cắn ngươi một cái, rồi liếm chỗ vừa cắn. Khóm thảo ngươi để yên.', mind: 6, bond: { thanh_y: 4 } } },
      { id: 'bo', label: 'Gỡ bẫy rồi đi ngay', out: { text: 'Nó khập khiễng chạy vào bụi, ngoái lại nhìn đúng một lần.', mind: 2 } },
    ],
  },
  {
    id: 'soi_me', title: 'Sói mẹ tìm tới', look: 'wolf', level: 4, after: { id: 'soi_con', choices: ['hai'] },
    text: 'Con sói lớn đứng chắn giữa đường. Sau lưng nó, sói con đi ba chân. Nó đã theo mùi thảo trên tay ngươi rất nhiều ngày.',
    choices: [
      { id: 'danh', label: 'Rút vũ khí', fight: { monster: 'hac_lang', n: 1, hp: 2, name: 'Sói mẹ' }, out: { text: 'Sói mẹ gục xuống, vẫn hướng về phía con. Bộ lông đen rất đáng giá. Ngươi không nhìn con nhỏ.', items: [{ id: 'mat_hac_mao', n: 6 }], gold: 10, mind: -6, bond: { thanh_y: -4 } }, lose: { text: 'Nó dừng lại trước cổ họng ngươi, rồi quay đi. Ngươi không hiểu vì sao.', mind: 3 } },
      { id: 'tra', label: 'Đặt lại sáu phần Mộc Linh Dịch', cost: { item: { id: 'mat_moc_dich', n: 6 } }, out: { text: 'Sói mẹ ngửi từng giọt, rồi ngậm gáy con đi vào sương. Từ đó tiếng tru đêm xa dần.', mind: 14 } },
    ],
  },
  {
    id: 'soi_dan_duong', title: 'Dấu chân nhỏ dẫn đường', look: 'pup', level: 4, after: { id: 'soi_con', choices: ['chua'] },
    text: 'Sói con đã chạy được bốn chân. Nó ngậm vạt áo ngươi, kéo tới một hốc cây tỏa hương: cả một ổ linh thảo trăm năm, thứ mà người ta đánh nhau để giành.',
    choices: [
      { id: 'hai', label: 'Hái một nửa', out: { text: 'Ngươi hái một nửa, để lại một nửa. Sói con vẫy đuôi, hình như thế là đúng luật.', items: [{ id: 'pot_hp_2', n: 6 }, { id: 'pot_mp_2', n: 6 }] } },
      { id: 'yen', label: 'Để yên, chỉ báo cho Thanh Y', out: { text: 'Thanh Y chạy một mạch tới, rồi ngồi xuống khóc vì vui. "Hạt giống! Ngươi biết đây là gì không, là hạt giống đấy!"', bond: { thanh_y: 10 }, mind: 5 } },
    ],
  },
  // ---------- Chuyện nhỏ, gặp lại được ----------
  {
    id: 'suoi_linh', title: 'Mạch linh tuyền', look: 'spring', level: 1, again: true,
    text: 'Một mạch nước nhỏ rỉ ra từ kẽ đá, bốc hơi trắng. Linh khí rất đậm, và hơi gắt.',
    choices: [
      { id: 'uong', label: 'Uống một ngụm lớn', odds: 0.65, out: { text: 'Linh khí tỏa khắp tay chân. Cả người nhẹ như mới tắm.', hp: 1, exp: 0.03 }, lose: { text: 'Nước lạnh như dao. Ngươi ho ra một ngụm máu bầm.', hp: -0.3 } },
      { id: 'ngoi', label: 'Ngồi bên cạnh một lúc', out: { text: 'Ngươi nghe nước chảy, không nghĩ gì. Thế là đủ.', mind: 2 } },
    ],
  },
  {
    id: 'ruong_cu', title: 'Rương gỗ dán bùa', look: 'chest', level: 1, again: true,
    text: 'Chiếc rương mốc nằm nửa chìm trong đất. Lá bùa trên nắp đã rách một góc, không rõ nó giữ của hay giữ thứ khác.',
    choices: [
      { id: 'mo', label: 'Xé bùa mở rương', odds: 0.6, out: { text: 'Bên trong là vàng, và một mùi rất cũ.', gold: 10 }, lose: { text: 'Khí đen bắn thẳng vào mặt ngươi. Dưới đáy rương chỉ có thêm một lá bùa nữa.', hp: -0.35, mind: -2 } },
      { id: 'dan', label: 'Dán lại lá bùa', out: { text: 'Ngươi vuốt phẳng góc bùa. Trong rương có tiếng thở phào.', mind: 3 } },
    ],
  },
  {
    id: 'lac_duong', title: 'Đệ tử lạc đường', look: 'youth', level: 1, again: true,
    text: '"Sư huynh... à không, sư tỷ... à không, tiền bối! Quảng trường ở hướng nào vậy? Ta đi vòng tảng đá này bốn lần rồi."',
    choices: [
      { id: 'chi', label: 'Chỉ đường cẩn thận', out: { text: 'Đệ tử ấy cảm ơn rối rít rồi chạy đi, đúng hướng. Lý Tuần Sơn sẽ bớt được một chuyến tìm người.', bond: { ly_tuan_son: 1 }, mind: 1 } },
      { id: 'cong', label: 'Xin chút công dẫn đường', out: { text: 'Đệ tử ấy dốc ngược túi. Đủ mua hai cái bánh bao.', gold: 3 } },
    ],
  },
];

const byId = new Map(FATES.map((f) => [f.id, f]));
export function getFate(id: string): FateDef | undefined {
  return byId.get(id);
}
