# Thiếu sót UI/UX chờ nhóm quyết

Ghi lại những chỗ luồng / câu chữ chưa có căn cứ rõ trong SRS hoặc plan. Không tự lấp trong code; nhóm chốt rồi sửa.

## GĐ2 – TM-03 Bản đồ kiến thức (`#27`), TM-04 Chatbot (`#28`)

- **Chưa có `srs-tong-hop.md` trong repo.** Plan GĐ2 trỏ tới file này nhưng repo chỉ có `docs/srs.md` (GĐ1). TM-03/TM-04 được làm theo nội dung issue `#27`, `#28` và plan GĐ2.
- **Điều hướng SV từ 2 thành 4 mục** ("Bản đồ kiến thức", "Hỏi trợ lý") vì plan GĐ2 yêu cầu sửa `nav.ts`. Đã cập nhật mục 7 của `ui-ux-constraints.md`; thanh tab dưới dùng nhãn ngắn "Bản đồ", "Trợ lý". Cần chốt có giữ cả 4 mục trên thanh tab điện thoại không.
- **Chưa có bản Stitch** cho hai màn này: đã dựng theo mẫu SV-01 (thẻ, dải nhấn, trạng thái rỗng / lỗi).
- **Bấm học liệu trên bản đồ / trong câu trả lời chatbot** đưa sang trang Tìm học liệu (`/student?q=<tên>`) để gửi yêu cầu, vì chưa có trang chi tiết học liệu.
- **Câu chữ phụ chưa có trong SRS** (cần nhóm duyệt): chú thích màu bản đồ ("Đạt (≥ 6,5)", "Dưới 6,5 / trượt", "Kỳ tới", "Đang học", "Chưa học"), trạng thái rỗng bản đồ "Chưa có lộ trình học", gợi ý trên màn chatbot, lỗi AI "Trợ lý đang bận, bạn thử lại sau ít phút. Lượt hỏi này không bị tính."
- **Lượt hỏi khi AI lỗi được hoàn lại** (không tính vào 20 câu/ngày). Câu hỏi ngoài phạm vi vẫn tính một lượt.
- **Màu "cam – kỳ tới"** dùng token `warning` (`#A15C07`) vì cam CTA chỉ dành cho nút chính (mục 2).
