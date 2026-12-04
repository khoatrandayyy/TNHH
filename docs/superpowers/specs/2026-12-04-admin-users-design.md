# Thiết kế: quản trị viên quản lý tài khoản

Trạng thái: **đã duyệt** (04/12/2026).

## Mục đích
Hệ thống không cho tự đăng ký, nên cần một tác nhân **Quản trị viên (AD)** để tạo và quản lý tài khoản sinh viên, nhân viên. Người dùng tự đặt mật khẩu qua link gửi email; Admin không bao giờ biết mật khẩu. Thay cho câu "Tài khoản được nạp sẵn" và "Quên mật khẩu? Liên hệ quầy thư viện".

## Đã chốt với người phụ trách
- Thêm actor Admin thay cho đăng ký tự do.
- Phạm vi mức B: xem, tạo từng tài khoản, nhập CSV hàng loạt, sửa thông tin, khoá / mở khoá, gửi lại link đặt mật khẩu.
- Mật khẩu: gửi link đặt mật khẩu qua email (cách 1).
- Làm trong API NestJS hiện có, API giữ khoá service role của Supabase (cách 1).

## Các cách đã cân nhắc
| Cách | Được | Mất |
|---|---|---|
| **Module `admin` trong API NestJS (đã chọn)** | Đúng stack, dùng lại phân quyền, audit, mail, test CSDL | API giữ khoá service role, phải khoá chặt endpoint |
| Supabase Edge Functions | API không cầm khoá mạnh | Thêm runtime Deno, đổi stack |
| Admin dùng Supabase Dashboard | Không viết code | Không có actor Admin trong app, không gán mã SV / ngành |

## Chức năng
| Mã | Tên | Ai |
|---|---|---|
| AD-01 | Xem danh sách người dùng: tìm theo tên / email / mã SV, lọc theo vai trò, ngành, trạng thái | AD |
| AD-02 | Tạo một tài khoản SV hoặc NV, hệ thống gửi link đặt mật khẩu | AD |
| AD-03 | Nhập CSV: xem trước lỗi từng dòng, xác nhận rồi mới tạo | AD |
| AD-04 | Sửa họ tên, mã SV, ngành | AD |
| AD-05 | Khoá / mở khoá tài khoản | AD |
| AD-06 | Gửi lại link đặt mật khẩu | AD |
| TK-01 | Quên mật khẩu: nhập email ở trang đăng nhập, nhận link | SV, NV, AD |
| TK-02 | Đặt mật khẩu mới từ link (trang `/set-password`) | SV, NV, AD |

## Thay đổi dữ liệu (chỉ thêm)
- Enum `UserRole` thêm `AD`. `@dt06/shared` thêm `UserRole.AD`, nhãn "Quản trị viên".
- `users.disabled_at` (TIMESTAMPTZ, NULL = đang hoạt động).
- Nhật ký: ghi `audit_logs` với `entityType = "User"`, `action` = `USER_CREATED`, `USER_IMPORTED`, `USER_UPDATED`, `USER_DISABLED`, `USER_ENABLED`, `PASSWORD_LINK_SENT`, `actorType = USER`, `actorId` = id của Admin (enum `ActorType` hiện có đủ, không cần sửa).

## Luồng chính
**Tạo tài khoản (AD-02, AD-03):** API kiểm tra dữ liệu → `auth.admin.createUser` (email đã xác nhận, không đặt mật khẩu) với cùng UUID cho bảng `users` → tạo hồ sơ `users` → `auth.admin.generateLink({ type: 'recovery', redirectTo: WEB_URL/set-password })` → gửi email bằng `MailService` qua SMTP. Gửi mail lỗi thì tài khoản vẫn giữ, Admin thấy cảnh báo và bấm gửi lại.

**Nhập CSV (AD-03):** cột `email,ho_ten,vai_tro,ma_sv,nganh` (UTF-8, tối đa 500 dòng). Bước 1 xem trước: báo lỗi từng dòng (thiếu cột, email sai, vai trò không phải SV/NV, SV thiếu mã SV, mã ngành không có, email / mã SV trùng trong file hoặc đã có). Có lỗi thì không cho xác nhận. Bước 2 xác nhận: tạo lần lượt, dòng có email đã tồn tại thì bỏ qua, trả kết quả từng dòng. Tải lại cùng file là an toàn.

**Khoá (AD-05):** đặt `disabled_at` và `ban_duration` trên Supabase Auth để không đăng nhập được. Guard của API từ chối token của tài khoản bị khoá (403 "Tài khoản đã bị khoá, vui lòng liên hệ thư viện"). Mở khoá thì gỡ cả hai.

**Quên mật khẩu (TK-01):** endpoint công khai `POST /auth/password-link`. Luôn trả cùng một câu "Nếu email có trong hệ thống, bạn sẽ nhận được link" để không lộ email nào tồn tại. Tài khoản bị khoá không được gửi. Giới hạn mỗi email một lần mỗi phút.

**Đặt mật khẩu (TK-02):** supabase-js đọc token từ link, phát sự kiện `PASSWORD_RECOVERY`; trang gọi `auth.updateUser({ password })`. Mật khẩu tối thiểu 8 ký tự, nhập hai lần. Link hết hạn thì trang báo và chỉ về "Quên mật khẩu".

## Giao diện
- Admin đăng nhập vào `/admin/users`, bố cục giống khu nhân viên.
- Bảng người dùng, nút "Thêm tài khoản" (form), nút "Nhập CSV" (tải file, bảng xem trước, nút xác nhận), mỗi dòng có Sửa, Khoá / Mở khoá, Gửi lại link.
- Trang đăng nhập: thêm "Quên mật khẩu?" mở form nhập email.

## Quyết định của người làm (sửa nếu sai)
- Admin là vai trò riêng, chỉ quản lý tài khoản, không làm nghiệp vụ mượn trả.
- Admin đầu tiên tạo bằng seed (`admin@dt06.test`); giao diện không tạo được Admin khác.
- Admin không tự khoá chính mình.
- Email không giới hạn tên miền; tài khoản thử vẫn dùng `@dt06.test`.
- Thêm biến `WEB_URL` (mặc định `http://localhost:5173`) cho link.

## Không làm trong đợt này
Tự đăng ký; đổi vai trò; xoá tài khoản (mất lịch sử mượn); SSO của trường; cấu hình SMTP thật.

## Cần người phụ trách làm (cần key / quyền dashboard)
- Thêm `WEB_URL/set-password` vào Supabase → Authentication → URL Configuration → Redirect URLs.
- Muốn thư đến hộp thư thật thì cung cấp SMTP thật; trước đó mọi thư vào Mailpit.
- Chạy migration và seed Admin trên Supabase thật sau khi đồng ý.

## Tài liệu cần sửa
`docs/srs.md` mục 3 (thêm Admin), bỏ câu "tài khoản được nạp sẵn", thêm AD-01…AD-06, TK-01, TK-02; README (biến `WEB_URL`, tài khoản admin mẫu).
