/**
 * Tính cách, khẩu vị và chuyện riêng của những người ở quảng trường.
 * Ba mạch chuyện móc vào nhau: vết sét của Vân Hạc, thanh đao gãy giữa Hàn Thiết và Lý Tuần Sơn,
 * và chuyện thuốc cho không hay thuốc bán giữa Bà Tô và Thanh Y. Bênh người này thường mất lòng người kia.
 */

export interface TasteDef {
  /** Tính cách và điều đang theo đuổi, hiện ở bảng Nhân duyên. */
  nature: string;
  goal: string;
  /** Lời gợi ý khi chưa thân. */
  hint: string;
  likes: { id: string; n: number }[];
  dislikes: string[];
  /** Lời chào theo bậc hảo cảm: Quen mặt, Thân thiết, Tri kỷ. Người lạ dùng câu chào trong npcs.ts. */
  greet: [string, string, string];
  thanks: Record<'liked' | 'plain' | 'disliked', string>;
}

/** Tố Lam vẽ lại yêu thú theo lời kể: `say` là lời nàng lúc vẽ, `note` là dòng ghi bên tranh, hiện cả trong sổ quái. */
export const SKETCHES: Readonly<Record<string, { say: string; note: string }>> = {
  da_tru: {
    say: 'Khoan, nó ủi đất hay đang ngửi? Ngươi cúi xuống làm thử ta xem. Phải rồi, cái gáy gù lên thế này.',
    note: 'Nét gáy vẽ ba lần mới đúng. Người kể bảo lúc nó ngẩng đầu, đất còn dính trên mũi.',
  },
  nham_lang: {
    say: 'Đá mọc trên lưng sói? Ngươi có chắc là không nhìn nhầm mỏm núi không. Vậy ta tô đá trước, sói sau.',
    note: 'Phiến vai to hơn đầu. Con đi đầu bầy còn có sừng, lần sau ai thấy thì kể thêm cho ta.',
  },
  loi_xa: {
    say: 'Nó ngóc đầu cao hơn người à? Đừng kể nhanh thế, tay ta đang run đây này.',
    note: 'Vảy bụng nhạt màu, xếp ngang như bậc thang. Dưới đất nó đi qua có vệt uốn, lần theo là gặp.',
  },
};

export const TASTES: Record<string, TasteDef> = {
  to_lam: {
    nature: 'Tỉ mỉ khi vẽ, hay quên khi đi đường.',
    goal: 'Vẽ một tấm bản đồ để người lạc đường vẫn tìm về được trong sương.',
    hint: 'Nàng đang tìm lông làm bút và nhựa cây để giữ màu.',
    likes: [{ id: 'mat_long_soi', n: 3 }, { id: 'mat_moc_dich', n: 3 }],
    dislikes: ['mat_da_tru'],
    greet: [
      'Giữ giúp ta mép giấy một chút. Gió hôm nay cứ thích lật sang trang khác.',
      'Ta chừa một chỗ bên cạnh cái tên của mình. Người đi dò đường cũng nên ký vào chứ.',
      'Nghe tiếng bước chân là ta biết ngươi đã về. Kể đi, hôm nay có con đường nào mới?',
    ],
    thanks: { liked: 'Đủ cho cả một cuốn địa đồ rồi!', plain: 'Để ta cất vào túi bên này.', disliked: 'Chết rồi, mỡ thấm vào giấy mất!' },
  },
  van_hac: {
    nature: 'Điềm đạm, nói ít, hay hỏi ngược lại.',
    goal: 'Tìm người đủ vững để trao lại việc giữ sơn môn.',
    hint: 'Trưởng lão ngồi thiền cả ngày, bên cạnh là chén trà đã nguội.',
    likes: [{ id: 'pot_mp_2', n: 2 }, { id: 'mat_moc_dich', n: 4 }],
    dislikes: ['mat_hac_mao', 'mat_long_soi'],
    greet: [
      'Lại là ngươi. Hôm nay tâm có tĩnh hơn hôm qua không?',
      'Ngồi xuống đi. Trà nguội rồi, nhưng có người uống cùng thì vẫn ngon.',
      'Ta nghe tiếng chân đã biết là ngươi. Cả đời ta chỉ nhận ra được hai người như vậy.',
    ],
    thanks: { liked: 'Ngươi để ý cả chuyện nhỏ thế này sao. Ta nhận.', plain: 'Lòng thành là đủ. Đa tạ.', disliked: 'Lông thú còn vương máu... Lần sau đừng mang đến trước mặt ta.' },
  },
  han_thiet: {
    nature: 'Cộc lốc, thẳng như búa, giận nhanh nguội chậm.',
    goal: 'Rèn lại một thanh đao đã gãy mười năm.',
    hint: 'Thợ rèn liếc bao đá của người khác lâu hơn liếc vàng.',
    likes: [{ id: 'mat_luyen_thach', n: 2 }, { id: 'mat_thach_phien', n: 4 }],
    dislikes: ['mat_moc_dich', 'pot_mp_1'],
    greet: [
      'Ừ, ngươi. Đồ còn tốt không, đưa ta xem lưỡi.',
      'Vào đi, đứng xa lửa một chút. Đồ của ngươi ta mài riêng rồi.',
      'Lò này ngươi cứ coi như của mình. Trừ cái búa. Cái búa thì không.',
    ],
    thanks: { liked: 'Đá tốt. Hừm. Không có gì phải nói thêm.', plain: 'Để đó.', disliked: 'Thứ nước này dập tắt lửa của ta à? Cầm về đi... thôi, để đấy.' },
  },
  ba_to: {
    nature: 'Đon đả, tính toán, thương người mà không chịu nhận.',
    goal: 'Giữ dược điếm sống được để không ai thiếu thuốc.',
    hint: 'Bà chủ tiệm khen da thú người khác mang về rất nhiều lần.',
    likes: [{ id: 'mat_da_tru', n: 5 }, { id: 'mat_long_soi', n: 4 }],
    dislikes: ['pot_hp_1', 'pot_mp_1'],
    greet: [
      'Khách quen đây rồi! Hôm nay không bớt đâu, nhưng lão thân nói chuyện thì miễn phí.',
      'Gầy đi rồi đấy. Ăn gì chưa? Trong bếp còn cháo, đừng để người khác thấy.',
      'Con về rồi à. Tiệm này lão thân mở cho thiên hạ, còn ghế kia để dành cho con.',
    ],
    thanks: { liked: 'Ôi chao, đúng thứ lão thân đang thiếu để lót áo mùa đông!', plain: 'Có quà là quý rồi, lão thân không chê.', disliked: 'Mua ở tiệm lão thân rồi đem tặng lại lão thân? Khéo thật đấy.' },
  },
  ly_tuan_son: {
    nature: 'Kỷ luật, cứng nhắc, tự trách mình nhiều hơn trách người.',
    goal: 'Không để thêm một người nào của đội không trở về.',
    hint: 'Đội trưởng đếm số bình thuốc trong túi quân mỗi sáng, lần nào cũng thiếu.',
    likes: [{ id: 'pot_hp_2', n: 2 }, { id: 'mat_hac_mao', n: 3 }],
    dislikes: ['pot_mp_1', 'pot_mp_2'],
    greet: [
      'Báo tên... à, là ngươi. Phía tây hôm nay có dấu chân mới, đi sát đường mà về.',
      'Đứng nghỉ. Ở đây không cần chào theo quân lệnh.',
      'Đội tuần sơn có mười hai cái tên. Ta vừa viết cái thứ mười ba.',
    ],
    thanks: { liked: 'Thứ này cứu được một mạng người. Ta ghi vào sổ quân.', plain: 'Đã nhận. Sẽ chia cho anh em.', disliked: 'Lính của ta không vận linh lực. Mang cho người cần đi.' },
  },
  thanh_y: {
    nature: 'Dịu dàng, tò mò, cứng đầu khi nói tới cỏ cây.',
    goal: 'Trồng lại vườn linh thảo đã cháy, để thuốc không còn phải bán.',
    hint: 'Cô gái hái thuốc nâng từng giọt nhựa cây như nâng trứng.',
    likes: [{ id: 'mat_moc_dich', n: 3 }, { id: 'pot_mp_1', n: 4 }],
    dislikes: ['mat_da_tru', 'mat_hac_mao'],
    greet: [
      'Ngươi tới đúng lúc quá, mầm này vừa nhú sáng nay. Khẽ thôi nhé.',
      'Ta đặt tên cho cây bên trái theo tên ngươi. Nó cũng hay đứng nghiêng.',
      'Vườn có thêm người tưới thì đất cũng khác. Ngươi thấy mùi không? Mùi của nhà đấy.',
    ],
    thanks: { liked: 'Còn tươi quá! Ta sẽ chia cho cả ba luống.', plain: 'Cảm ơn ngươi, ta sẽ tìm chỗ dùng.', disliked: 'Con vật này... có đau lắm không? Ta không giữ được đâu.' },
  },
};

export interface TopicChoice {
  id: string;
  label: string;
  reply: string;
  bond?: Record<string, number>;
  mind?: number;
}

export interface TopicDef {
  id: string;
  npc: string;
  title: string;
  /** Bậc hảo cảm cần có (0..3). */
  level?: number;
  /** Nhiệm vụ phải xong trước. */
  quest?: string;
  /** Chỉ hiện khi kỳ ngộ này kết thúc theo một trong các hướng đã ghi. */
  fate?: { id: string; choices: string[] };
  text: string;
  choices: TopicChoice[];
}

export const TOPICS: readonly TopicDef[] = [
  {
    id: 'lam_1', npc: 'to_lam', title: 'Vì sao vẽ cả cái giếng?',
    text: 'Trên giấy chỉ còn chỗ cho một dấu mực. Nên vẽ giếng cũ hay bia đá mới dựng?',
    choices: [
      { id: 'gieng', label: 'Giếng cũ, người đi xa cần nước', reply: 'Ta cũng nghĩ vậy. Bia đá đâu có cho người ta uống.', bond: { to_lam: 6 } },
      { id: 'bia', label: 'Bia đá cao, từ xa đã thấy', reply: 'Vậy ta ghi thêm bên lề rằng đi qua bia là tới giếng.', bond: { to_lam: 4 } },
    ],
  },
  {
    id: 'lam_2', npc: 'to_lam', level: 1, title: 'Đường mất trong sương',
    text: 'Lần trước xuống núi, ta đi ngang một cây thông đến ba lần. Khi chẳng nhìn được xa, ngươi dựa vào đâu?',
    choices: [
      { id: 'am', label: 'Dừng lại nghe tiếng chuông', reply: 'Phải rồi! Có thứ chỉ cần nhắm mắt là tìm được.', bond: { to_lam: 9 } },
      { id: 'doi', label: 'Đợi đội tuần sơn', reply: 'Lý đội trưởng đã tìm ta đêm ấy. Ta còn nợ ông một đôi giày.', bond: { to_lam: 6, ly_tuan_son: 3 } },
    ],
  },
  {
    id: 'lam_3', npc: 'to_lam', level: 2, quest: 'kin_to_lam', title: 'Một nét mực cuối',
    text: 'Chỗ có thể nghe chuông, ta vẽ một vòng tròn. Bản đầu tiên này nên trao cho ai?',
    choices: [
      { id: 'linh', label: 'Để ở trạm tuần sơn', reply: 'Ta sẽ cuộn vào ống trúc cho khỏi ướt. Nhờ ngươi ký tên ở đây.', bond: { to_lam: 11, ly_tuan_son: 3 } },
      { id: 'moi', label: 'Tặng người mới lên núi', reply: 'Vậy mai ta mang ra cổng. Biết đâu có người cũng đi qua cây thông ấy ba lần.', bond: { to_lam: 13 } },
    ],
  },
  // ---------- Vân Hạc ----------
  {
    id: 'hac_1', npc: 'van_hac', title: 'Vì sao trưởng lão luôn đứng ở cổng?',
    text: 'Người lên núi, ai cũng hỏi đường. Người xuống núi thì không ai hỏi gì. Ngươi nghĩ ta đứng đây để chờ bên nào?',
    choices: [
      { id: 'len', label: 'Chờ người lên núi', reply: 'Câu trả lời của người trẻ. Giữ lấy nó, ít ai giữ được lâu.', bond: { van_hac: 4 } },
      { id: 'xuong', label: 'Chờ một người đã xuống núi', reply: 'Vân Hạc im lặng rất lâu rồi mới rót thêm chén trà thứ hai. "Ngươi nhìn kỹ hơn ta tưởng."', bond: { van_hac: 6 } },
      { id: 'khong', label: 'Trưởng lão chỉ lười đi thôi', reply: 'Vân Hạc bật cười. "Hàn Thiết cũng nói thế. Hai người chắc hợp nhau."', bond: { van_hac: 2, han_thiet: 2 } },
    ],
  },
  {
    id: 'hac_2', npc: 'van_hac', level: 1, title: 'Vết sét trên tay áo',
    text: 'Vết này là của sư đệ ta. Năm ấy đệ ấy độ kiếp, ta hộ pháp. Đạo thiên lôi thứ ba lệch về phía ta, và ta đã lùi một bước. Chỉ một bước. Ngươi có thấy bước ấy là sai không?',
    choices: [
      { id: 'sai', label: 'Sai. Người hộ pháp không được lùi', reply: 'Ta đợi mấy chục năm mới có người nói thẳng câu đó. Đau, nhưng nhẹ hơn tiếng an ủi.', bond: { van_hac: 7 }, mind: 5 },
      { id: 'khong', label: 'Không ai trách một người vì sợ', reply: 'Cảm ơn ngươi. Nhưng ta sợ nhất chính là những người không trách ta.', bond: { van_hac: 5 } },
    ],
  },
  {
    id: 'hac_3', npc: 'van_hac', level: 2, quest: 'kin_van_hac', title: 'Người giữ cổng kế tiếp',
    text: 'Sư đệ ta không chết dưới lôi kiếp. Đệ ấy bỏ đi, vì ta không dám nhìn mặt đệ ấy. Cả sơn môn vẫn tưởng ta hộ pháp trọn vẹn. Ta nên nói ra, hay mang chuyện này theo xuống mồ?',
    choices: [
      { id: 'noi', label: 'Nói ra trước toàn sơn môn', reply: 'Hôm sau Vân Hạc đứng giữa quảng trường kể hết. Lý Tuần Sơn quay lưng bỏ đi, nhưng trưởng lão lần đầu ngủ yên.', bond: { van_hac: 12, ly_tuan_son: -4 }, mind: 10 },
      { id: 'giu', label: 'Giữ kín, sơn môn cần chỗ dựa', reply: '"Vậy là ngươi gánh cùng ta." Vân Hạc trao cho ngươi một tấm lệnh bài cũ. Đội tuần sơn không hay biết gì, vẫn vững lòng.', bond: { van_hac: 8, ly_tuan_son: 4 }, mind: -5 },
    ],
  },
  // ---------- Hàn Thiết ----------
  {
    id: 'thiet_1', npc: 'han_thiet', title: 'Thanh đao gãy treo trên tường',
    text: 'Nhìn gì? Đao gãy. Không bán.',
    choices: [
      { id: 'hoi', label: 'Ai đã dùng nó?', reply: 'Một thằng ngốc gan to. Hết chuyện. ...Đường rèn trên lưỡi là của ta.', bond: { han_thiet: 5 } },
      { id: 'rut', label: 'Xin lỗi, ta không nên hỏi', reply: 'Biết điều. Ít người biết điều.', bond: { han_thiet: 4 } },
      { id: 'mua', label: 'Ta trả giá cao cho nó', reply: 'Cửa ở đằng kia.', bond: { han_thiet: -3, ba_to: 2 } },
    ],
  },
  {
    id: 'thiet_2', npc: 'han_thiet', level: 1, title: 'Mười năm chưa rèn lại được',
    text: 'Đao ấy ta rèn cho em trai lão Lý. Trận sương mù, đao gãy, người không về. Lão Lý nói tại lửa của ta non. Ta nói tại lão cho quân đi đêm. Mười năm rồi. Ngươi nói đi, tại ai?',
    choices: [
      { id: 'lua', label: 'Lửa non thì đao gãy', reply: 'Hàn Thiết quăng búa xuống đe, rồi nhặt lên. "Ừ. Ta biết. Ta biết từ lâu rồi."', bond: { han_thiet: 3, ly_tuan_son: 5 } },
      { id: 'lenh', label: 'Lệnh đi đêm mới là sai', reply: 'Hừ. Cuối cùng cũng có người nói thế. Mà nói xong ta cũng chẳng thấy khá hơn.', bond: { han_thiet: 7, ly_tuan_son: -4 } },
      { id: 'suong', label: 'Tại sương mù. Hai người đều mất cậu ấy', reply: 'Hàn Thiết không đáp. Nhưng hôm ấy lò rèn tắt lửa sớm, và có người thấy hai vò rượu.', bond: { han_thiet: 4, ly_tuan_son: 3 } },
    ],
  },
  {
    id: 'thiet_3', npc: 'han_thiet', level: 2, quest: 'kin_han_thiet', title: 'Mẻ lửa cuối cùng',
    text: 'Đủ lửa rồi. Đao nối được. Nhưng nối xong nó là đao mới, vết gãy của thằng bé mất luôn. Hoặc ta để vết gãy lại, thì nó mãi là đồ treo tường. Ngươi chọn.',
    choices: [
      { id: 'noi', label: 'Nối lại, để nó che chở người khác', reply: 'Lưỡi đao sáng lên một đường xanh. Hàn Thiết trao nó cho đội tuần sơn, không nói một lời nào.', bond: { han_thiet: 9, ly_tuan_son: 6 } },
      { id: 'giu', label: 'Giữ vết gãy, để còn nhớ', reply: 'Hàn Thiết lau thanh đao rồi treo lại chỗ cũ, thấp hơn một chút, vừa tầm tay với.', bond: { han_thiet: 13 }, mind: 5 },
    ],
  },
  // ---------- Bà Tô ----------
  {
    id: 'to_1', npc: 'ba_to', title: 'Đan này có đắt quá không?',
    text: 'Đắt? Củi đắt, thảo đắt, cái lưng già của lão thân cũng đắt! Thế ngươi định trả bao nhiêu nào?',
    choices: [
      { id: 'du', label: 'Trả đủ, không mặc cả', reply: 'Dễ thế thì mất vui! ...Nhưng lão thân nhớ mặt ngươi rồi.', bond: { ba_to: 4 } },
      { id: 'ky', label: 'Kì kèo tới cùng', reply: 'Hai người cãi nhau một chén trà, rồi bà cười vang. "Được! Có nghề buôn bán đấy!"', bond: { ba_to: 6 } },
      { id: 'thuoc', label: 'Thanh Y cho không đấy thôi', reply: 'Nụ cười của bà tắt đi một nhịp. "Ừ. Nó cho không. Còn tiền thảo ai trả, ngươi đã hỏi nó chưa?"', bond: { ba_to: -3, thanh_y: 3 } },
    ],
  },
  {
    id: 'to_2', npc: 'ba_to', level: 1, title: 'Cuốn sổ nợ dưới quầy',
    text: 'Suỵt! Sổ này là người ta thiếu thuốc, lão thân ghi rồi... quên đòi. Ba trăm mười hai cái tên. Đừng kể với Thanh Y, nó tưởng lão thân chỉ biết tiền.',
    choices: [
      { id: 'kin', label: 'Hứa giữ kín', reply: 'Ngoan. Mồm kín thì thuốc ngọt. Bà dúi vào tay ngươi một viên kẹo gừng.', bond: { ba_to: 7 } },
      { id: 'ke', label: 'Thanh Y nên được biết', reply: 'Hôm sau Thanh Y tới quét sân tiệm, không nói gì. Bà Tô lườm ngươi nửa ngày, mắt đỏ hoe.', bond: { ba_to: -3, thanh_y: 8 } },
    ],
  },
  {
    id: 'to_3', npc: 'ba_to', level: 2, quest: 'kin_ba_to', title: 'Công thức để lại cho ai',
    text: 'Tay lão thân bắt đầu run rồi. Công thức gia truyền này, lão thân bán cho thương hội thì tiệm sống thêm ba mươi năm. Còn cho con bé Thanh Y thì nó đem phát không cho cả thiên hạ. Con bảo sao?',
    choices: [
      { id: 'y', label: 'Truyền cho Thanh Y', reply: '"Biết ngay mà." Bà gói cuốn sách vào tấm vải hoa, buộc nơ thật cẩn thận. Bà không đòi lại nữa.', bond: { ba_to: 8, thanh_y: 8 } },
      { id: 'ban', label: 'Bán, để tiệm còn mãi', reply: 'Tiệm có mái ngói mới. Thanh Y không nói gì, chỉ thôi ghé qua vào buổi sáng.', bond: { ba_to: 14, thanh_y: -6 } },
    ],
  },
  // ---------- Lý Tuần Sơn ----------
  {
    id: 'ly_1', npc: 'ly_tuan_son', title: 'Đội tuần sơn có nhận thêm người không?',
    text: 'Mười hai người. Đủ quân số. Mà ngươi hỏi làm gì: muốn vinh, muốn lương, hay muốn đi?',
    choices: [
      { id: 'vinh', label: 'Muốn được người ta nhớ tên', reply: 'Tên thì khắc lên bia, mà bia thì ta khắc đủ nhiều rồi. Nghĩ lại đi.', bond: { ly_tuan_son: 2 } },
      { id: 've', label: 'Muốn mọi người đều về được', reply: 'Đội trưởng nhìn ngươi, lần đầu tiên không phải để kiểm tra quân phục.', bond: { ly_tuan_son: 6 } },
      { id: 'luong', label: 'Muốn lương', reply: 'Thật thà. Lương mười vàng, chậm hai tháng. Vẫn muốn chứ?', bond: { ly_tuan_son: 3, ba_to: 1 } },
    ],
  },
  {
    id: 'ly_2', npc: 'ly_tuan_son', level: 1, title: 'Cái tên thứ mười ba trong sổ',
    text: 'Em ta. Đêm ấy có sương, ta ra lệnh đi vì trại bên kia đang cháy. Trại cứu được. Em ta thì không. Người ta gọi đó là chiến công. Ngươi gọi là gì?',
    choices: [
      { id: 'cong', label: 'Là chiến công. Cả trại đã sống', reply: 'Quân lệnh cũng nói vậy. Cảm ơn. Lần sau nói nhỏ hơn thôi.', bond: { ly_tuan_son: 6 } },
      { id: 'mat', label: 'Là mất mát. Cả hai đều đúng', reply: 'Đội trưởng gấp cuốn sổ. "Lão Hàn cũng nên nghe câu này."', bond: { ly_tuan_son: 6, han_thiet: 3 } },
      { id: 'dao', label: 'Nếu đao không gãy thì đã khác', reply: 'Ta cũng nghĩ thế, mười năm nay. Đừng nói với lão ta là ta còn nghĩ thế.', bond: { ly_tuan_son: 8, han_thiet: -4 } },
    ],
  },
  {
    id: 'ly_3', npc: 'ly_tuan_son', level: 2, quest: 'kin_ly_tuan_son', title: 'Đường tuần đêm',
    text: 'Đường tuần cũ đã sạch sói. Giờ ta có thể mở lại tuần đêm: dân ngoài thôn an toàn hơn, nhưng quân ta lại đi trong sương. Hoặc đóng hẳn, và dân phải tự lo sau canh hai. Ta không muốn quyết một mình nữa.',
    choices: [
      { id: 'mo', label: 'Mở lại, có đèn và có đôi', reply: 'Từ đó mỗi tối có một hàng đèn đi dọc sườn tây. Vân Hạc đứng ở cổng đếm từng ngọn cho tới khi đủ.', bond: { ly_tuan_son: 10, van_hac: 4 } },
      { id: 'dong', label: 'Đóng. Đủ người mất rồi', reply: 'Đội trưởng thở ra như trút được bộ giáp. Vài tuần sau, thảo dược của Thanh Y bị thú phá mất một luống.', bond: { ly_tuan_son: 13, thanh_y: -3 } },
    ],
  },
  // ---------- Thanh Y ----------
  {
    id: 'y_1', npc: 'thanh_y', title: 'Cô đang nói chuyện với cây à?',
    text: 'Ừ! Mà nó không trả lời, nên ta trả lời thay luôn. Ngươi có thấy lạ không?',
    choices: [
      { id: 'thu', label: 'Thử chào cái cây một câu', reply: 'Thanh Y ghé tai vào lá, gật gù. "Nó bảo ngươi nói to quá, nhưng nó thích."', bond: { thanh_y: 6 } },
      { id: 'la', label: 'Có hơi lạ thật', reply: 'Bà Tô cũng bảo thế. Hồi ta học việc ở tiệm, bà cấm ta nói với củ gừng.', bond: { thanh_y: 3, ba_to: 1 } },
      { id: 'ban', label: 'Cây này bán được bao nhiêu?', reply: 'Thanh Y đứng chắn trước chậu cây. "Không bán."', bond: { thanh_y: -3, ba_to: 3 } },
    ],
  },
  {
    id: 'y_2', npc: 'thanh_y', level: 1, title: 'Khu vườn đã cháy',
    text: 'Vườn cũ của ta ở phía tây. Có người lạ tới xin thuốc, ta cho, rồi họ đốt vườn để không ai khác có. Bà Tô bảo đó là vì ta cho không. Nếu ta lấy tiền, người ta có quý hơn không?',
    choices: [
      { id: 'cho', label: 'Đừng đổi vì kẻ xấu', reply: 'Mắt cô sáng lên. "Vậy ta trồng lại. Lần này trồng nhiều hơn chúng đốt."', bond: { thanh_y: 8, ba_to: -2 } },
      { id: 'gia', label: 'Lấy một chút, đủ mua hạt giống', reply: 'Một chút... như bà Tô vẫn làm sao? Ta từng nghĩ bà keo kiệt. Để ta nghĩ lại đã.', bond: { thanh_y: 4, ba_to: 5 } },
    ],
  },
  {
    id: 'y_3', npc: 'thanh_y', level: 2, quest: 'kin_thanh_y', title: 'Luống đầu tiên',
    text: 'Đất đã sạch tà khí, chỉ còn một nắm hạt. Trồng An Hồn Thảo thì chữa được người mất ngủ vì chiến trận, mà ba năm mới có. Trồng Chỉ Huyết Thảo thì tháng sau đội tuần sơn đã có thuốc. Ta muốn cả hai, nhưng hạt chỉ đủ một.',
    choices: [
      { id: 'an', label: 'An Hồn Thảo, cho những đêm dài', reply: 'Ba năm nữa sẽ có một chậu đặt trước cửa phòng Vân Hạc, và một chậu ở trại tuần sơn.', bond: { thanh_y: 11, van_hac: 4 }, mind: 5 },
      { id: 'chi', label: 'Chỉ Huyết Thảo, cho người đang chảy máu', reply: 'Tháng sau, sổ quân của Lý Tuần Sơn lần đầu ghi: đủ thuốc.', bond: { thanh_y: 9, ly_tuan_son: 6 } },
    ],
  },
  // ---------- Dư âm kỳ ngộ ----------
  {
    id: 'du_lao', npc: 'van_hac', fate: { id: 'lao_an_xin', choices: ['vang', 'dan'] }, title: 'Lão ăn xin bên đường',
    text: 'Một lão già rách rưới, gậy trúc, cười không có răng cửa? ...Đạo thiên lôi thứ ba cũng làm gãy răng cửa của sư đệ ta. Lão có nói gì về ta không?',
    choices: [
      { id: 'that', label: 'Lão không nhắc gì tới trưởng lão', reply: 'Vậy à. Thế thì chắc không phải. ...Hoặc đúng là đệ ấy.', bond: { van_hac: 4 } },
      { id: 'doi', label: 'Lão nói lão không giận nữa', reply: 'Ngươi nói dối rất vụng. Nhưng cảm ơn ngươi.', bond: { van_hac: 6 }, mind: -3 },
    ],
  },
  {
    id: 'du_xe', npc: 'ly_tuan_son', fate: { id: 'xe_hang', choices: ['lay'] }, title: 'Chuyện chiếc xe hàng bị lục',
    text: 'Có người báo mất hàng giữa lúc bị sói vây. Dấu giày để lại không phải của sói. Ngươi đi đường đó hôm ấy đúng không?',
    choices: [
      { id: 'nhan', label: 'Nhận lỗi', reply: 'Đội trưởng gạch một dòng trong sổ. "Sai thì sửa. Ta không ghi tên ngươi, nhưng ta nhớ."', bond: { ly_tuan_son: 4 }, mind: 6 },
      { id: 'choi', label: 'Ta không thấy gì cả', reply: 'Được. Đội trưởng nhìn xuống giày của ngươi, rồi nhìn đi chỗ khác.', bond: { ly_tuan_son: -6 } },
    ],
  },
  {
    id: 'du_kiem', npc: 'han_thiet', fate: { id: 'kiem_gay', choices: ['giu', 'lo'] }, title: 'Tàn kiếm ta nhặt được',
    text: 'Tiếng kiếm này... có người còn ở trong. Ngươi định dùng nó làm gì?',
    choices: [
      { id: 'dung', label: 'Hỏi cách để sống chung với nó', reply: 'Đừng ra lệnh cho nó. Đồ tốt thì tự biết việc. Người tốt cũng vậy.', bond: { han_thiet: 5 } },
      { id: 'nau', label: 'Nung chảy lấy sắt', reply: 'Có người chết hai lần dưới búa của ta à? Không. Cầm về.', bond: { han_thiet: -5 } },
    ],
  },
  {
    id: 'du_soi', npc: 'thanh_y', fate: { id: 'soi_con', choices: ['chua'] }, title: 'Con sói con bị thương',
    text: 'Vết băng trên chân nó là của ngươi buộc phải không? Buộc xấu lắm. Mà nó lành rồi, sáng nay còn ngồi ngoài hàng rào nhìn ta tưới cây.',
    choices: [
      { id: 'nuoi', label: 'Cứ để nó ở gần vườn', reply: 'Thế là vườn có lính gác. Lý Tuần Sơn mà biết thì ta chỉ sang ngươi nhé.', bond: { thanh_y: 7, ly_tuan_son: -2 } },
      { id: 'rung', label: 'Đưa nó về rừng', reply: 'Ừ. Thương thì phải để nó đi. Ta sẽ đưa nó tới bìa rừng.', bond: { thanh_y: 5 }, mind: 3 },
    ],
  },
];

const byId = new Map(TOPICS.map((t) => [t.id, t]));
export function getTopic(id: string): TopicDef | undefined {
  return byId.get(id);
}
