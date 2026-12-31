# Bốn ngoại hình TruTienJade15 trong bản dev

[Xem ảnh đứng, chạy và tấn công](../../../reference/reports/TruTienJade15/jade-pair/sheet.png). Mỗi hàng là một model theo thứ tự bảng.

| Nhân vật | Thư mục dưới models/npcs/npcs | GLB |
|---|---|---|
| Lăng Tiêu nam | 60级青云门男 | male.glb |
| Lăng Tiêu nữ | 60级青云门女 | female.glb |
| Lý Tuần Sơn | 40级鬼王宗男npc | guard.glb |
| Thanh Y | 50级天音寺女npc | healer.glb |

Mở bản `npm run dev` sau khi tạo các tệp. Thêm `?jade=0` vào địa chỉ trang và tải lại để so với ngoại hình cũ. Các mẫu là bộ NPC cố định, gồm trang phục, khuôn mặt và vũ khí. Tùy chỉnh mặt, nhuộm áo, đổi trang bị và động tác nghề nghiệp của bộ xương cũ chưa áp dụng lên mẫu mới. Khi ngồi, thiền hoặc ẩn thân, game dùng lại bộ cũ. Không thay đổi dữ liệu trên server.

## Dựng lại ở thư mục gốc

1. Cần `reference/TruTienJade15.rar`, UnRAR và các gói Node trong dự án. Nếu thiếu `reference/reports/TruTienJade15/catalog/models.pkx.json`, chạy `python -B tools/reference/catalog.py models.pkx`.
2. Chạy `python -B tools/reference/jade_pair.py`. Công cụ đọc luồng nối models.pck và models.pkx, ghép SMD, BON, SKI và STCK, bỏ mục điểm gắn 挂点, chuyển DDS sang PNG giữ kênh alpha và gắn vũ khí cứng lên xương Box07.
3. Chạy `node tools/reference/material-bench.mjs --jade` để kiểm tra bằng Chrome. Ảnh và GLB ở `reference/reports/TruTienJade15/jade-pair/`. Khởi động lại Vite nếu dựng GLB lần đầu khi Vite đang chạy.

Vite chỉ phục vụ bốn GLB trong chế độ dev, không đóng gói chúng khi build. Báo cáo và tệp sinh ra nằm ngoài Git. Chưa xác minh quyền phát hành. Ánh sáng, đổ bóng và nhịp chuyển động do game hiện tại xử lý. Chưa đối chiếu từng khung hình với client gốc.
