# K2 · Họ chuyển động của quái và thú

Đo trên file GLB của game bằng `npx tsx tools/models/families.mts`; chạy lại lệnh này khi thêm loài mới. Một họ là các loài trùng hoàn toàn tên xương và quan hệ cha con. Mọi loài đều nhìn về +Z, trục đứng +Y (test `rigContract`).

Kết luận chính:

- Họ sói (H1) mượn bước chân của nhau được ngay. Loài lệch nhất là Viêm Lang vì chân cao: trượt tăng từ 12% lên 23% khi đi.
- Liệt Diễm mượn clip chạy của Huyết Vương thì chân trượt gần hết bước (98%), Thực Khôi và Tử Lân bị lún. Các cặp này giữ clip riêng.
- Dã Trư đối chứng: 6–13% trượt từ 1,2 đến 7 m/s, hướng bước lệch tối đa 0,3°.
- Bảng này đo bước đi và chạy. Đòn đánh, lấy đà và chết còn phụ thuộc hình dáng nên mỗi loài mới vẫn phải qua test thời điểm trúng của D2.

## Họ theo bộ xương

| Họ | Số xương | Loài | Clip có sẵn | Tư thế nghỉ lệch nhất trong họ | Đốt xương lệch tỷ lệ nhất |
|---|---:|---|---|---|---|
| H1 | 31 | `thanh_lang`, `hac_lang`, `suong_lang`, `viem_lang`, `tich_lang`, `nguyet_lang`, `van_lang`, `nham_lang`, `nham_giac_vuong`, `linh_ho` | Idle, Walk, Run, Attack, Charge, Death | 34° ở Tail1 (viem_lang) | 42% ở Tail4 (nham_lang) |
| H2 | 30 | `da_tru`, `hong_tru`, `kim_tru`, `co_tru` | Idle, Walk, Run, Attack, Death, Charge | 0° ở  (hong_tru) | 27% ở Neck3 (hong_tru) |
| H3 | 39 | `thach_khoi`, `loi_khoi`, `ngoc_khoi`, `thuc_khoi` | Idle, Walk, Run, Attack, Charge, Death | 0° ở  (loi_khoi) | 27% ở Head (thuc_khoi) |
| H4 | 32 | `van_ma`, `ngoc_loc`, `tu_lan` | Idle, Walk, Run | 0° ở  (ngoc_loc) | 29% ở Tail2 (tu_lan) |
| H5 | 41 | `huyet_vuong`, `liet_diem` | Idle, Walk, Run, Attack, Charge, Death | 68° ở RightFing2 (liet_diem) | 36% ở Head (liet_diem) |
| H6 | 43 | `moc_linh`, `am_linh` | Idle, Walk, Run, Attack, Charge, Death | 0° ở  (am_linh) | 119% ở Toes_L (am_linh) |
| H7 | 35 | `diep_linh`, `vo_cuc_vuong` | Idle, Walk, Run, Attack, Charge, Death | 7° ở LeftForeArm (vo_cuc_vuong) | 49% ở Spine1 (vo_cuc_vuong) |
| H8 | 36 | `bang_khoi`, `tran_thien` | Idle, Walk, Run, Attack, Charge, Death | 9° ở LeftFing2 (tran_thien) | 55% ở Head (tran_thien) |
| H9 | 49 | `bach_nha` | Idle, Walk, Run, Attack, Charge, Death | chỉ một loài | – |
| H10 | 31 | `xich_vuong` | Idle, Walk, Run, Attack, Death, Charge | chỉ một loài | – |
| H11 | 54 | `tan_linh` | Idle, Walk, Run, Attack, Charge, Death | chỉ một loài | – |
| H12 | 26 | `ngan_linh` | Idle, Walk, Run, Attack, Charge, Death | chỉ một loài | – |
| H13 | 66 | `tinh_quan` | Idle, Walk, Run, Attack, Charge, Death | chỉ một loài | – |
| H14 | 65 | `quy_khu_chu` | Idle, Walk, Run, Attack, Charge, Death | chỉ một loài | – |
| H15 | 37 | `ngan_ha` | Idle, Walk, Run, Charge, Attack, Death | chỉ một loài | – |
| H16 | 47 | `hac_phong_vuong` | Idle, Walk, Run, Charge, Attack, Death | chỉ một loài | – |
| H17 | 32 | `tuyet_tho` | Idle, Walk, Run | chỉ một loài | – |
| H18 | 47 | `thanh_dieu` | Idle, Run | chỉ một loài | – |

## Dùng lại bước chân trong cùng họ

Clip của loài cho chạy trên loài nhận, hông đặt lại theo cỡ. Trượt là phần lệch trung bình của bàn chân chống so với tốc độ đất; lún là bàn chân thấp hơn tư thế nghỉ.

| Họ | Clip | Loài cho → loài nhận | Trượt: clip riêng / clip mượn | Lệch hướng mượn | Lún mượn (cm) | Kết luận |
|---|---|---|---|---|---|---|
| H1 | Walk | thanh_lang → hac_lang | 13% / 13% | 0,1° | -0,1 | dùng chung |
| H1 | Run | thanh_lang → hac_lang | 7% / 7% | 0,0° | -1,9 | dùng chung |
| H1 | Walk | thanh_lang → suong_lang | 12% / 12% | 0,1° | -0,1 | dùng chung |
| H1 | Run | thanh_lang → suong_lang | 7% / 6% | 0,0° | -1,8 | dùng chung |
| H1 | Walk | thanh_lang → viem_lang | 12% / 23% | 0,1° | -0,0 | dùng chung |
| H1 | Run | thanh_lang → viem_lang | 7% / 14% | 0,0° | -2,8 | dùng chung |
| H1 | Walk | thanh_lang → tich_lang | 12% / 12% | 0,1° | -0,1 | dùng chung |
| H1 | Run | thanh_lang → tich_lang | 7% / 7% | 0,0° | -1,9 | dùng chung |
| H1 | Walk | thanh_lang → nguyet_lang | 12% / 12% | 0,1° | -0,1 | dùng chung |
| H1 | Run | thanh_lang → nguyet_lang | 7% / 6% | 0,0° | -1,8 | dùng chung |
| H1 | Walk | thanh_lang → van_lang | 12% / 12% | 0,1° | -0,1 | dùng chung |
| H1 | Run | thanh_lang → van_lang | 7% / 7% | 0,0° | -1,9 | dùng chung |
| H1 | Walk | thanh_lang → nham_lang | 12% / 12% | 0,1° | -0,1 | dùng chung |
| H1 | Run | thanh_lang → nham_lang | 7% / 7% | 0,0° | -1,9 | dùng chung |
| H1 | Walk | thanh_lang → nham_giac_vuong | 13% / 13% | 0,1° | -0,1 | dùng chung |
| H1 | Run | thanh_lang → nham_giac_vuong | 7% / 7% | 0,0° | -1,9 | dùng chung |
| H1 | Walk | thanh_lang → linh_ho | 12% / 16% | 0,1° | -0,2 | dùng chung |
| H1 | Run | thanh_lang → linh_ho | 7% / 10% | 0,0° | -0,9 | dùng chung |
| H2 | Walk | da_tru → hong_tru | 11% / 11% | 0,0° | 0,0 | dùng chung |
| H2 | Run | da_tru → hong_tru | 14% / 13% | 0,0° | -0,1 | dùng chung |
| H2 | Walk | da_tru → kim_tru | 12% / 12% | 0,0° | 0,0 | dùng chung |
| H2 | Run | da_tru → kim_tru | 13% / 13% | 0,0° | -0,1 | dùng chung |
| H2 | Walk | da_tru → co_tru | 14% / 13% | 0,0° | 0,0 | dùng chung |
| H2 | Run | da_tru → co_tru | 13% / 13% | 0,0° | -0,1 | dùng chung |
| H3 | Walk | thach_khoi → loi_khoi | 32% / 32% | 0,0° | -0,3 | dùng chung |
| H3 | Run | thach_khoi → loi_khoi | 13% / 13% | 0,2° | -1,1 | dùng chung |
| H3 | Walk | thach_khoi → ngoc_khoi | 32% / 32% | 0,0° | -0,3 | dùng chung |
| H3 | Run | thach_khoi → ngoc_khoi | 13% / 13% | 0,2° | -1,1 | dùng chung |
| H3 | Walk | thach_khoi → thuc_khoi | 25% / 31% | -0,0° | -5,3 | cần chỉnh |
| H3 | Run | thach_khoi → thuc_khoi | 13% / 13% | 0,0° | -6,5 | cần chỉnh |
| H4 | Walk | van_ma → ngoc_loc | 12% / 12% | 0,0° | -0,2 | dùng chung |
| H4 | Run | van_ma → ngoc_loc | 4% / 4% | 0,0° | -4,9 | dùng chung |
| H4 | Walk | van_ma → tu_lan | 12% / 12% | 0,0° | -7,5 | cần chỉnh |
| H4 | Run | van_ma → tu_lan | 5% / 4% | 0,0° | -12,4 | cần chỉnh |
| H5 | Walk | huyet_vuong → liet_diem | 10% / 18% | -0,0° | 1,9 | dùng chung |
| H5 | Run | huyet_vuong → liet_diem | 22% / 98% | -0,2° | -2,7 | cần chỉnh |
| H6 | Walk | moc_linh → am_linh | 23% / 27% | -0,0° | 1,6 | dùng chung |
| H6 | Run | moc_linh → am_linh | 14% / 12% | 0,4° | -1,8 | dùng chung |
| H7 | Walk | diep_linh → vo_cuc_vuong | 54% / 29% | -0,0° | -2,9 | dùng chung |
| H7 | Run | diep_linh → vo_cuc_vuong | 22% / 15% | 0,1° | -2,7 | dùng chung |
| H8 | Walk | bang_khoi → tran_thien | 32% / 9% | -0,0° | -0,5 | dùng chung |
| H8 | Run | bang_khoi → tran_thien | 19% / 21% | 0,1° | -2,3 | dùng chung |

## Mượn clip giữa các họ

Chỉ liệt kê cặp có từ 45% tên xương trùng nhau. Các cặp còn lại phải có bảng tên xương, tư thế nghỉ và điểm chạm đất riêng nên coi như làm mới.

| Từ họ → sang họ | Xương trùng tên | Cần làm |
|---|---:|---|
| H1 (thanh_lang) → H2 (da_tru) | 68% | chuyển bằng bảng tên xương, chỉnh lại bàn chân |
| H1 (thanh_lang) → H4 (van_ma) | 72% | chuyển bằng bảng tên xương, chỉnh lại bàn chân |
| H1 (thanh_lang) → H10 (xich_vuong) | 71% | chuyển bằng bảng tên xương, chỉnh lại bàn chân |
| H1 (thanh_lang) → H17 (tuyet_tho) | 97% | gần như dùng thẳng, bỏ hoặc thêm xương phụ rồi đo lại |
| H2 (da_tru) → H4 (van_ma) | 94% | gần như dùng thẳng, bỏ hoặc thêm xương phụ rồi đo lại |
| H2 (da_tru) → H10 (xich_vuong) | 97% | gần như dùng thẳng, bỏ hoặc thêm xương phụ rồi đo lại |
| H2 (da_tru) → H17 (tuyet_tho) | 66% | chuyển bằng bảng tên xương, chỉnh lại bàn chân |
| H3 (thach_khoi) → H6 (moc_linh) | 91% | gần như dùng thẳng, bỏ hoặc thêm xương phụ rồi đo lại |
| H3 (thach_khoi) → H9 (bach_nha) | 80% | chuyển bằng bảng tên xương, chỉnh lại bàn chân |
| H3 (thach_khoi) → H11 (tan_linh) | 72% | chuyển bằng bảng tên xương, chỉnh lại bàn chân |
| H3 (thach_khoi) → H13 (tinh_quan) | 59% | chuyển bằng bảng tên xương, chỉnh lại bàn chân |
| H4 (van_ma) → H10 (xich_vuong) | 97% | gần như dùng thẳng, bỏ hoặc thêm xương phụ rồi đo lại |
| H4 (van_ma) → H17 (tuyet_tho) | 72% | chuyển bằng bảng tên xương, chỉnh lại bàn chân |
| H5 (huyet_vuong) → H7 (diep_linh) | 85% | chuyển bằng bảng tên xương, chỉnh lại bàn chân |
| H5 (huyet_vuong) → H8 (bang_khoi) | 88% | chuyển bằng bảng tên xương, chỉnh lại bàn chân |
| H5 (huyet_vuong) → H12 (ngan_linh) | 63% | chuyển bằng bảng tên xương, chỉnh lại bàn chân |
| H6 (moc_linh) → H9 (bach_nha) | 88% | chuyển bằng bảng tên xương, chỉnh lại bàn chân |
| H6 (moc_linh) → H11 (tan_linh) | 80% | chuyển bằng bảng tên xương, chỉnh lại bàn chân |
| H6 (moc_linh) → H13 (tinh_quan) | 65% | chuyển bằng bảng tên xương, chỉnh lại bàn chân |
| H7 (diep_linh) → H8 (bang_khoi) | 97% | gần như dùng thẳng, bỏ hoặc thêm xương phụ rồi đo lại |
| H7 (diep_linh) → H12 (ngan_linh) | 71% | chuyển bằng bảng tên xương, chỉnh lại bàn chân |
| H8 (bang_khoi) → H12 (ngan_linh) | 72% | chuyển bằng bảng tên xương, chỉnh lại bàn chân |
| H9 (bach_nha) → H11 (tan_linh) | 87% | chuyển bằng bảng tên xương, chỉnh lại bàn chân |
| H9 (bach_nha) → H13 (tinh_quan) | 71% | chuyển bằng bảng tên xương, chỉnh lại bàn chân |
| H10 (xich_vuong) → H17 (tuyet_tho) | 69% | chuyển bằng bảng tên xương, chỉnh lại bàn chân |
| H11 (tan_linh) → H13 (tinh_quan) | 73% | chuyển bằng bảng tên xương, chỉnh lại bàn chân |

Còn 127 cặp cần làm mới.

## Đổi tốc độ trong game

Trượt chân trung bình lúc chống khi đi đều, đo trên hình đã co về cỡ thật; góc là hướng bước so với hướng đi. Dòng Dã Trư là đối chứng. `!` là nhịp tua đã chạm giới hạn.

| Loài | 1,2 m/s | 2,0 m/s | 3,5 m/s | 5,0 m/s | 7,0 m/s |
|---|---|---|---|---|---|
| `da_tru` | Walk 10%, -0,3° | Run 13%, 0,0° | Run 9%, 0,0° | Run 8%, 0,0° | Run 6%, 0,0° |
| `thanh_lang` | Walk 10%, 0,3° | Run 11%, 0,0° ! | Run 5%, 0,0° | Run 5%, 0,0° | Run 4%, 0,0° |
| `hac_phong_vuong` | Walk 7%, -0,1° | Walk 6%, -0,1° | Walk 6%, -0,0° | Run 13%, -0,0° ! | Run 5%, -0,0° |
| `thach_khoi` | Run 14%, 0,8° | Run 13%, -0,3° | Run 12%, -0,1° | Run 12%, 0,0° | Run 22%, -0,0° ! |
| `xich_vuong` | Walk 10%, -0,1° | Walk 9%, 0,3° | Run 15%, 0,0° ! | Run 8%, 0,0° | Run 7%, 0,0° |
| `tinh_quan` | Walk 25%, 2,8° | Walk 25%, 0,3° | Run 16%, 1,0° | Run 15%, 0,2° | Run 14%, 0,4° |
