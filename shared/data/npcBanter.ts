/** Lý Tuần Sơn ghé chỗ Tố Lam vẽ bản đồ. Giọng từng người theo `npcStory.ts`: anh cứng nhắc, tự trách; cô tỉ mỉ khi vẽ, hay quên khi đi đường. */
export const BANTER_PAIR = ['ly_tuan_son', 'to_lam'] as const;
export type BanterWho = (typeof BANTER_PAIR)[number];
export interface BanterLine { who: BanterWho; text: string }

export const BANTERS: readonly (readonly BanterLine[])[] = [
  [
    { who: 'ly_tuan_son', text: 'Cô Tố. Sổ tuần ghi cô xuống núi giờ Mão, về giờ Tuất. Cách có hai dặm.' },
    { who: 'to_lam', text: 'Lúc đi ta đếm bước. Lúc về ta mải nhìn một cây thông, quên mất đang đếm tới đâu.' },
    { who: 'ly_tuan_son', text: 'Lẽ ra ta phải cắt người đi cùng. Lỗi ở ta.' },
    { who: 'to_lam', text: 'Lý đội trưởng, bản đồ có thêm cây thông ấy rồi. Lần sau ta lạc thì ông biết tìm ở đâu.' },
    { who: 'ly_tuan_son', text: '...Vẽ to lên một chút.' },
  ],
  [
    { who: 'to_lam', text: 'Chỗ vách đá này, đội của ông gọi là gì? Ta để trống tên ba tháng nay.' },
    { who: 'ly_tuan_son', text: 'Không gọi. Chỗ đó ta mất dấu một người.' },
    { who: 'to_lam', text: 'Vậy ta không ghi tên. Ta chấm một ngọn đèn, ai đi đêm nhìn vào sẽ biết phải chậm lại.' },
    { who: 'ly_tuan_son', text: 'Được. Từ mai trạm phía tây sẽ thắp đúng một ngọn ở đó.' },
  ],
  [
    { who: 'ly_tuan_son', text: 'Mười hai người, mười hai tấm bản đồ. Ta đếm được mười một.' },
    { who: 'to_lam', text: 'Tấm thứ mười hai ở trong tay áo ông đấy. Sáng nay ông đưa ta sửa, sửa xong ông cất ngay.' },
    { who: 'ly_tuan_son', text: 'Đủ. Ta tự ghi mình một lỗi.' },
    { who: 'to_lam', text: 'Ghi nhỏ thôi. Lề sổ còn phải chừa chỗ cho mấy lần ta đi lạc.' },
  ],
];

/** Thời gian đọc hết một câu (ms): khoảng 13 chữ cái mỗi giây, đủ cho người đọc chậm. */
export const lineMs = (text: string): number => Math.min(7000, Math.max(2400, 900 + text.length * 75));
/** Nghỉ giữa hai câu, và giữa hai lần chuyện trò. */
export const LINE_GAP = 500;
export const BANTER_REST = 150_000;
export const banterMs = (id: number): number => BANTERS[id].reduce((s, l) => s + lineMs(l.text) + LINE_GAP, 0);
