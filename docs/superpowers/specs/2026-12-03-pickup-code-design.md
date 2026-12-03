# Mã nhận sách (pickup code) – thiết kế ngắn

Trạng thái: chờ duyệt. Thuộc luồng GĐ1 (NV-02, SV-03, SV-04), làm trước GĐ2.

## Vì sao

Ở quầy, NV có thể đưa sách cho SV mà quên bấm "Bàn giao". Đến hạn giữ, hệ thống coi như SV không tới: SV bị tính bỏ lỡ, bản chuyển cho người kế tiếp trong khi sách đang ở tay SV, và lúc trả thì NV quét mã bị từ chối. Cách sửa là biến việc **quét mã nhận sách thành chính thao tác bàn giao**, để NV không có lý do bỏ qua bước này.

## Mục tiêu

- Mỗi lượt *Được giữ* có một **mã nhận 4 số** ngẫu nhiên, kèm **mã vạch** biểu diễn số đó.
- SV thấy **số mã + mã vạch** ở hai chỗ trên web: thẻ đang giữ ("Yêu cầu của tôi") và thông báo đến lượt ở trang **Thông báo** (dùng chung một component). Thông báo thuộc lượt giữ đã kết thúc thì ẩn mã vạch, ghi "Mã đã hết hiệu lực". Email đến lượt chỉ ghi **số mã**.
- NV quét mã vạch (máy quét gõ số + Enter) hoặc gõ tay 4 số vào **cùng một ô** ở màn Bàn giao → hiện thẻ: tên SV, mã SV, tên sách, **bản cần lấy trên kệ giữ**, hạn trả → NV lấy đúng cuốn rồi **nhấn Enter** để bàn giao.
- **Trả sách** vẫn quét **mã bản sao dán trên cuốn sách** (BR-11), không dùng mã nhận (mã đã bị xóa từ lúc bàn giao). Màn Ghi nhận trả đã có sẵn "quét → xem → Enter lần nữa là ghi nhận"; chỉ thêm dòng nhắc "Nhấn Enter lần nữa để ghi nhận trả" trên thẻ xem trước để NV biết.
- Hạn giữ ở chế độ demo nâng từ 2 lên **5 phút** (vẫn chỉnh được trong `system_configs`).

## Không làm

- Không bỏ hạn giữ: đề bài bắt buộc hết hạn giữ thì chuyển lượt.
- Không có "Bàn giao bù" cho lượt đã quá hạn; trường hợp NV đưa sách mà không quét coi là ngoại lệ xử lý ngoài hệ thống.
- Không để SV tự xác nhận đã nhận sách.
- Không hình mã vạch trong email: Gmail/Outlook không hiện SVG, phải sinh PNG ở backend và nhiều ứng dụng mail chặn ảnh mặc định (email chỉ ghi số mã).

## Anti-goals

- Mã cũ không bao giờ bàn giao được lượt mới: mã của lượt đã hết hạn / đã hủy / đã nhận phải báo "Mã đã hết hiệu lực".
- Không làm đổi thứ tự hàng chờ (BR-02) hay luật BR-01..BR-13.

## Quy tắc

- Mã sinh khi yêu cầu chuyển sang *Được giữ*, ở cả hai nơi: NV chọn bản (`HoldsService`, NV-01) và hệ thống tự giữ cho người kế tiếp (`releaseCopy`, dùng cho trả / hết hạn / hủy).
- Mã duy nhất trong các lượt đang giữ: cột `pickup_code` nullable `@unique`, **xóa về NULL** khi lượt giữ kết thúc (Đã nhận, Đã hủy, Quá hạn nhận), giống cách `active_key` đang làm cho BR-09. Trùng thì sinh lại.
- Người kế tiếp nhận lượt giữ thì có mã mới.
- Tra ở màn Bàn giao: 4 chữ số → tìm theo mã nhận; còn lại giữ như cũ (mã SV, mã bản sao). Bàn giao vẫn kiểm BR-10 (đúng SV, đúng bản, chưa quá hạn).
- Mỗi lần bàn giao ghi nhật ký như hiện nay, thêm `via: "pickupCode"` khi tra bằng mã.

## Các phương án đã cân nhắc

| Phương án | Đánh đổi | Kết quả |
|---|---|---|
| Quét mã là bàn giao ngay | Nhanh nhất, nhưng NV chưa nhìn bản cần lấy, quét nhầm phiếu là giao sai | Loại |
| **Quét → hiện thẻ → Enter** | Thêm một phím, có bước nhìn lại | **Chọn** (người dùng chốt) |
| Bỏ hạn giữ khi SV bấm "Tôi đến ngay" | Vi phạm yêu cầu bắt buộc, hàng chờ có thể kẹt vô hạn | Loại |
| "Bàn giao bù" cho lượt quá hạn | Sửa được dữ liệu, nhưng logic đảo ngược phức tạp | Loại khỏi phạm vi này (đã có phòng ngừa) |

## Để người làm quyết định

- Vẽ mã vạch: đề xuất `jsbarcode` (Code 128, SVG) ở `apps/web`; tự vẽ SVG cũng được.
- Vị trí cụ thể của mã trên thẻ đang giữ và trong nội dung thông báo.

## Ảnh hưởng tới đồng nghiệp

Sửa vào `holds`, `loans`, `HandoverPage` (phần NV). Báo @ethan2204 / @khoatrandayyy trước khi merge vì họ đã làm NV-01..NV-03. Cần một migration nhỏ (thêm cột `borrow_requests.pickup_code`), làm trước migration GĐ2 (#24).
