# Công nghệ toàn dự án – [DT-06] Mượn và xếp hàng chờ học liệu

| Mục | Nội dung |
|---|---|
| Phiên bản | 1.0 – **đã duyệt** (2026-12-02). Các mục [Đề xuất] được chấp nhận cùng bản duyệt. |
| Ngày | 2026-12-02 |
| Áp dụng cho | [srs.md](srs.md) (MVP, đã chốt) và [srs-mo-rong.md](srs-mo-rong.md) (thư viện thông minh, ngoài MVP) |
| Ràng buộc | Chỉ web · chi phí 0đ · một người làm trong ~32 giờ · demo trước hội đồng |

> **[Đã chốt]** = quyết định của chủ đề tài; **[Đề xuất]** = quyết định của người soạn, có thể sửa.

---

## 1. Bộ công nghệ

| Lớp | Công nghệ | Phạm vi | Trạng thái |
|---|---|---|---|
| Frontend | **React + Vite** (TypeScript), SPA, chỉ web | MVP + mở rộng | Đã chốt |
| Giao diện | **Ant Design** (bảng, form, thông báo cho màn hình NV) | MVP + mở rộng | Đề xuất |
| Backend | **NestJS** (TypeScript), REST API | MVP + mở rộng | Đã chốt |
| Truy cập dữ liệu | **Prisma** (migration dùng chung cho 2 dự án Supabase) | MVP + mở rộng | Đã chốt |
| Tác vụ định kỳ | **`@nestjs/schedule`**, mỗi 30 giây (hết hạn giữ, chuyển lượt, nhắc hạn) | MVP | Đã chốt |
| CSDL | **Supabase PostgreSQL** (gói miễn phí) | MVP + mở rộng | Đã chốt |
| Đăng nhập | **Supabase Auth** (email + mật khẩu), tài khoản nạp sẵn | MVP + mở rộng | Đã chốt |
| Thông báo trong app | **Supabase Realtime** | MVP | Đã chốt |
| Dự phòng | **2 dự án Supabase** (chính + dự phòng), sao chép một chiều trước demo | MVP + mở rộng | Đã chốt |
| Tìm kiếm tiếng Việt | Tiện ích Postgres **`unaccent` + `pg_trgm`** (có / không dấu, gõ gần đúng) | MVP | Đề xuất |
| Email | **Mailpit** (hộp thư giả lập, có giao diện web) | MVP | Đã chốt |
| Đồ thị | **Sigma.js + graphology** | Mở rộng | Đã chốt |
| AI | **Gemini bản miễn phí** qua lớp `LlmProvider` | Mở rộng | Đã chốt |
| Tìm học liệu cho chatbot | **Tìm kiếm toàn văn của Postgres** (chưa dùng pgvector) | Mở rộng | Đề xuất |
| Cấu trúc mã nguồn | **Một repo, pnpm workspaces**: `apps/web`, `apps/api`, `packages/shared` | MVP + mở rộng | Đề xuất |
| Kiểm thử | **Jest** cho quy tắc nghiệp vụ BR-01…12 (chuyển lượt, khóa đồng thời, hết hạn) | MVP | Đề xuất |
| Chạy demo | **Trên laptop**: frontend + NestJS + Mailpit; CSDL trên Supabase | MVP + mở rộng | Đã chốt |

---

## 2. Kiến trúc

```
 Trình duyệt (React + Ant Design + Sigma.js)
    │  REST (kèm token Supabase)        ▲ Realtime: bảng thông báo
    ▼                                   │
 NestJS  ── Prisma ──►  Supabase (chính)  ··· sao chép trước demo ···►  Supabase (dự phòng)
    │  ├─ @nestjs/schedule (30s)          ├─ Postgres + unaccent/pg_trgm
    │  ├─ SMTP ──► Mailpit                ├─ Auth
    │  └─ LlmProvider ──► Gemini          └─ Realtime
```

Nguyên tắc:
1. **Chỉ NestJS ghi dữ liệu nghiệp vụ.** Frontend đọc / ghi qua REST API, không ghi thẳng vào Supabase.
2. Frontend chỉ dùng Supabase cho **đăng nhập** và **nghe kênh Realtime** của bảng thông báo. Bảng này bật **RLS**: SV chỉ nhận thông báo của chính mình.
3. NestJS kiểm tra token Supabase ở mọi API, đọc vai trò SV / NV từ hồ sơ người dùng.
4. Mọi chuyển trạng thái nằm trong giao dịch, khóa dòng bản sao (`SELECT … FOR UPDATE`) – BR-01, NFR-03.
5. Khóa bí mật (khóa service của Supabase, khóa Gemini) chỉ nằm ở backend.

### Module NestJS
| Module | Phạm vi | Nội dung |
|---|---|---|
| `auth` | MVP | Kiểm tra token Supabase, phân quyền vai trò |
| `catalog` | MVP | Đầu sách, bản sao, tìm kiếm |
| `requests` | MVP | Gửi / hủy yêu cầu, hàng chờ, vị trí |
| `holds` | MVP | Giữ bản, hết hạn giữ, chuyển lượt |
| `loans` | MVP | Bàn giao, ghi nhận trả |
| `notifications` | MVP | Thông báo trong app + email, nhắc hạn |
| `history` | MVP | Nhật ký, đối chiếu, tra lịch sử |
| `curriculum` | Mở rộng | Môn, tiên quyết, lộ trình, bảng điểm |
| `recommendations` | Mở rộng | Gợi ý trước kỳ, dữ liệu bản đồ kiến thức |
| `chat` | Mở rộng | Chatbot, giới hạn lượt, `LlmProvider` |

---

## 3. Các phương án đã cân nhắc

| # | Vấn đề | Phương án | Chọn | Lý do |
|---|---|---|---|---|
| T1 | Kiến trúc | Next.js một khối · tách backend / frontend · FastAPI + React | Tách backend / frontend | Kiến trúc tách lớp rõ khi trình bày. |
| T2 | Backend | NestJS · Spring Boot · ASP.NET Core | NestJS | Cùng TypeScript với frontend, dựng nhanh nhất. |
| T3 | Vai trò Supabase | Chỉ CSDL · CSDL + đăng nhập + realtime · thay luôn backend | CSDL + đăng nhập + realtime | Bớt việc tự làm đăng nhập / realtime, nghiệp vụ lõi vẫn ở NestJS. |
| T4 | Dự phòng | Không · dự án Supabase thứ hai | Dự án thứ hai, sao chép một chiều | Không ghi đồng thời để tránh lệch dữ liệu giữa buổi demo. |
| T5 | Mô hình AI | Claude Haiku / Sonnet / Opus 5.5 · Gemini miễn phí · chatbot kịch bản · mô hình cục bộ | Gemini miễn phí | 0đ; đổi nhà cung cấp bằng cấu hình. |
| T6 | Nơi chạy demo | Laptop · lên mạng gói miễn phí · cả hai | Laptop | Tác vụ hết hạn giữ (lõi của yêu cầu bắt buộc) không phụ thuộc máy chủ miễn phí có thể "ngủ". |

---

## 4. Chi phí

| Hạng mục | Chi phí |
|---|---|
| 2 dự án Supabase gói miễn phí | 0đ |
| Gemini bản miễn phí | 0đ (giới hạn số lượt; chỉ gửi dữ liệu mẫu, không gửi dữ liệu cá nhân) |
| Mailpit, Node.js, pnpm, Docker | 0đ |
| **Tổng** | **0đ** |

Nếu sau này đổi chatbot sang trả phí: Claude Haiku 5.5 ≈ 0,55 USD / 1.000 lượt hỏi (ước tính 3.000 token vào + 500 token ra mỗi lượt).

---

## 5. Rủi ro khi trình bày và cách xử lý

| Rủi ro | Cách xử lý |
|---|---|
| Mất Internet | Phát Wi-Fi từ điện thoại; quay sẵn video kịch bản demo làm phương án cuối. |
| Dự án Supabase chính lỗi | Đổi sang `.env.backup`, khởi động lại backend (≤ 5 phút), đăng nhập lại. |
| Supabase tự tạm dừng dự án miễn phí do lâu không dùng | Mở lại **cả hai** dự án vài ngày trước buổi trình bày và chạy thử. |
| Gemini hết lượt / lỗi | Chatbot báo lỗi thân thiện, các chức năng khác vẫn chạy (TM-04). Chuẩn bị sẵn ảnh chụp câu trả lời mẫu. |
| Chờ hết hạn giữ quá lâu khi demo | Chế độ demo: hạn tính bằng phút (NFR-06). |

---

## 6. Để người xây dựng quyết định
Phiên bản cụ thể của từng thư viện, cấu hình ESLint / Prettier, cách chạy Mailpit (Docker hoặc file chạy trực tiếp), cấu trúc thư mục bên trong mỗi app.
