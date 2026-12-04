# Thiết kế: trang giới thiệu đề tài để thuyết trình

Trạng thái: **đã duyệt** (04/12/2026).

## Mục đích
Một trang chiếu khi thuyết trình đề tài ĐT06: người nghe nắm được nhóm, luồng nghiệp vụ, công nghệ kết nối ra sao và các quy tắc nghiệp vụ.

## Phạm vi
- Làm: một trang tĩnh trong `docs/landing/`, mở thẳng `index.html`, không cần server, đăng nhập hay mạng.
- Không làm: gắn vào ứng dụng, form, số liệu lấy từ CSDL, bản dành riêng cho điện thoại.

## Cách đã cân nhắc
| Cách | Được | Mất |
|---|---|---|
| **Trang tĩnh riêng (đã chọn)** | Mở là chiếu được, mất mạng vẫn chạy | Nội dung phải cập nhật tay khi SRS đổi |
| Thêm route vào web | Dùng lại component | Phải chạy cả hệ thống |
| Làm slide | Quen tay | Khó có sơ đồ chuyển động, tương tác |

## Nội dung
Thanh điều hướng cố định với 4 mục, mỗi mục vừa một màn hình máy chiếu (từ 1366 × 768):
1. **Dự án & nhóm:** tên đề tài, bài toán, mục tiêu, điều cấm; ba thành viên (Phạm Trương Long – SE180728, Lê Gia Huy – SE204117, Trần Lê Đăng Khoa – SE220103). Không ghi phần phụ trách vì chưa được cung cấp.
2. **Luồng dự án:** gửi yêu cầu → xếp hàng → giữ bản → bàn giao → nhận trả → chuyển lượt; nhánh quá hạn nhận và hủy; trạng thái bản sao.
3. **Công nghệ:** sơ đồ kết nối có logo; đường nối có chấm chạy theo chiều dữ liệu; rê chuột hoặc focus vào một khối thì sáng đường liên quan và hiện vai trò.
4. **Business rule:** BR-01…13, BR-20, BR-21 gom theo bốn nhóm; đánh dấu phần bắt buộc của đề (BR-01, 02, 03, 06). Nguồn chuẩn là `docs/srs.md`.

## Quyết định khi dựng
- Màu và phông theo ứng dụng (`apps/web/src/theme/tokens.ts`, Be Vietnam Pro), phông lưu kèm trang.
- Logo lấy từ Simple Icons (CC0). Mailpit và Sigma.js không có trong bộ nên dùng ô chữ.
- Phím ←/→ hoặc PageUp/PageDown chuyển mục khi thuyết trình.
- Tắt chấm chạy khi máy bật giảm chuyển động.
