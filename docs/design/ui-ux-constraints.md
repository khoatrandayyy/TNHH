# Ràng buộc UI/UX – Thư viện ĐT06

> Nguồn sự thật cho mọi màn hình (GĐ1, GĐ2 và về sau). Màn mới phải theo file này; muốn phá quy tắc nào thì sửa file này trước, có lý do.
> Chốt ngày 03/12/2026. Thiết kế gốc: dự án Stitch "DT-06 Thư viện – Ocean UI" (`projects/16960970785074230036`), design system "Arctic + Amber – Thư viện ĐT06 (đã chốt)".

## 0. Phạm vi áp dụng (bắt buộc đọc trước)
- File này áp dụng cho **toàn bộ hệ thống**: các màn GĐ1, GĐ2 (TM-01…TM-05) và mọi màn sau này, kể cả màn **chưa có bản Stitch**.
- **Màn chưa có bản Stitch**: dựng theo mẫu của màn Stitch đã có gần giống nhất (mục 10). Ví dụ: danh sách thẻ → SV-01, bảng việc của NV → NV-01, hộp xác nhận → SV-02 / SV-05, trạng thái rỗng / lỗi → các màn trạng thái. Dùng lại khung, thành phần và token sẵn có; không tạo kiểu mới.
- **Nội dung và luồng lấy từ SRS và plan, không lấy từ thiết kế.** Chức năng, trường dữ liệu, bước thao tác, câu báo lỗi, quy tắc BR phải đúng `docs/srs.md`, SRS tổng hợp và plan trong `docs/superpowers/plans/`.
- **Chỉ được sửa UX và giao diện**: màu, chữ, bố cục, khoảng cách, thành phần, trạng thái hiển thị, chuyển động, trợ năng.
- **Không tự sửa, không bịa thêm** chức năng, bước, trường, dữ liệu hay câu chữ nghiệp vụ, kể cả khi thấy luồng thiếu sót. Thấy thiếu sót thì ghi lại (issue hoặc ghi chú bàn giao) để nhóm quyết, không tự lấp.

## 1. Tinh thần
Thư viện hiện đại, sáng sủa, mời gọi. Nền xanh lạnh giữ trang sạch và dễ đọc lâu; điểm nhấn cam hổ phách (ánh đèn đọc sách) và xanh trời (tò mò, khám phá) tạo sức sống. **Chỉ hiển thị nội dung trọng tâm – ít chữ.** Tỉ lệ màu: 70% nền sáng · 20% navy/xanh · 10% điểm nhấn ấm.

## 2. Màu (token)

| Token | Mã | Dùng cho |
|---|---|---|
| `bg` | `#F4FCFB` | Nền trang |
| `surface` | `#FFFFFF` | Thẻ, ô nhập, hộp thoại |
| `surfaceSky` | `#DCEBF5` | Dải nhấn, header bảng, mục đang chọn ở thanh bên, nhãn thông tin |
| `surfaceWarm` | `#FFF4E6` | Hàng việc đang làm (NV-01), khu sự kiện/sách mới |
| `surfaceDark` | `#243C4C` | Header, nền đăng nhập, hero |
| `text` | `#243C4C` | Tiêu đề, thân bài (11:1) |
| `textMuted` | `#2E6F96` | Tác giả, giờ, mô tả phụ (5,3:1) |
| `textInverse` | `#F4FCFB` | Chữ trên navy |
| `link` / `focus` | `#2E6F96` (hover `#1F5A80`) | Link, vòng focus |
| `cta` | `#F2A541` (hover `#F4B860`, nhấn `#E0901A`) | Nút chính – **chữ navy `#243C4C`, không bao giờ chữ trắng** |
| `accentBlue` | `#5289AD` | Icon, viền nút ghost (1,5px) |
| `accentSky` | `#7FB8D9` | Chip mục đang chọn ở thanh trên (chữ navy), logo, quầng trang trí |
| `accentWarm` | `#E8833A` | **Chỉ trang trí**: gạch chân tiêu đề, viền trên thẻ khi hover, vạch hàng đang làm |
| `neutral` | `#698696` | Viền ô nhập, icon phụ |
| `border` | `#ACBCBF` | Viền thẻ, đường kẻ – không dùng cho chữ |

**Trạng thái** (luôn icon + chữ, không chỉ dựa vào màu):

| Loại | Chữ / nền | Dùng cho |
|---|---|---|
| success | `#1E7A4F` / `#E8F5EE` | Còn bản, mượn thành công |
| warning | `#A15C07` / `#FEF3E2` (icon tam giác) | Đang chờ, hết bản, chờ về kệ, sắp hết hạn |
| info | `#2E6F96` / `#DCEBF5` | Được giữ, bạn đang chờ · vị trí n, hạn mức |
| error | `#B42318` / `#FDECEA` | Quá hạn, lỗi, nút phá hủy |
| neutral | `#243C4C` / `#EEF3F6` | Đang mượn, đã hủy, đã kết thúc |

**Cấm:** chữ trắng trên `#F2A541`, `#7FB8D9`, `#5289AD`, `#698696`, `#E8833A`; nhãn trạng thái màu cam CTA; màu ngoài bảng này.

## 3. Chữ
- Phông duy nhất: **Be Vietnam Pro** 400/500/600/700, tự host qua `@fontsource`.
- Cỡ: tiêu đề trang 28/700 (mobile 24) · tiêu đề khối 20/600 · tiêu đề thẻ 18/600 (mobile 17) · thân 16/400, cao dòng 1,5–1,6 · bảng 14 · nhãn tối thiểu 13.
- Số (mã, giờ, vị trí, đếm): `font-variant-numeric: tabular-nums`.
- Câu chữ: tiếng Việt, động từ + đối tượng trên nút ("Gửi yêu cầu", "Giữ bản"); không placeholder thay nhãn.

## 4. Hình khối và khoảng cách
- Lưới 8pt: 4, 8, 12, 16, 24, 32, 48, 64.
- Bo góc: ô nhập 12 · thẻ 12–16 · hộp thoại / thẻ đăng nhập 24 · bottom sheet góc trên 24 · nút và nhãn: viên thuốc.
- Chiều cao: nút 44 (mobile rộng hết thẻ 48) · ô nhập 44 · ô quét / ô tìm 56 · header 64 (mobile 56) · tab dưới 64.
- Bóng: nhẹ, ám xanh; không viền đậm.

## 5. Nút và hành động
- **Mỗi khung nhìn tối đa MỘT nút cam** – hành động quan trọng nhất. Hộp thoại mở trên trang có nút cam thì hộp thoại dùng nút navy (trừ hộp xác nhận chính của luồng như SV-02).
- Nút phụ: nền navy `#243C4C`, chữ trắng. Nút ghost: viền 1,5px `#5289AD`, chữ navy.
- Danh sách nhiều dòng cùng loại việc (SV-01, NV-04…): nút dòng là navy / ghost, không cam. Ngoại lệ NV-01: chỉ hàng đang làm có nút cam.
- Phá hủy: nền `#B42318` chữ trắng; ở dòng danh sách dùng kiểu đỏ nhạt (`#FDECEA` / `#B42318`). Luôn có xác nhận, nút an toàn focus sẵn.
- Hover chỉ đổi màu / bóng, không phóng to. Nhấn: co 0,98.

## 6. Chuyển động
- Thư viện: **Motion** (`motion/react`), bọc app bằng `MotionConfig reducedMotion="user"` + `LazyMotion`.
- Thời lượng: vi tương tác 150ms · vào/ra thành phần 200ms · danh sách sắp xếp lại 250ms · tối đa 300ms. Đường cong `ease-out` khi vào, `ease-in` khi ra.
- Được dùng: hover/nhấn; thẻ hover nhấc nhẹ + viền trên cam; hộp thoại / bottom sheet mờ + trượt lên; thông báo nổi trượt vào, tự ẩn 4 giây; dòng xử lý xong mờ đi rồi rút gọn, dòng dưới trượt lên; số trên chuông và badge thanh bên nhảy nhẹ khi đổi; trang vào mờ dần 150ms; khung xương có dải sáng lướt.
- Cấm: chuyển động trang trí lặp mãi (quầng trôi, sóng chạy); hiệu ứng chặn thao tác (quét mã → Enter phải phản hồi ngay); chuyển động khi người dùng bật giảm chuyển động; animate `width/height/top/left` (chỉ `transform`, `opacity`).
- Ant Design Modal / Drawer / Dropdown / Popover giữ hiệu ứng riêng của Ant Design; không chồng Motion lên.

## 7. Bố cục và điều hướng
- **SV**: thanh trên navy (logo, các mục "Tìm học liệu", "Yêu cầu của tôi" và từ GĐ2 thêm "Bản đồ kiến thức" (TM-03) – chuông, tài khoản). Trợ lý học liệu (TM-04) không là mục điều hướng mà là bong bóng chat nổi góc dưới phải ở mọi trang SV, khung 380 × 560px (theo `docs/superpowers/specs/2026-12-04-chat-assistant-design.md`); nút trong khung dùng navy / ghost, không cam. Mục chọn = chip `#7FB8D9`. Không có mục "Thông báo" – **chuông là lối vào duy nhất** (popup 5 tin mới nhất + "Xem tất cả").
- **SV < 640px**: thanh trên 56px ("ĐT06" + chuông), thanh tab dưới 64px (một ô cho mỗi mục, nhãn ngắn: Bản đồ), bong bóng trợ lý nằm trên thanh tab và khung mở phủ toàn màn hình, bảng thành thẻ, hộp thoại thành bottom sheet phủ cả thanh tab, không cuộn ngang, lề 16px.
- **NV**: header navy (logo, chip "Nhân viên", tài khoản – không chuông vì không có thông báo cho NV) + thanh bên trắng 248px; mục chọn nền `#DCEBF5` + vạch trái 4px `#2E6F96`; badge đếm việc tồn cam chữ navy (Cần giữ bản; Đối chiếu = số "Chờ về kệ" 24 giờ gần nhất), ẩn khi bằng 0. Tối ưu ≥ 1024px, không thiết kế mobile riêng.
- **Đăng nhập**: thẻ căn giữa trên nền navy, chỉ logo + 1 câu + form.
- Nội dung tối đa 960px (SV) / theo vùng chính (NV).

## 8. Trạng thái và phản hồi
- Rỗng: hình nét `#5289AD`, tiêu đề, một câu gợi ý, tối đa một hành động thoát (ghost).
- Đang tải: khung xương đúng hình nội dung, không vòng quay.
- Lỗi mạng / API: dải `role="alert"` trên đầu nội dung + "Thử lại", không mất dữ liệu đang nhập.
- Lỗi biểu mẫu: tại chỗ, `role="alert"`, nói rõ lý do và lối ra.
- Thành công: thông báo nổi ngắn, có link tới nơi xem kết quả.
- 403: số "403", câu giải thích, nút cam "Về trang của tôi".

## 9. Trợ năng (bắt buộc)
- Tương phản chữ ≥ 4,5:1, thành phần UI ≥ 3:1.
- Focus luôn thấy: 3px `#2E6F96` cách 2px (trên navy: `#7FB8D9`).
- Vùng bấm ≥ 44×44; có "Bỏ qua tới nội dung"; nhãn luôn hiện trên ô nhập; nút chỉ có icon phải có `aria-label`.
- Kiểm ở 375 / 768 / 1024 / 1440px.

## 10. Màn chuẩn trên Stitch

| Màn | Screen ID |
|---|---|
| Đăng nhập | `a3fd1b4e68134433b287da5e9c679082` (mobile `e9837b5ef4ef4509b419610ead104589`) |
| SV-01 Tìm học liệu | `ed04eb2da0cb4632ab8e95808d30f53f` (mobile `461afec3d9b04417bb1192b85c76dbc3`) |
| SV-02 Xếp hàng chờ | `3a5b435a725c4e1dbd47f6aa5f915475` (mobile `1250c47a1d8a4c8b8d9df20dc09ba409`) |
| SV-03 Yêu cầu của tôi | `ef8637f8816c4271983a79b0d091c84c` (mobile `78184a879f394198b6b71a7e3e797dc2`) |
| SV-04 Thông báo | `8049446325794d9e966bd61c7312d1cd` (mobile `097abe6a0076496c8784887a93e4dbd3`) |
| SV-05 Hủy yêu cầu | `ae58ea52620f4460be1449e795eec9e7` (mobile `8b6c296405de408f89480f4a9ce1a852`) |
| NV-01 Cần giữ bản | `9863cb49a0404a829b63e0e99370b513` |
| NV-02 Bàn giao | `046eae74aaf343289fc8879c52b0dbe6` |
| NV-03 Ghi nhận trả | `0bb3e3b536774c8cacc90c008edf084a` |
| NV-04 Đối chiếu | `65cbff4d040d46f391a74916f1837227` |
| NV-05 Tra lịch sử | `8d341c167a18482f86e5128e85fc96bf` |
| NV-06 Danh mục | `b4b3a731df334b85b06a5ee3c6a92ec3` |
| Không tìm thấy | `7ea11365c28241cf9e3f96dc2db2b261` |
| NV chưa có việc | `d58e4b2a2a4e45e3b0fcb07a0423c870` |
| 403 | `c4ce39407ade4c85aae7af183438a042` |
| Lỗi mạng + đang tải | `78f287f384194105a84e8788cfdcbe73` |

**Thứ tự ưu tiên khi mâu thuẫn:** về nội dung và luồng: SRS và plan > code đang chạy > Stitch; về giao diện: file này > Stitch. Phần Stitch vẽ mà API không có dữ liệu thì bỏ; không thêm bước bấm.
Khác biệt đã biết so với Stitch:
- Màn SV còn mục "Thông báo" trên thanh điều hướng / tab dưới → bỏ (mục 7).
- Màn NV có chuông trên header → bỏ.
- NV-04 có "Hoàn tác 5 giây" → bỏ (API không có lệnh hoàn tác); dòng chỉ mờ đi rồi rút khỏi danh sách.

## 11. Kiểm trước khi giao một màn
- [ ] Chức năng, bước, trường và câu chữ nghiệp vụ khớp SRS và plan; không thêm, không bớt.
- [ ] Màn chưa có Stitch: đã dựng theo mẫu màn gần nhất ở mục 10, không có kiểu mới.
- [ ] Thiếu sót trong luồng (nếu thấy) đã được ghi lại, không tự sửa.
- [ ] Đúng token màu, không màu lạ; tối đa một nút cam.
- [ ] Be Vietnam Pro, số thẳng cột.
- [ ] Nhãn trạng thái có icon + chữ, đúng bảng mục 2.
- [ ] Có trạng thái rỗng / đang tải / lỗi.
- [ ] Focus thấy được, vùng bấm ≥ 44, `aria-label` cho nút icon.
- [ ] Chuyển động ≤ 300ms, tắt khi giảm chuyển động.
- [ ] Không cuộn ngang ở 375px (SV).
