# K5 · Động tác dùng chung trên bộ 65 xương

Thử trên Lăng Tiêu nam, Lăng Tiêu nữ và Vân Hạc. Ảnh: [đi, chạy, rút kiếm và quay người](../../../docs/rut-kiem-va-chao.jpg), [chào ôm quyền](../../../docs/chao-om-quyen-nam-nu.jpg). Test: `tests/drawWeapon.test.ts`, `tests/clipReuse.test.ts`.

## Dùng chung, không sửa theo từng người

| Chuỗi | Clip | Ghi chú |
|---|---|---|
| Đứng, đi, chạy | `Breathing Idle`, `Walk`, `Run` | Ba model khớp tên và quan hệ xương nên chạy thẳng |
| Thế cầm kiếm | `Sword Idle` | Chung cho nam và nữ |
| Quay người tại chỗ của NPC | `Walk` ở trọng số thấp | Chân bước theo khi thân quay, không xoay trượt như tượng |
| Chào, trò chuyện | Clip ôm quyền tự dựng, `Talking 1` | NPC quay xong mới chào |

## Phải chỉnh theo vóc dáng

| Phần | Vì sao | Cách làm |
|---|---|---|
| Tay với chuôi kiếm | Vai, hông và chỗ đeo của mỗi người lệch nhau vài cm | Giải khớp vai và khuỷu tới đúng chuôi (`motion/armIk.ts`) |
| Vai khi với chéo | Tay đi thẳng thì bắp tay lún vào ngực, nữ rõ hơn nam | Xoay vai và cúi nhẹ về bên kiếm, khuỷu đưa ra trước |
| Hướng kiếm lúc rời vỏ | Đổi chỗ đột ngột làm mũi kiếm nhảy | Kiếm giữ hướng của vỏ rồi xoay dần về thế cầm |
| Vũ khí phái khác | Đeo lưng, thắt lưng, hai hông, đai trước | Năm chỗ đeo, mỗi chỗ một hướng khuỷu |

## Ngưỡng test đang giữ

| Phép đo | Ngưỡng |
|---|---|
| Bàn tay cách chuôi kiếm lúc nắm, nam và nữ, vóc nhỏ nhất và lớn nhất | dưới 4 cm |
| Sáu phái còn thiếu tầm với | dưới 8 cm |
| Khuỷu tay ở trước trục ngực khi với chéo | trên 12 cm |
| Mũi kiếm nhảy ở khung đổi chỗ | dưới 20 cm |
| Tốc độ tay khi rút, 30 và 60 FPS | không nhanh hơn chính cú chém của người đó |
| Vân Hạc lệch hướng nhìn người chơi | dưới 0,03 rad |
| Hông lệch khỏi giữa hai chân | dưới 12 cm |

## Giới hạn

Rút kiếm chỉ là hình ảnh: ra đòn ngay thì vũ khí có sẵn trong tay, thời điểm gây sát thương trên server không đổi. Tay trái chưa giữ vỏ kiếm khi rút.
