# Thiết kế: trợ lý học liệu dạng bong bóng chat

Trạng thái: **đã duyệt** (04/12/2026).

## Mục đích
Thay trang "Hỏi trợ lý" (TM-04) bằng một bong bóng chat giống trò chuyện thật: chào hỏi, đề xuất 2–3 cuốn cho các môn kỳ tới theo đúng khung chương trình của ngành, tóm tắt khi được hỏi, hỏi lại sinh viên đã chốt cuốn nào chưa, rồi báo số bản còn và nhắc đặt sớm. Tốn càng ít token AI càng tốt.

## Đã chốt với người phụ trách
- Giao diện bong bóng chat; bấm vào thì trợ lý chào và hỏi han.
- Đề xuất 2–3 cuốn cho môn kỳ tới; "tóm tắt" thì trả vài đoạn ngắn; không trả lời câu ngoài luồng.
- Sau mỗi câu trả lời, trợ lý hỏi ngược một câu ngắn; khi SV chốt sách thì báo số bản còn và nhắc đặt nhanh nếu sắp hết.
- Mỗi SV lưu **kỳ hiện tại**; kỳ tới = kỳ hiện tại + 1 trong khung ngành (cách A).
- Thêm sách tiếng Nhật (SE) và tiếng Trung (SS) để demo.
- **Mỗi môn chỉ đề xuất một giáo trình**; mỗi lần hiện **3 cuốn của 3 môn**.
- Tóm tắt: lần đầu có SV hỏi một cuốn chưa có tóm tắt, **AI tự viết rồi lưu lại**; người hỏi sau đọc bản đã lưu. Không có bước duyệt của NV. Tiết kiệm token nhất có thể.

## Các cách đã cân nhắc
**Lưu kỳ của SV**
| Cách | Được | Mất |
|---|---|---|
| **A. Cột kỳ hiện tại trên tài khoản (đã chọn)** | Một con số; trợ lý và "Gợi ý kỳ tới" dùng chung | Thêm migration nhỏ |
| B. Sinh dòng "Kỳ tới" từ khung | Không đổi bảng users | Phải sinh lại mỗi kỳ, dễ lệch |
| C. Suy ra từ năm nhập học | Không ai nhập | Sai với SV học chậm / bảo lưu |

**Tóm tắt**
| Cách | Được | Mất |
|---|---|---|
| AI soạn nháp một lần, NV duyệt | Có người kiểm tra | NV phải làm thêm cho mỗi cuốn |
| NV tự viết | Chính xác nhất | Tốn công |
| **AI viết lần đầu có người hỏi, lưu lại (đã chọn)** | Tự động hoàn toàn, mỗi cuốn tốn token đúng một lần | Không ai kiểm tra; có nhãn cảnh báo |

## Nguyên tắc tiết kiệm token (quyết định của người làm)
Trợ lý là **kịch bản có sẵn chạy trên dữ liệu thật**; AI chỉ dùng khi kịch bản không hiểu câu SV gõ.

| Bước | Ai làm | Token |
|---|---|---|
| Chào, hỏi han, câu hỏi ngược | Câu viết sẵn | 0 |
| Đề xuất 2–3 cuốn + lý do | CSDL (khung ngành, học liệu môn), lý do ghép từ dữ liệu: "Giáo trình chính môn Tiếng Nhật 1" | 0 |
| Tóm tắt | Đã có: đọc bản đã lưu. Chưa có: AI viết một lần rồi lưu (trừ 1 lượt của SV hỏi đầu tiên) | 0, hoặc ~500 token một lần mỗi cuốn |
| Số bản còn, nhắc đặt, đặt sách | CSDL + API đặt sách hiện có (SV-02) | 0 |
| Hiểu câu gõ tự do | Luật nhận ý trước; không khớp mới gọi AI với lời nhắc rất ngắn, AI chỉ trả về **mã ý định + mã sách** (JSON), không viết văn | ~200–300 token / lần |

Chỉ lượt có gọi AI mới trừ vào hạn mức 20 câu/ngày.

Đường trả lời cũ (AI viết văn tự do từ tối đa 8 sách) bị bỏ cùng các test của nó. Khi phải gọi AI, ứng viên gửi đi là tối đa 3 sách: sách kỳ tới đang hiện trong hội thoại, hoặc kết quả tìm kiếm Postgres hiện có (tên sách, tác giả, tên môn). "Tìm sách theo môn" dùng chính tìm kiếm này, không gọi AI.

## Thay đổi dữ liệu (chỉ thêm)
- `users.current_semester` (INT, 0–9, NULL = chưa khai). Chỉ có nghĩa với SV có ngành.
- `titles.summary` (TEXT, NULL = chưa có), `titles.summary_ai_drafted` (BOOLEAN: do AI viết), `titles.summary_updated_at`.
- Sách demo (seed, chạy lại không trùng), mỗi cuốn 1–2 bản. Môn JPD113, JPD123, CHN113, CHN123 đã có trên Supabase thật nhờ script nhập khung; seed chỉ tạo đầu sách, bản sao và liên kết môn – sách theo mã môn, môn chưa có thì bỏ qua và in ra. Seed không ghi khung chương trình:
  - Mỗi môn một giáo trình chính, đủ để mỗi kỳ demo hiện đúng 3 cuốn:
  - SE kỳ 3: CSD201 (Cấu trúc dữ liệu và giải thuật), DBI202 (Nhập môn cơ sở dữ liệu), JPD113 (Tiếng Nhật sơ cấp 1); thêm JPD123 cho kỳ 4.
  - SS kỳ 4: CCO201 (Truyền thông doanh nghiệp), CHN113 (Tiếng Trung sơ cấp 1), MPL201 (Lập kế hoạch truyền thông); thêm CHN123 cho kỳ 5.
- Bảng điểm demo (cùng seed, dữ liệu giả bịa cho tài khoản mẫu): `sv.a` (SE) đã học kỳ 1–2, `sv.c` (SS) đã học kỳ 1–3; PRO192 và IPR102 cố ý dưới ngưỡng 6,5 để demo "Nên ôn" (PRO192 gắn giáo trình chính OOP). Chỉ thêm khi SV đúng ngành demo, bỏ qua môn chưa có, không ghi đè dòng lộ trình đã có.

## Kỳ tới
- SV có ngành và kỳ hiện tại: môn kỳ tới = các môn có `semester = kỳ hiện tại + 1` trong khung ngành, trừ môn SV đã có tiến độ "Đã học". Môn tổ hợp vẫn hiện, gắn nhãn "môn tổ hợp".
- Thiếu ngành hoặc kỳ: dùng các dòng "Kỳ tới" như hiện nay; vẫn không có thì trợ lý hỏi "Kỳ tới bạn học môn nào?" và tìm theo tên môn.
- Phần dùng chung chỉ là hàm **"môn kỳ tới của SV"**. Trang "Gợi ý kỳ tới" giữ nguyên phần "Nên ôn" và vẫn ẩn sách SV đang chờ / giữ / mượn; trợ lý thì hiện các sách đó kèm trạng thái và không có nút đặt (quyết định của người làm).
- **Chọn sách:** mỗi môn lấy đúng một giáo trình chính (nhiều thì lấy cuốn đầu theo tên; không có giáo trình chính thì môn đó không có sách). Mỗi lần hiện 3 môn có sách, theo thứ tự trong khung; còn môn có sách thì có nút "Xem 3 môn tiếp"; môn không có sách được gộp thành một dòng "N môn thư viện chưa có giáo trình" (quyết định của người làm). Sách tham khảo không được trợ lý đề xuất.
- Môn bị loại khỏi kỳ tới: môn có tiến độ "Đã học" hoặc "Đang học" (quyết định của người làm).
- Quản trị viên sửa kỳ trong form tài khoản (AD-04); CSV thêm cột tuỳ chọn `ky_hien_tai`.

## Luồng hội thoại
```
[Bấm bong bóng]
Trợ lý: Chào Long 👋 Bạn đang học kỳ 2 ngành Kỹ thuật phần mềm. Mình giúp gì được cho bạn?
        [Gợi ý sách kỳ tới]  [Tìm sách theo môn]
Bạn:    Gợi ý sách kỳ tới
Trợ lý: Kỳ 3 bạn có Tiếng Nhật 1, … Mình đề xuất:
        1. Tiếng Nhật 1 → Minna no Nihongo Sơ cấp 1 · còn 1/2 bản
        2. Cấu trúc dữ liệu → … · còn 2/2 bản
        3. Nhập môn CSDL → … · hết bản, 1 người chờ
        [Xem 3 môn tiếp]   (mỗi môn một giáo trình)
        Bạn muốn xem tóm tắt cuốn nào không?   [Tóm tắt 1] [Tóm tắt 2] [Chốt cuốn 1]
Bạn:    Tóm tắt cuốn 1
Trợ lý: (2–3 đoạn ngắn)  · nhãn "Tóm tắt do AI tạo, thư viện chưa kiểm tra" nếu do AI viết
        Bạn chốt được cuốn này chưa?   [Chốt cuốn này] [Xem cuốn khác]
Bạn:    Chốt cuốn này
Trợ lý: Cuốn này chỉ còn 1 bản, đặt sớm để giữ chỗ nhé!   [Đặt ngay]
```
- Câu báo số bản (quyết định của người làm): còn 0 → "Đã hết bản, bạn sẽ vào hàng chờ ở vị trí N"; còn 1–2 → "Chỉ còn N bản, đặt sớm nhé"; nhiều hơn → "Còn N bản".
- "Đặt ngay" gọi API gửi yêu cầu hiện có; lỗi BR-08/09/21 hiện nguyên lý do. SV đã chờ / đang giữ / đang mượn cuốn đó thì trợ lý nói rõ, không hiện nút.
- Sách chưa có tóm tắt: AI viết (tối đa 120 từ, chỉ từ tên sách, tác giả, tên môn), lưu vào `titles.summary`, trả cho SV. Hai SV hỏi cùng lúc thì chỉ bản đầu được lưu. AI lỗi hoặc hết lượt thì báo thân thiện, hoàn lượt, không lưu gì.
- Câu ngoài luồng: trả câu mẫu BR-17 kèm các nút gợi ý.
- SV vẫn gõ tự do được; các nút chỉ giúp đi nhanh và tiết kiệm token.

## Giao diện
- Nút tròn nổi góc dưới phải ở mọi trang của SV (trên thanh tab khi < 640px). Bấm mở khung chat 380 × 560px; dưới 640px là tấm toàn màn hình.
- Bỏ mục "Hỏi trợ lý" khỏi điều hướng; `/student/chat` chuyển về trang chủ SV và mở bong bóng.
- Hội thoại giữ khi chuyển trang và tải lại (sessionStorage), xoá khi đăng xuất (khắc phục T5).

## Bảo mật và giới hạn (giữ nguyên)
Không gửi họ tên, mã SV, email, điểm ra AI (BR-18); chỉ gửi tên sách / tên môn; API key chỉ ở backend; AI lỗi hoặc quá 10 giây thì báo lỗi thân thiện và hoàn lượt (NFR-08).

## Không làm trong đợt này
Lưu hội thoại vào CSDL; trợ lý cho NV; màn hình NV sửa / duyệt tóm tắt; tự tăng kỳ khi hết học kỳ; tóm tắt từ nội dung sách thật; sách cho mọi môn trong khung.

## Cần người phụ trách làm
- Báo `ethan2204` (người làm TM-04) trước khi bắt đầu.
- Đồng ý chạy migration + seed sách demo trên Supabase thật, và gán ngành / kỳ cho SV mẫu (`sv.a` SE kỳ 2 → thấy JPD113; `sv.c` SS kỳ 3 → thấy CHN113). Không dùng `sv.d`: nếu gán kỳ, `sv.d` sẽ lấy môn kỳ tới từ khung và mất phần "Nên ôn" đang dùng để demo trang Gợi ý kỳ tới.
- Bắt đầu sau khi nhánh `feature/admin-users` đã gộp vào dev (dùng form tài khoản của Admin).

## Tài liệu cần sửa
`docs/srs.md`: TM-04 viết lại theo luồng trên; AD-04 thêm kỳ hiện tại.
