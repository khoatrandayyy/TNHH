# Thiết kế: nạp khung chương trình theo ngành (SE, SS)

Trạng thái: **đã duyệt** (04/12/2026).

## Mục đích
Đưa khung chương trình thật của ngành SE và SS vào database, để bản đồ kiến thức và gợi ý học liệu kỳ tới dùng đúng môn của ngành sinh viên đang học.

## Các cách đã cân nhắc
| Cách | Được | Mất |
|---|---|---|
| **Thêm bảng ngành + khung (đã chọn)** | Giữ đủ ngành, kỳ, môn tổ hợp; lọc được bản đồ theo ngành | Cần migration |
| Chỉ nạp môn + tiên quyết | Không đổi schema | Mất ngành, kỳ; bản đồ thêm ~80 môn, rối hơn |

## Thay đổi schema (chỉ thêm, không sửa/xoá cột cũ)
- `majors`: `code` (SE, SS), `name`.
- `curriculum_courses`: `major_id`, `course_id`, `semester` (0–9), `position` (stt), `is_elective_group` (môn tổ hợp), `equivalent_codes` (mảng chuỗi). Khoá chính `(major_id, course_id)`.
- `users.major_id`: tuỳ chọn, NULL = chưa gán ngành.
- `course_prerequisites`: thêm `min_score` (NULL = chỉ cần đạt) và `alternative_group` (các dòng cùng nhóm thì đạt một môn là đủ; NULL = bắt buộc).

## Quy tắc nạp
- Nguồn: hai file CSV đặt ngoài git, truyền đường dẫn vào script.
- Upsert theo mã môn; 30 môn mẫu giữ nguyên, không xoá gì. Chạy lại không tạo trùng.
- Mọi tiên quyết là bắt buộc, riêng MAS291: MAC101 và MAE101 thay thế nhau.
- Mã không có trong khung (MAC101, SWE102, SWE202c) không tạo môn; script in ra danh sách đã bỏ qua. Hệ quả: MAS291 chỉ còn nối với MAE101.
- Script mặc định chạy thử (chỉ in số sẽ thêm/sửa); phải có cờ `--apply` mới ghi.

## Hiển thị
- SV có ngành: bản đồ chỉ gồm môn trong khung của ngành và môn SV đã có tiến độ.
- SV chưa gán ngành: giữ như hiện tại, nhưng không kéo các môn chỉ thuộc khung ngành vào.

## Đề xuất của người làm (sửa nếu sai)
- `VOV114(dat)`, `PRO192(dat)` → `min_score` NULL; `(>=4)` → 4.
- Kỳ 0 lưu đúng là 0, hiển thị "Kỳ dự bị".
- OJB202 (SS) và OJT202 (SE) là hai môn khác nhau, giữ đúng mã như bạn gửi.
- Chưa tạo học liệu cho môn mới: các môn này hiện "chưa có học liệu".

## Không làm trong đợt này
Màn hình quản lý ngành cho nhân viên; tạo lộ trình/điểm cho sinh viên thật; ngành khác.

## Ghi vào Supabase thật
Chạy migration và script `--apply` chỉ sau khi bạn đồng ý, kèm kết quả chạy thử.
