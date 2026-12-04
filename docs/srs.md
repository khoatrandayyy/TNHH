# SRS – [DT-06] Yêu cầu mượn và xếp hàng chờ học liệu

| Mục | Nội dung |
|---|---|
| Phiên bản | 0.1 (bản nháp để chốt MVP) |
| Ngày | 2026-12-02 |
| Hình thức | SRS gọn theo user story + tiêu chí chấp nhận |
| Mục đích sử dụng | Trình bày trước hội đồng |

> Ký hiệu: **[Đã chốt]** = quyết định của chủ đề tài; **[Đề xuất]** = quyết định của người soạn, chưa bị phản đối, có thể sửa.

---

## 1. Giới thiệu

### 1.1 Mục đích
Hệ thống web giúp sinh viên mượn học liệu và tự xếp hàng chờ khi hết bản; giúp nhân viên thư viện giữ đúng bản sao, bàn giao, nhận trả và chuyển lượt cho người kế tiếp **đúng thứ tự**.

### 1.2 Thành công trông như thế nào
Hội đồng thấy được một luồng trọn vẹn, không lỗ hổng logic: mọi bản sao luôn ở đúng một trạng thái, mọi lượt giữ có hạn, và khi trả / hết hạn / hủy thì lượt được chuyển cho đúng người kế tiếp và người đó được báo.

### 1.3 Mục tiêu – Ngoài phạm vi – Điều cấm
- **Mục tiêu:** theo dõi từng bản sao và hạn giữ; hàng chờ công bằng (FIFO); thông báo kịp thời; tra được ai đang mượn / được giữ / đang chờ.
- **Ngoài phạm vi MVP:** gia hạn mượn, phí phạt, đặt trước theo ngày, ứng dụng di động, SMS/Zalo, đăng nhập SSO của trường, quản lý danh mục đầy đủ.
- **Điều cấm (coi là thất bại dù chạy được):** một bản sao được giữ/cho mượn cho hai người cùng lúc; người đến sau được giữ bản trước người đến trước; lượt hết hạn mà không chuyển cho ai và không ai biết.

### 1.4 Thuật ngữ
| Thuật ngữ | Nghĩa |
|---|---|
| Đầu sách (Title) | Một học liệu, VD "Giải tích 1". Có nhiều bản sao. |
| Bản sao (Copy) | Một cuốn vật lý, có **mã bản sao** duy nhất (mã vạch). |
| Yêu cầu (Request) | Sinh viên muốn mượn một đầu sách. Là đơn vị xếp hàng. |
| Hàng chờ | Danh sách yêu cầu đang chờ của một đầu sách, xếp theo thời điểm gửi. |
| Giữ bản (Hold) | Một bản sao cụ thể được dành cho một yêu cầu đến **hạn giữ**. |
| Lượt mượn (Loan) | Bản sao đã bàn giao cho sinh viên, có **hạn trả**. |

---

## 2. Các quyết định chính

| # | Vấn đề | Các phương án đã cân nhắc | Lựa chọn | Lý do |
|---|---|---|---|---|
| D1 | Ai xử lý hết hạn giữ | A. Tự động hoàn toàn · B. NV làm tay · C. Lai | **C [Đã chốt]** | Hệ thống lo **thứ tự** (tự hết hạn, tự chuyển lượt, tự báo); NV lo **cuốn sách vật lý** (đối chiếu, đưa về kệ, xử lý ngoại lệ). Khớp cả yêu cầu bắt buộc lẫn vai trò "đối chiếu" trong đề. |
| D2 | Kênh thông báo | A. Trong app · B. Trong app + email · C. + SMS/Zalo | **B [Đã chốt]** | Sinh viên không mở app vẫn nhận tin. Thông báo là một lớp riêng để sau này thêm kênh. |
| D3 | Nền tảng | Web / Web + mobile | **Chỉ web [Đã chốt]** | Chạy trên trình duyệt máy tính; không yêu cầu tối ưu điện thoại. |
| D4 | Hình thức SRS | A. IEEE/Wiegers · B. User story · C. Lai | **B [Đã chốt]** | Gọn, dễ chuyển thành công việc. |
| D5 | Đơn vị xếp hàng | Theo đầu sách / theo bản sao | **Theo đầu sách [Đề xuất]** | Sinh viên cần "cuốn Giải tích 1", bản nào cũng được. |
| D6 | Khi còn bản | Mượn ngay / vẫn qua bước giữ | **Mọi yêu cầu đều qua bước giữ [Đề xuất]** | Đúng câu "NV chọn đúng bản sao để giữ"; chỉ một luồng duy nhất. |
| D7 | Không đến nhận đúng hạn | A. Mất lượt · B. Xuống cuối hàng · C. Mất lượt + khóa | **A [Đề xuất]** | Công bằng, dễ giải thích; vẫn ghi số lần bỏ lỡ để sau nâng lên C. |
| D8 | Nhắc hạn (mục khuyến khích) | Có / không trong MVP | **Có [Đề xuất]** | Dùng chung lớp thông báo, chi phí thấp, là điểm cộng. |

---

## 3. Tác nhân

| Tác nhân | Mô tả |
|---|---|
| Sinh viên (SV) | Tìm học liệu, gửi/hủy yêu cầu, xem vị trí hàng chờ, nhận thông báo. |
| Nhân viên thư viện (NV) | Giữ bản, bàn giao, nhận trả, đối chiếu, tra lịch sử, quản lý danh mục tối giản. |
| Hệ thống (HT) | Tác nhân thời gian: tự hết hạn giữ, chuyển lượt, gửi thông báo và nhắc hạn. |
| Quản trị viên (AD) | Tạo, nhập CSV, sửa, khoá / mở khoá tài khoản SV và NV; gửi link đặt mật khẩu. Không làm nghiệp vụ mượn trả. |

Không có tự đăng ký. Quản trị viên tạo tài khoản (từng người hoặc nhập CSV); người dùng tự đặt mật khẩu qua link gửi email và dùng "Quên mật khẩu" khi cần. Đăng nhập bằng email và mật khẩu. Quản trị viên đầu tiên được tạo bằng dữ liệu mẫu; giao diện không tạo hay đổi vai trò thành Quản trị viên.

---

## 4. Trạng thái (lõi của yêu cầu bắt buộc)

### 4.1 Trạng thái bản sao

```mermaid
stateDiagram-v2
    [*] --> SanSang : thêm vào danh mục
    SanSang --> DangGiu : NV chọn bản để giữ
    DangGiu --> DangMuon : NV xác nhận bàn giao
    DangGiu --> DangGiu : hết hạn / hủy, còn người chờ → giữ cho người kế tiếp
    DangGiu --> ChoVeKe : hết hạn / hủy, không còn ai chờ
    DangMuon --> DangGiu : NV ghi nhận trả, còn người chờ → giữ cho người đầu hàng
    DangMuon --> SanSang : NV ghi nhận trả, không còn ai chờ
    ChoVeKe --> SanSang : NV đối chiếu, đưa về kệ
    ChoVeKe --> DangGiu : có yêu cầu mới, NV chọn bản này để giữ (BR-04)
```

| Trạng thái | Nghĩa |
|---|---|
| Sẵn sàng | Trên kệ, chưa dành cho ai. |
| Đang giữ | Nằm ở kệ giữ, dành cho đúng một yêu cầu, có hạn giữ. |
| Đang mượn | Đã giao cho sinh viên, có hạn trả. |
| Chờ về kệ | Lượt giữ đã kết thúc, không còn ai chờ; cuốn sách vẫn ở kệ giữ, chờ NV cất lại. |

### 4.2 Trạng thái yêu cầu

```mermaid
stateDiagram-v2
    [*] --> DangCho : SV gửi yêu cầu
    DangCho --> DuocGiu : được gán một bản sao
    DangCho --> DaHuy : SV hủy
    DuocGiu --> DaNhan : NV xác nhận bàn giao (tạo lượt mượn)
    DuocGiu --> DaHuy : SV hủy
    DuocGiu --> QuaHanNhan : hết hạn giữ
    DaNhan --> [*]
    DaHuy --> [*]
    QuaHanNhan --> [*]
```

Đã nhận, Đã hủy, Quá hạn nhận là trạng thái kết thúc. Lượt mượn có hai trạng thái: **Đang mượn** → **Đã trả** (kèm cờ *quá hạn trả* nếu trả sau hạn).

---

## 5. Quy tắc nghiệp vụ

| Mã | Quy tắc |
|---|---|
| BR-01 | Mỗi bản sao tại một thời điểm ở **đúng một** trạng thái và gắn với **tối đa một** yêu cầu (đang giữ) hoặc một lượt mượn. Mọi chuyển trạng thái là nguyên tử; hai thao tác đồng thời trên cùng bản sao thì chỉ một thao tác thành công. |
| BR-02 | Hàng chờ của một đầu sách xếp theo **thời điểm gửi yêu cầu** (FIFO). Vị trí = số yêu cầu *Đang chờ* gửi trước mình + 1. |
| BR-03 | Khi một bản sao được giải phóng (trả, hết hạn giữ, bị hủy giữ), HT gán nó cho yêu cầu *Đang chờ* **đầu hàng** của đúng đầu sách đó, đặt hạn giữ mới và thông báo. Không ai chờ → bản về *Sẵn sàng* (khi trả tại quầy) hoặc *Chờ về kệ* (khi đang ở kệ giữ). |
| BR-04 | Khi có bản *Sẵn sàng* hoặc *Chờ về kệ* và có yêu cầu *Đang chờ* (VD sau khi SV gửi yêu cầu lúc còn bản, hoặc NV thêm bản mới), yêu cầu đầu hàng xuất hiện trong danh sách **"Cần giữ bản"** của NV; NV chọn bản cụ thể để giữ. |
| BR-05 | Hạn giữ mặc định **2 ngày** kể từ lúc bắt đầu giữ. Hạn mượn mặc định **14 ngày** kể từ lúc bàn giao. Cả hai là tham số cấu hình (chế độ demo: tính bằng phút). |
| BR-06 | HT kiểm tra hạn giữ **ít nhất mỗi phút**. Yêu cầu quá hạn → *Quá hạn nhận*, SV mất lượt, áp dụng BR-03 cho bản sao. Ghi +1 vào **số lần bỏ lỡ** của SV (chưa phạt). |
| BR-07 | SV hủy yêu cầu *Đang chờ* → rời hàng, vị trí người sau giảm 1. Hủy yêu cầu *Được giữ* → áp dụng BR-03 ngay. |
| BR-08 | Mỗi SV có tối đa **3** yêu cầu *Được giữ* + lượt *Đang mượn* cộng lại, và tối đa **5** yêu cầu *Đang chờ*. (cấu hình được) Giới hạn chỉ kiểm tra **lúc gửi yêu cầu**; việc HT tự giữ bản cho người đầu hàng (BR-03) không bị chặn, để hàng chờ không bao giờ kẹt. [Đề xuất] |
| BR-09 | SV không được có hai yêu cầu đang hoạt động (*Đang chờ* / *Được giữ*) cho cùng một đầu sách, và không được yêu cầu đầu sách mình đang mượn. |
| BR-10 | Chỉ bàn giao cho đúng SV của yêu cầu, đúng bản sao đang giữ, khi chưa quá hạn giữ. Bàn giao tạo lượt mượn. |
| BR-11 | Ghi nhận trả theo **mã bản sao**; chỉ hợp lệ khi bản đang *Đang mượn*. Trả sau hạn trả → gắn cờ *quá hạn trả*. Trả quá hạn vẫn ghi nhận bình thường; không phạt tiền, chỉ áp dụng BR-21. |
| BR-12 | Mọi thay đổi trạng thái được ghi **nhật ký** (thời điểm, người/HT thực hiện, trạng thái trước → sau) để tra lịch sử và đối chiếu. |
| BR-13 | Nhắc hạn: báo SV trước hạn giữ **4 giờ** và trước hạn trả **1 ngày** (cấu hình được). Mỗi mốc nhắc chỉ gửi một lần. |
| BR-20 | Nhắc sau hạn trả: khi lượt mượn đã quá hạn, HT báo SV **mỗi ngày một lần** cho tới khi trả (cấu hình được; chế độ demo: mỗi 2 phút). Ở màn Đối chiếu, NV bấm **"Nhắc trả"** để báo ngay, tối đa **một lần mỗi ngày** cho mỗi lượt mượn; màn hình hiện lần nhắc gần nhất. [Bổ sung sau MVP] |
| BR-21 | Chặn gửi yêu cầu mới khi SV: (a) đang có lượt mượn **quá hạn trả** chưa trả; hoặc (b) đã trả trễ từ **3 lần** trở lên, trong **7 ngày** kể từ lần trả trễ gần nhất (cả hai số cấu hình được; chế độ demo: 10 phút). Chỉ kiểm tra lúc gửi, như BR-08; HT tự giữ bản cho người đầu hàng (BR-03) không bị chặn. [Bổ sung sau MVP] |

---

## 6. User story

Mức ưu tiên: **M** = bắt buộc cho MVP, **S** = nên có (làm nếu kịp). Tiêu chí chấp nhận viết theo dạng *Cho / Khi / Thì*.

### 6.1 Sinh viên

**SV-01 · Tìm học liệu (M)**
*Là SV, tôi muốn tìm học liệu theo tên để biết thư viện có không.*
- Khi nhập một phần tên (không phân biệt hoa thường, có/không dấu), thì thấy danh sách đầu sách khớp kèm **số bản sẵn sàng / tổng số bản** và **số người đang chờ**.
- Không có kết quả → thông báo "Không tìm thấy".

**SV-02 · Gửi yêu cầu mượn (M)**
*Là SV, tôi muốn gửi yêu cầu cho một đầu sách để được giữ bản.*
- Cho đầu sách còn bản, khi gửi, thì yêu cầu ở *Đang chờ* và vào danh sách "Cần giữ bản" của NV (BR-04); SV thấy "Đang chờ thư viện giữ bản".
- Cho đầu sách hết bản, khi gửi, thì yêu cầu vào hàng chờ và SV thấy **vị trí** của mình (BR-02).
- Vi phạm BR-08, BR-09 hoặc BR-21 → từ chối, nói rõ lý do.

**SV-03 · Xem yêu cầu và vị trí hàng chờ (M)**
*Là SV, tôi muốn xem các yêu cầu và lượt mượn của mình.*
- Thấy mỗi yêu cầu: đầu sách, trạng thái, vị trí (nếu *Đang chờ*), hạn giữ (nếu *Được giữ*); mỗi lượt mượn: mã bản sao, hạn trả.
- Vị trí luôn khớp BR-02 tại thời điểm xem.

**SV-04 · Nhận thông báo đến lượt (M)**
*Là SV, tôi muốn được báo khi có bản giữ cho mình và hạn đến lấy.*
- Khi yêu cầu chuyển sang *Được giữ*, thì SV nhận thông báo **trong app** và **email**, gồm: đầu sách, mã bản sao, hạn giữ, nơi nhận.
- Có thông báo khi yêu cầu bị *Quá hạn nhận*.

**SV-05 · Hủy yêu cầu (M)**
*Là SV, tôi muốn hủy yêu cầu khi không còn cần.*
- Chỉ hủy được yêu cầu *Đang chờ* hoặc *Được giữ*; có hộp xác nhận.
- Hủy *Được giữ* → bản sao được chuyển ngay cho người kế tiếp (BR-07, BR-03).

**SV-06 · Nhận nhắc hạn (S)**
*Là SV, tôi muốn được nhắc trước hạn nhận và hạn trả.* — Theo BR-13, qua cả hai kênh.

### 6.2 Nhân viên thư viện

**NV-01 · Chọn bản sao để giữ (M)**
*Là NV, tôi muốn chọn đúng bản sao để giữ cho SV.*
- Danh sách "Cần giữ bản" xếp theo thứ tự hàng chờ; mỗi dòng cho chọn một bản *Sẵn sàng* hoặc *Chờ về kệ* của đúng đầu sách (quét/nhập mã).
- Khi xác nhận, bản → *Đang giữ*, yêu cầu → *Được giữ*, hạn giữ được ghi (BR-05), SV được báo (SV-04).
- Bản vừa bị người khác giữ (BR-01) → báo lỗi, không ghi gì.

**NV-02 · Xác nhận bàn giao (M)**
*Là NV, tôi muốn xác nhận khi SV đến nhận.*
- Tìm theo mã SV hoặc mã bản sao; thấy các yêu cầu *Được giữ* của SV.
- Kiểm tra BR-10; khi xác nhận, yêu cầu → *Đã nhận*, bản → *Đang mượn*, tạo lượt mượn có hạn trả.

**NV-03 · Ghi nhận trả (M)**
*Là NV, tôi muốn ghi nhận trả theo mã bản sao.*
- Nhập/quét mã → thấy người mượn, hạn trả, cờ quá hạn.
- Khi xác nhận: lượt mượn → *Đã trả*; nếu còn người chờ thì bản → *Đang giữ* cho người đầu hàng và hệ thống báo NV "Đặt lên kệ giữ cho …"; nếu không thì bản → *Sẵn sàng* (BR-03).

**NV-04 · Đối chiếu (M)**
*Là NV, tôi muốn đối chiếu các lượt quá hạn nhận / đã hủy để xử lý sách vật lý.*
- Màn hình liệt kê các lượt giữ vừa kết thúc (quá hạn / hủy) trong khoảng thời gian chọn, và kết quả HT đã làm: *đã chuyển cho [SV kế tiếp]* hoặc *chờ về kệ*.
- Với bản *Chờ về kệ*, NV xác nhận "Đã cất về kệ" → *Sẵn sàng*.
- Liệt kê lượt mượn quá hạn trả, kèm lần nhắc gần nhất và nút "Nhắc trả" (BR-20).

**NV-05 · Tra lịch sử (M)**
*Là NV, tôi muốn biết ai đang mượn, ai đang được giữ, ai còn chờ.*
- Theo **đầu sách**: từng bản sao và trạng thái hiện tại kèm người liên quan; danh sách hàng chờ theo thứ tự.
- Theo **bản sao** hoặc **SV**: dòng thời gian từ nhật ký (BR-12).

**NV-06 · Quản lý danh mục tối giản (S)**
*Là NV, tôi muốn thêm đầu sách và bản sao.* — Thêm đầu sách (tên, tác giả), thêm bản sao (mã duy nhất). Bản mới → *Sẵn sàng*, kích hoạt BR-04. Không có sửa/xóa trong MVP.

### 6.3 Hệ thống

**HT-01 · Tự hết hạn giữ và chuyển lượt (M)** — Theo BR-06 và BR-03. Không cần NV can thiệp; xử lý xong trong vòng 1 phút sau hạn.

**HT-02 · Gửi thông báo (M)** — Hai kênh trong app + email. Gửi email lỗi không được làm hỏng nghiệp vụ: thông báo trong app vẫn tạo, email được thử lại và ghi lỗi.

**HT-03 · Nhắc hạn (S)** — Theo BR-13.

### 6.4 Quản trị viên và tài khoản

**AD-01 · Xem danh sách người dùng (M)**
*Là AD, tôi muốn tìm và lọc tài khoản để biết ai đang dùng hệ thống.*
- Tìm theo họ tên (có/không dấu), email hoặc mã SV; lọc theo vai trò, ngành, trạng thái; phân trang 20 dòng.
- Chỉ AD gọi được; SV và NV bị từ chối (403).

**AD-02 · Tạo một tài khoản (M)**
*Là AD, tôi muốn tạo tài khoản SV hoặc NV để họ đăng nhập được.*
- SV bắt buộc có ngành và mã SV. Mã SV = mã ngành trong khung chương trình (SE, SS) + 6 chữ số, ví dụ SE180728; sai tiền tố hoặc sai số chữ số thì báo rõ. Chữ thường được đổi thành chữ hoa.
- Email và mã SV không trùng, trùng thì báo rõ và không ghi gì.
- Tạo xong, hệ thống gửi link đặt mật khẩu; AD không đặt và không thấy mật khẩu.
- Gửi thư lỗi thì tài khoản vẫn được giữ và AD thấy cảnh báo để gửi lại.

**AD-03 · Nhập tài khoản từ CSV (M)**
*Là AD, tôi muốn nhập danh sách từ file để không phải tạo từng người.*
- Cột `email,ho_ten,vai_tro,ma_sv,nganh`, có thể thêm cột cuối `ky_hien_tai` (kỳ hiện tại, 0–9, để trống nếu chưa khai; chỉ cho SV đã có ngành). UTF-8, tối đa 500 dòng. Mã SV theo cùng quy tắc AD-02.
- Xem trước báo lỗi từng dòng; còn lỗi thì không cho xác nhận.
- Dòng có email đã tồn tại thì bỏ qua, nên tải lại cùng file không tạo trùng; kết quả được báo theo từng dòng.

**AD-04 · Sửa thông tin (M)** — Sửa họ tên, mã SV, ngành, **kỳ hiện tại** của SV (0–9). Mã SV và ngành luôn phải khớp theo quy tắc AD-02, nên đổi ngành thì đổi cả tiền tố mã SV; SV cũ chưa có ngành vẫn sửa được họ tên. Không đổi email, vai trò. Khi tạo từng tài khoản (AD-02) cũng khai được kỳ hiện tại theo cùng quy tắc. Hệ thống không tự tăng kỳ khi hết học kỳ. SV xem ngành và kỳ hiện tại của mình ở trang Hồ sơ (chỉ xem; chưa khai thì ghi "Chưa khai, liên hệ thư viện").

**AD-05 · Khoá / mở khoá (M)**
*Là AD, tôi muốn khoá tài khoản để người đó không dùng được hệ thống.*
- Tài khoản bị khoá không đăng nhập được; phiên đang mở bị từ chối với "Tài khoản đã bị khoá, vui lòng liên hệ thư viện".
- AD không tự khoá chính mình. Không xoá tài khoản (giữ lịch sử mượn). Mở khoá thì dùng lại bình thường.

**AD-06 · Gửi lại link đặt mật khẩu (M)** — Chỉ với tài khoản đang hoạt động.

**TK-01 · Quên mật khẩu (M)**
*Là người dùng, tôi muốn nhận link đặt lại mật khẩu khi quên.*
- Trang đăng nhập có "Quên mật khẩu?"; nhập email thì luôn thấy cùng một câu trả lời, dù email có tài khoản hay không.
- Tài khoản bị khoá không được gửi; mỗi email tối đa một thư mỗi phút.

**TK-02 · Đặt mật khẩu từ link (M)**
- Mật khẩu tối thiểu 8 ký tự, nhập hai lần phải khớp.
- Link hết hạn hoặc đã dùng thì trang báo rõ và chỉ về "Quên mật khẩu?".

Mọi thao tác tạo, nhập, sửa, khoá, mở khoá, gửi lại link của AD được ghi nhật ký.

### 6.5 Trợ lý học liệu (TM-04) [Bổ sung sau MVP]

**TM-04 · Hỏi trợ lý học liệu**
*Là SV, tôi muốn được gợi ý giáo trình cho kỳ tới, xem tóm tắt và đặt sách ngay trong khung chat.*

Trợ lý là kịch bản chạy trên dữ liệu thật của thư viện; AI chỉ dùng khi luật không hiểu câu SV gõ, hoặc để viết tóm tắt lần đầu cho cuốn chưa có.

- **Bong bóng chat** nổi ở mọi trang của SV (màn hình dưới 640px thì mở toàn màn hình). Mở lần đầu, trợ lý chào theo tên, nói kỳ và ngành (nếu đã khai) và đưa hai nút "Gợi ý sách kỳ tới", "Tìm sách theo môn". Hội thoại còn khi chuyển trang hoặc tải lại, mất khi đăng xuất.
- **Môn kỳ tới:** SV có ngành và kỳ hiện tại → các môn ở kỳ (hiện tại + 1) trong khung ngành, theo thứ tự khung, trừ môn đã học hoặc đang học; môn tổ hợp có nhãn "môn tổ hợp". Thiếu ngành hoặc kỳ → dùng các dòng "Kỳ tới" trong lộ trình; không có nữa thì trợ lý hỏi tên môn để tìm. Trang "Gợi ý kỳ tới" và bản đồ kiến thức dùng cùng danh sách môn này.
- **Đề xuất:** mỗi môn đúng một giáo trình chính (nhiều cuốn thì lấy cuốn đầu theo tên; không đề xuất sách tham khảo), mỗi lần 3 cuốn, kèm tên môn và số bản còn; còn nữa thì có nút "Xem 3 môn tiếp". Môn chưa có giáo trình chính được gộp thành một dòng "N môn thư viện chưa có giáo trình". Sách SV đang chờ, được giữ hoặc đang mượn vẫn hiện kèm trạng thái.
- **Tìm sách theo môn:** tìm theo tên sách (có/không dấu), tác giả, tên hoặc mã môn; tối đa 3 cuốn; ưu tiên các cuốn khớp đủ mọi từ.
- **Tóm tắt:** cuốn đã có tóm tắt thì trả ngay. Cuốn chưa có thì lần đầu có SV hỏi, AI viết (khoảng 120 từ, chỉ từ tên sách, tác giả, tên môn) rồi lưu lại, không viết lại. Tóm tắt do AI viết luôn kèm nhãn "Tóm tắt do AI tạo, thư viện chưa kiểm tra"; không có bước NV duyệt.
- **Hỏi ngược:** sau mỗi câu trả lời, trợ lý hỏi tiếp một câu ngắn kèm nút gợi ý (xem tóm tắt, chốt cuốn, cần thêm sách cho môn nào).
- **Chốt sách:** báo số bản theo 3 mức — hết bản: "sẽ vào hàng chờ ở vị trí N"; còn 1–2: "Chỉ còn N bản", nhắc đặt sớm; nhiều hơn: "Còn N/M bản". Nút **"Đặt ngay"** gửi yêu cầu mượn theo SV-02; vi phạm BR-08, BR-09, BR-21 thì hiện nguyên lý do. Cuốn SV đang chờ, được giữ hoặc đang mượn thì chỉ nói rõ, không có nút đặt.
- **Câu gõ tự do:** luật nhận ý (chào, sách kỳ tới, xem thêm, tóm tắt, chốt cuốn, tìm sách theo môn) chạy trước; không khớp mới hỏi AI và AI chỉ trả về mã ý định, số thứ tự cuốn, từ khoá. Câu ngoài luồng trả câu mẫu "Mình chỉ hỗ trợ gợi ý và tóm tắt học liệu của thư viện" (BR-17) kèm nút gợi ý.
- **Hạn mức và riêng tư:** mỗi SV 20 lượt hỏi AI mỗi ngày (cấu hình được); chỉ lượt thật sự gọi AI mới bị trừ, hết lượt vẫn dùng được các nút và câu luật hiểu. AI lỗi hoặc quá 10 giây → báo lỗi thân thiện, hoàn lượt, không lưu gì. Không gửi họ tên, mã SV, email, điểm của SV ra AI (BR-18); API key chỉ ở backend.

---

## 7. Yêu cầu phi chức năng

| Mã | Yêu cầu |
|---|---|
| NFR-01 | Ứng dụng web, chạy trên Chrome/Edge/Firefox bản hiện hành, màn hình máy tính. |
| NFR-02 | Phân quyền theo vai trò SV / NV / AD; SV chỉ xem dữ liệu của mình. Mật khẩu lưu dạng băm. |
| NFR-03 | Tính toàn vẹn: BR-01 đúng cả khi hai NV thao tác đồng thời (dùng giao dịch/khóa ở tầng dữ liệu). |
| NFR-04 | Tìm kiếm và các màn hình chính phản hồi dưới 2 giây với ~10.000 bản sao. |
| NFR-05 | Giao diện tiếng Việt; thời gian hiển thị theo giờ Việt Nam. |
| NFR-06 | Có **chế độ demo**: hạn giữ, hạn mượn, mốc nhắc cấu hình theo phút; email gửi tới hộp thư giả lập xem được trên trình duyệt. |

---

## 8. Kịch bản demo trước hội đồng (gợi ý)

1. Đầu sách "Giải tích 1" có 1 bản. SV **A** gửi yêu cầu → NV giữ bản → A nhận thông báo → NV bàn giao.
2. SV **B** rồi SV **C** gửi yêu cầu → thấy vị trí 1 và 2.
3. NV ghi nhận A trả → bản tự giữ cho **B**, B nhận thông báo (in-app + email); C lên vị trí 1.
4. B không đến; sau 2 phút (chế độ demo) HT tự chuyển cho **C**, C được báo, B thấy *Quá hạn nhận*.
5. C hủy → không còn ai chờ → bản *Chờ về kệ*; NV vào **Đối chiếu**, xác nhận cất về kệ.
6. NV **Tra lịch sử** của bản sao → thấy toàn bộ dòng thời gian A → B → C.

---

## 9. Truy vết đề bài → user story

| Yêu cầu trong đề | Story / quy tắc |
|---|---|
| Tìm theo tên, xem số bản, gửi yêu cầu | SV-01, SV-02 |
| Hết bản → xem vị trí hàng chờ | SV-02, SV-03, BR-02 |
| Nhận thông báo có bản giữ và hạn lấy | SV-04, HT-02 |
| Hủy yêu cầu | SV-05, BR-07 |
| NV chọn đúng bản sao để giữ, ghi hạn giữ | NV-01, BR-04, BR-05 |
| Xác nhận bàn giao | NV-02, BR-10 |
| Ghi nhận trả theo mã, chuyển giữ cho người đầu hàng, báo | NV-03, BR-03, BR-11 |
| Đối chiếu quá hạn nhận / đã hủy, giải phóng, chuyển lượt | HT-01, NV-04, BR-06 |
| Tra lịch sử ai mượn / được giữ / chờ | NV-05, BR-12 |
| **Bắt buộc:** theo dõi từng bản sao, hạn giữ, chuyển lượt đúng thứ tự | Mục 4, BR-01, BR-02, BR-03, BR-06 |
| **Khuyến khích:** nhắc hạn nhận / trả | SV-06, HT-03, BR-13 |

---

## 10. Phạm vi MVP

- **Bắt buộc (M):** SV-01…05, NV-01…05, HT-01, HT-02, AD-01…06, TK-01, TK-02, toàn bộ BR trừ BR-13, NFR-01…06.
- **Nên có (S):** SV-06, HT-03, BR-13 (nhắc hạn); NV-06 (danh mục tối giản — nếu bỏ thì dùng dữ liệu nạp sẵn).
- **Bổ sung sau MVP:** TM-04 (trợ lý học liệu, mục 6.5).
- **Để sau:** gia hạn, phí phạt / khóa khi bỏ lỡ nhiều lần (đã có dữ liệu số lần bỏ lỡ), SMS/Zalo, SSO, ứng dụng di động.

## 11. Để người xây dựng quyết định
Công nghệ cụ thể (framework, CSDL, dịch vụ email, cơ chế tác vụ định kỳ), thiết kế giao diện chi tiết, định dạng mã bản sao, cách nạp dữ liệu mẫu.
