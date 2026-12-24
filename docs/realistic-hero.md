# Kiểm định nhân vật nam tiên hiệp

## Kết quả khảo sát

Kho mã chưa chứa tệp .blend, FBX, GLB hoặc glTF của nhân vật. Chưa có bản nam nào được duyệt. Trang hero.html chỉ mở tệp cục bộ. Không đưa model dùng để thử parser vào sản phẩm.

| Phần | Quyết định |
|---|---|
| characterModel.ts, characterParts.ts, characterTextures.ts, lookResolver.ts | Giữ cho bản đang chạy. Bản nam mới cần mesh giải phẫu, UV, tóc, da và quần áo do artist làm. Không chuyển mặt vẽ trên atlas sang model mới. |
| animBlender.ts, motion, attackTiming.ts | Tái sử dụng trạng thái, pha trúng đòn và tín hiệu di chuyển. Thay thao tác xoay từng khớp bằng clip trên rig đã bind. Đo vận tốc mỗi chu kỳ bước trước khi khớp tốc độ phát. |
| modelApi.ts, avatar.ts, npcView.ts | Giữ CharacterView, ModelFactory và định dạng Appearance, GearVis. Factory hiện đồng bộ. Phải tải trước asset rồi tạo bản sao skeleton độc lập cho từng avatar. |
| assetCache.ts | Có thể chia sẻ geometry và texture đã duyệt qua AssetLease. Studio đang sở hữu riêng một GLB và giải phóng khi đổi tệp. Không dùng releaseRig cho bản sao chia sẻ tài nguyên. |
| game.ts, world/postfx.ts, showroom.ts | Giữ ACES, bóng, bloom theo cấu hình và phòng kiểm thử cũ. Studio tách riêng dùng ánh sáng môi trường PMREM, bóng PCF, không bloom để thấy chi tiết da. |

## Gói bàn giao từ Blender

1. Lưu file nguồn, tên tác giả, bằng chứng quyền sửa đổi và phân phối trong game, nguồn từng texture và chuyển động. Xác minh quyền phát hành tệp cho client web. Không đặt file nguồn hoặc hợp đồng trong thư mục public.
2. Dùng một scene, mét, chân tại Y=0 sau xuất glTF, nhìn về +Z. Kiểm tra hướng bằng camera chính diện. Tách mesh đầu, mắt, tóc nhiều lớp, lớp áo trong và áo ngoài. Giữ cùng armature, kiểm tra weight vai, khuỷu, cổ tay, ngón, hàm, mí. Đặt Empty FaceFocus giữa hai mắt, parent vào xương Head.
3. Dùng Principled BSDF. Đặt tên vật liệu bắt đầu bằng Skin, Hair, Silk hoặc Cloth. Đề xuất tên Metal, Jade, Leather cho phần còn lại. Base Color và màu phát sáng dùng sRGB. Normal tangent OpenGL +Y và ORM dùng Non-Color. Đóng gói AO vào R, roughness vào G và metallic vào B, xuất cả occlusionTexture. Soát normal dưới đèn ngang. Không lật normal toàn cục. Ưu tiên da mặt 4K khi kiểm định. Giữ vi chi tiết, không bake bóng đèn studio vào albedo. Kiểm tra mép alpha của tóc ở cả hai hướng.
4. Giữ lớp áo cơ bản cố định. Mỗi bộ thay thế nằm trong một node riêng như Outfit__LuyenKhi hoặc Outfit__TrucCo. Gắn Weapon__Kiem và Weapon__Quat vào tay qua socket, export tất cả lựa chọn. Mỗi node chỉ chứa một lựa chọn, không chứa skeleton chung. Đặt tên duy nhất. Shape keys dùng cùng tên trên các mesh muốn chỉnh đồng thời. Không để clip ghi vào morph đang chỉnh tay.
5. Bake constraint, tóc và vạt áo theo clip. Xuất clip tại chỗ với tên Idle, Walk, Run, Combat, SwordAttack, Cast, Meditation, Fly, Jump, Hit, Death. Giữ gốc đứng yên để tránh di chuyển hai lần. Đánh dấu thời điểm chạm kiếm và tiếp đất trong tài liệu kèm theo. Xuất từng action hoặc NLA track, kiểm tra tên thực tế trong Studio.
6. Xuất glTF 2.0 dạng GLB với skin, animation, normals, tangents, UV, morph targets và texture nhúng. Giữ bản gốc không nén để so sánh. Có thể tối ưu tiếp bằng Meshopt và KTX2. Studio không giải mã Draco hoặc đọc texture ngoài tệp.

## Duyệt trước khi tích hợp

Mở /hero.html, chọn GLB, xoay 360°, xem cận mặt, soi mí mắt và đường chân tóc. Phát từng clip ở 1x rồi 0.25x. Kiểm tra bàn chân trụ, vạt áo khi thiền, tay cầm vũ khí và clipping khi chuyển clip. Đổi từng bộ áo và vũ khí. Chụp cùng góc và ánh sáng giữa các lần sửa. Kiểm tra texture còn rõ sau nén. Số tam giác và draw calls trên màn hình bao gồm cả sân khấu.

Chỉ sau khi duyệt mẫu nam mới triển khai mẫu nữ, bảng ánh xạ phái, cảnh giới và trang bị, rồi adapter gameplay. Kiểm tra LOD trên nhiều avatar, bộ nhớ GPU, tải lạnh và FPS ở cảnh đông. NPC cần khuôn mặt, tuổi, dáng và clip riêng theo vai. Quái dùng rig theo loài. Boss cần asset và bộ chuyển động riêng. Không duyệt chất lượng chỉ dựa trên tên vật liệu, số xương hoặc số tam giác.
