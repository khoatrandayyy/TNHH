# DT-06 Thư viện thông minh (Giai đoạn 2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mở rộng hệ thống DT-06 (đã hoàn tất MVP GĐ1 `#1–#15`) với 5 tính năng Thư viện thông minh (`TM-01..TM-05`): dữ liệu nền môn học/lộ trình, gợi ý bản mềm, gợi ý học liệu trước kỳ, bản đồ kiến thức tương tác `Sigma.js`, chatbot `LlmProvider` (Gemini miễn phí + Postgres FTS), và nhãn tham khảo cho nhân viên — tổ chức tuần tự 3 giai đoạn không xung đột giữa 3 thành viên.

**Architecture:** Giữ nguyên toàn bộ module và quy tắc MVP GĐ1 (`auth`, `catalog`, `requests`, `holds`, `loans`, `notifications`, `history`, `history-lookup`); bổ sung 3 module NestJS mới (`curriculum`, `recommendations`, `chat`) và mở rộng tối thiểu `catalog` (`softCopyUrl`) + `history-lookup` (`TM-05`). Mọi dữ liệu GĐ2 được nạp sẵn qua Prisma migration + seed, không thêm màn hình nhập liệu chương trình đào tạo.

**Tech Stack:** TypeScript, NestJS, Prisma, PostgreSQL (FTS + `unaccent`/`pg_trgm`), React + Vite + Ant Design, `sigma` + `graphology`, Gemini API (qua interface `LlmProvider`), Jest + Vitest.

**Spec:** `srs-tong-hop.md` (v1.0 — §1.2–1.3, §2.2, §5, §6.2 `BR-14..BR-19`, §7.4 `TM-01..TM-05`, §8 `NFR-07..NFR-09`, §10 Phần 2, §12.1–12.2).

## Global Constraints
- **Không phá vỡ MVP GĐ1:** Bất kỳ tính năng GĐ2 nào làm thay đổi thứ tự hàng chờ FIFO (`BR-02`), hoặc làm hỏng luồng mượn/giữ/trả/hết hạn giữ đều bị coi là thất bại (`srs-tong-hop.md` §1.3).
- **Không lưu nội dung bản mềm (`BR-14`):** `softCopyUrl` chỉ là đường link ngoài mở ở tab mới (`rel="noopener noreferrer"`), chỉ hiển thị khi đầu sách hết bản *Sẵn sàng*.
- **Bảo mật AI & không bịa dữ liệu (`BR-17`, `BR-18`, `NFR-07..NFR-09`):** Tuyệt đối không gửi tên SV, mã SV, email, bảng điểm ra dịch vụ AI bên ngoài; chỉ gửi tối đa 5–10 đầu sách có thật từ Postgres CSDL (+ tên môn nếu cần); giới hạn 20 câu/ngày/SV; timeout ≤ 10 giây; API key chỉ nằm ở backend.
- **Chi phí 0đ & Tiếng Việt (`NFR-05`, §9.5):** Giao diện tiếng Việt, giờ `Asia/Ho_Chi_Minh`, dùng Gemini bản miễn phí qua interface `LlmProvider` để đổi provider bằng biến môi trường.
- **Tuần tự chống conflict:** Chỉ làm việc trên nhánh con/PR vào `dev`; thành viên giai đoạn sau chỉ kéo `dev` sau khi thành viên giai đoạn trước đã merge xong luồng của mình.

## Review Focus
1. **Dữ liệu thiếu lộ trình / bảng điểm (`TM-02`, `TM-03`):** SV mới hoặc SV chưa có bản ghi `student_course_progress` phải nhận trạng thái rỗng an toàn (*"Chưa có lộ trình kỳ tới"*) thay vì lỗi 500 hoặc crash đồ thị.
2. **URL bản mềm không hợp lệ (`TM-01`):** `NV-06` gắn `softCopyUrl` phải chặn scheme nguy hiểm (`javascript:`, `data:`), chỉ chấp nhận `http://` hoặc `https://` (hoặc rỗng để xóa link).
3. **Vượt hạn mức / AI lỗi / câu hỏi ngoài phạm vi (`TM-04`):** Lỗi mạng, timeout > 10s hoặc hết quota Gemini không được làm sập API; vượt 20 câu/ngày phải trả 429/400 rõ ràng; câu hỏi ngoài thư viện trả đúng câu mẫu `BR-17`.
4. **Rò rỉ PII sang LLM (`TM-04`, `BR-18`):** Unit test phải kiểm tra payload gửi vào `LlmProvider` không chứa `fullName`, `studentCode`, `email`, hay điểm số của SV.
5. **Đọc nhãn tham khảo làm lệch FIFO (`TM-05`, `BR-19`):** Hàng chờ `NV-05` hiển thị nhãn *"Đang học môn liên quan kỳ này"* nhưng thứ tự `position` và `requestedAt` phải giữ nguyên 100% theo `BR-02`.

---

## Phân chia 3 thành viên tuần tự theo luồng (Zero-Conflict Handoff)

> **Nguyên tắc:** Xong trọn vẹn một luồng (merge xanh vào `dev`) → thành viên kế tiếp mới kéo `dev` về làm. Không xếp xen kẽ để tránh conflict file dùng chung (`schema.prisma`, `App.tsx`, `nav.ts`).

| Giai đoạn | Thành viên | Luồng phụ trách | Issues | Ước lượng | Lý do phân công |
|---|---|---|---|---|---|
| **GĐ2 – Luồng 1** | **`@longptse180728`** | Nền tảng dữ liệu GĐ2 + Gợi ý trước kỳ | `#24` → `#26` | **6–7h** | Quen cấu trúc Prisma/seed & cổng SV từ GĐ1 (`#1`–`#6`); hoàn tất schema + seed + API gợi ý làm nền cho cả nhóm. |
| **GĐ2 – Luồng 2** | **`@ethan2204`** | Đồ thị kiến thức & Chatbot AI | `#27` → `#28` | **9–13h** | Xử lý phần kỹ thuật phức tạp nhất (`Sigma.js + graphology` hiệu năng `< 2s`, `LlmProvider` + Gemini + Postgres FTS + chặn PII). |
| **GĐ2 – Luồng 3** | **`@khoatrandayyy`** | Bản mềm, Nhãn tham khảo & Kiểm chứng GĐ2 | `#25` → `#29` + Verify | **1.5–2.5h** | Nhiệm vụ `size:S` độc lập, logic rõ ràng (nút link ngoài `BR-14` & badge tham khảo trên `HistoryLookupPage` quen thuộc từ `#12`), ít rủi ro conflict nhất. |

**Đường găng tuần tự:** `#24 → #26` (`@longptse180728`) `→ #27 → #28` (`@ethan2204`) `→ #25 → #29` (`@khoatrandayyy`)

---

## Bản đồ file Giai đoạn 2

- **Prisma & Seed (`#24`):** `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/<ts>_smart_library_gd2/`, `apps/api/prisma/seed-gd2.ts`
- **Shared types (`#24`–`#29`):** `packages/shared/src/smart-library.ts`, `packages/shared/src/index.ts`
- **Backend (`#24`, `#26`):** `apps/api/src/curriculum/curriculum.module.ts`, `curriculum.service.ts`, `apps/api/src/recommendations/recommendations.module.ts`, `recommendations.service.ts`, `recommendations.controller.ts`
- **Backend (`#28`):** `apps/api/src/chat/llm.provider.ts`, `gemini-llm.provider.ts`, `chat.service.ts`, `chat.controller.ts`, `chat.module.ts`
- **Backend (`#25`, `#29`):** `apps/api/src/catalog/catalog.service.ts`, `catalog.controller.ts`, `apps/api/src/history-lookup/history-lookup.service.ts`
- **Frontend:** `apps/web/src/pages/student/StudentSearchPage.tsx` (`#25`), `apps/web/src/pages/staff/CatalogPage.tsx` (`#25`), `apps/web/src/components/student/NextTermBlock.tsx` (`#26`), `apps/web/src/pages/student/KnowledgeMapPage.tsx` (`#27`), `apps/web/src/pages/student/ChatPage.tsx` (`#28`), `apps/web/src/pages/staff/HistoryLookupPage.tsx` (`#29`)

---

### Task 1 (`#24`): `[GĐ2-DATA]` Schema & Seed dữ liệu nền Thư viện thông minh — `@longptse180728`

**Files:**
- Modify: `apps/api/prisma/schema.prisma`
- Create: `apps/api/prisma/seed-gd2.ts`
- Modify: `apps/api/prisma/seed.ts`
- Create: `packages/shared/src/smart-library.ts`
- Test: `apps/api/test/db/curriculum-seed.db-spec.ts`

**Interfaces:**
- Produces: bảng `courses`, `course_prerequisites`, `student_course_progress`, `course_materials`, `chat_daily_usage`, cột `titles.soft_copy_url` (nullable `TEXT`), `CurriculumService.getStudentGraphData(userId: string)`.

- [ ] **Step 1: Viết test DB hỏng** — kiểm tra sau seed có ≥ 30 môn học, có quan hệ tiên quyết, SV mẫu có đủ 4 trạng thái môn (`DA_HOC`, `DANG_HOC`, `KY_TOI`, `CHUA_HOC`), và một số đầu sách có `softCopyUrl`.
- [ ] **Step 2: Chạy test** — `pnpm --filter @dt06/api test:db -- curriculum-seed` → FAIL do chưa có bảng mới.
- [ ] **Step 3: Cập nhật `schema.prisma` & tạo migration** — thêm `softCopyUrl String? @map("soft_copy_url")`, enum `CourseProgressStatus`, `MaterialKind` (`CHINH`, `THAM_KHAO`), và 5 model mới; chạy `pnpm db:migrate:dev`.
- [ ] **Step 4: Viết `seed-gd2.ts` (idempotent)** — nạp ~30 môn CNTT/Toán (VD: Giải tích 1 → Giải tích 2, Xác suất TK → Học máy, CTDL & GT...), bảng điểm SV mẫu (`sv.a`/`sv.b`/`sv.c`, có môn < 6.5 để kích hoạt `BR-15`), liên kết môn–học liệu và `softCopyUrl` mẫu.
- [ ] **Step 5: Chạy toàn bộ test GĐ1 + test mới** — `pnpm lint && pnpm test && pnpm --filter @dt06/api test:db` xanh 100%, không vỡ MVP.
- [ ] **Step 6: Commit & push** nhánh `feature/gd2-data` → merge vào `dev`.

---

### Task 2 (`#26`): `[TM-02]` Gợi ý học liệu trước kỳ theo lộ trình & bảng điểm — `@longptse180728`

**Files:**
- Create: `apps/api/src/recommendations/recommendations.module.ts`, `recommendations.service.ts`, `recommendations.controller.ts`
- Create: `apps/web/src/components/student/NextTermBlock.tsx`
- Modify: `apps/web/src/pages/student/StudentSearchPage.tsx`
- Test: `apps/api/test/db/recommendations.db-spec.ts`, `apps/web/src/components/student/NextTermBlock.spec.tsx`

**Interfaces:**
- Consumes: `CurriculumService`, `RequestsService.titleStates`.
- Produces: `GET /recommendations/next-term` trả về `NextTermRecommendationGroup[]` (`course`, `items: { title, kind, reason, isReview, availableCopies, totalCopies, waitingCount, softCopyUrl }[]`).

- [ ] **Step 1: Viết test DB hỏng** — `recommendations.db-spec.ts`: (a) liệt kê học liệu môn `KY_TOI` với giáo trình `CHINH` đứng trước `THAM_KHAO`; (b) môn tiên quyết điểm `< 6.5` kèm `isReview: true` và lý do *"Nên ôn..."*; (c) loại bỏ đầu sách SV đang mượn hoặc đang chờ; (d) SV không có môn `KY_TOI` trả mảng rỗng.
- [ ] **Step 2: Chạy test** → FAIL.
- [ ] **Step 3: Triển khai `RecommendationsService` & `RecommendationsController`** (`@Roles(UserRole.SV)`).
- [ ] **Step 4: Triển khai UI `NextTermBlock.tsx`** gắn vào đầu trang `/student`: hiển thị khối *"Chuẩn bị cho kỳ tới"* (hoặc *"Chưa có lộ trình kỳ tới"*), kèm tag *"Nên ôn"*, tình trạng bản cứng và nút gửi yêu cầu trực tiếp.
- [ ] **Step 5: Chạy test & build** — `pnpm lint && pnpm test && pnpm --filter @dt06/api test:db && pnpm build` xanh.
- [ ] **Step 6: Merge vào `dev` & bàn giao cho `@ethan2204`**.

---

### Task 3 (`#27`): `[TM-03]` Bản đồ kiến thức tương tác (`Sigma.js + graphology`) — `@ethan2204`

**Files:**
- Modify: `apps/api/src/recommendations/recommendations.service.ts`, `recommendations.controller.ts`
- Create: `apps/web/src/pages/student/KnowledgeMapPage.tsx`
- Modify: `apps/web/src/App.tsx`, `apps/web/src/layouts/nav.ts`
- Test: `apps/api/test/recommendations-map.e2e-spec.ts`, `apps/web/src/pages/student/KnowledgeMapPage.spec.tsx`

**Interfaces:**
- Consumes: `CurriculumService` (`#24`).
- Produces: `GET /recommendations/knowledge-map` trả về `{ nodes: CourseNode[], edges: PrerequisiteEdge[], materialsByCourse: Record<string, MapMaterialItem[]> }` và route `/student/map`.

- [ ] **Step 1: Viết test API & UI hỏng** — kiểm tra màu node theo `BR-16` (xanh ≥ 6.5, đỏ < 6.5, cam kỳ tới, xanh dương đang học, xám chưa học), bấm node mở danh sách học liệu, chạy thử benchmark dữ liệu ~60 môn + ~200 học liệu `< 2s`.
- [ ] **Step 2: Chạy test** → FAIL.
- [ ] **Step 3: Cài `sigma` & `graphology` ở `apps/web`**, cài đặt endpoint `/recommendations/knowledge-map` và trang `KnowledgeMapPage.tsx` hỗ trợ thu phóng, kéo, tìm môn theo tên, bấm môn xem học liệu & chuyển sang mượn/xếp hàng.
- [ ] **Step 4: Chạy test & build** — `pnpm lint && pnpm test && pnpm build` xanh.
- [ ] **Step 5: Commit & PR vào `dev`**.

---

### Task 4 (`#28`): `[TM-04]` Chatbot gợi ý & tóm tắt học liệu (`LlmProvider`) — `@ethan2204`

**Files:**
- Create: `apps/api/src/chat/llm.provider.ts`, `gemini-llm.provider.ts`, `chat.service.ts`, `chat.controller.ts`, `chat.module.ts`
- Create: `apps/web/src/pages/student/ChatPage.tsx`
- Modify: `apps/web/src/App.tsx`, `apps/web/src/layouts/nav.ts`, `apps/api/src/app.module.ts`
- Test: `apps/api/src/chat/chat.service.spec.ts`, `apps/api/test/db/chat.db-spec.ts`, `apps/web/src/pages/student/ChatPage.spec.tsx`

**Interfaces:**
- Produces: `LLM_PROVIDER` token (`LlmProvider.ask(prompt, context): Promise<string>`), `POST /chat/ask` (`{ message }`) trả `{ answer, citations: { titleId, name }[], remainingToday }`.

- [ ] **Step 1: Viết test unit & DB hỏng** — (a) Postgres FTS chỉ gửi tối đa 5–10 học liệu thật sang `LlmProvider`; (b) payload gửi `LlmProvider` không chứa `fullName`, `studentCode`, `email`, hay điểm (`BR-18`); (c) không tìm thấy học liệu phù hợp → trả câu mẫu `BR-17` không gọi AI; (d) vượt 20 câu/ngày → từ chối; (e) `LlmProvider` timeout > 10s hoặc throw → trả thông báo thân thiện (`NFR-08`).
- [ ] **Step 2: Chạy test** → FAIL.
- [ ] **Step 3: Implement `LlmProvider`, `GeminiLlmProvider` (đọc `GEMINI_API_KEY` ở env backend, timeout `AbortSignal.timeout(10_000)`), `ChatService`, `ChatController`**.
- [ ] **Step 4: Implement `ChatPage.tsx`** (`/student/chat`) hiển thị câu trả lời kèm link `/student?q=...` tới từng học liệu được trích dẫn và bộ đếm lượt hỏi còn lại trong ngày.
- [ ] **Step 5: Chạy `pnpm lint && pnpm test && pnpm --filter @dt06/api test:db && pnpm build`** xanh.
- [ ] **Step 6: Merge vào `dev` & bàn giao cho `@khoatrandayyy`**.

---

### Task 5 (`#25`): `[TM-01]` Gợi ý bản mềm khi hết bản cứng (`BR-14`) — `@khoatrandayyy`

**Files:**
- Modify: `apps/api/src/catalog/catalog.service.ts`, `apps/api/src/catalog/catalog.controller.ts`
- Modify: `apps/web/src/pages/student/StudentSearchPage.tsx`, `apps/web/src/pages/staff/CatalogPage.tsx`
- Test: `apps/api/test/db/catalog-soft-copy.db-spec.ts`, `apps/web/src/pages/student/StudentSearchPage.spec.tsx`

**Interfaces:**
- Consumes: `titles.soft_copy_url` (`#24`).
- Produces: trường `softCopyUrl: string | null` trong `TitleSearchItem` và `PATCH /catalog/titles/:id/soft-copy` (`@Roles(UserRole.NV)`).

- [ ] **Step 1: Viết test API & UI hỏng** — (a) `CatalogService.search` trả kèm `softCopyUrl`; (b) NV cập nhật URL hợp lệ (`https://...`) thành công, URL sai định dạng (`javascript:...`) → 400; (c) trên UI SV, nút **"Đọc bản mềm"** (`target="_blank"`, `rel="noopener noreferrer"`) chỉ hiện khi `availableCopies === 0 && Boolean(softCopyUrl)` và vẫn giữ nút **"Xếp hàng chờ"** (`BR-14`).
- [ ] **Step 2: Chạy test** → FAIL.
- [ ] **Step 3: Cập nhật `CatalogService` + `CatalogController`** thêm `softCopyUrl` vào câu `SELECT` và endpoint `PATCH`.
- [ ] **Step 4: Cập nhật `StudentSearchPage.tsx` & `CatalogPage.tsx`** (thêm nút *"Đọc bản mềm"* bên cạnh *"Xếp hàng chờ"* và ô gắn/sửa link bản mềm ở màn hình danh mục NV).
- [ ] **Step 5: Chạy `pnpm lint && pnpm test && pnpm --filter @dt06/api test:db && pnpm build`** xanh.
- [ ] **Step 6: Commit & PR vào `dev`**.

---

### Task 6 (`#29`): `[TM-05]` Nhãn tham khảo cho NV trong hàng chờ & Kiểm chứng GĐ2 (`§10 Phần 2`) — `@khoatrandayyy`

**Files:**
- Modify: `apps/api/src/history-lookup/history-lookup.service.ts`
- Modify: `apps/web/src/pages/staff/HistoryLookupPage.tsx`
- Test: `apps/api/test/db/history-lookup.db-spec.ts`, `apps/web/src/pages/staff/HistoryLookupPage.spec.tsx`
- Update: `e2e/E2E-REPORT.md` (thêm phần kiểm chứng GĐ2 §10 Phần 2)

**Interfaces:**
- Consumes: `student_course_progress`, `course_materials` (`#24`).
- Produces: cờ `isStudyingRelatedCourse: boolean` trên `HistoryWaitlistItem` (`BR-19`).

- [ ] **Step 1: Viết test DB & UI hỏng** — trong `getTitleDetail`, SV ở hàng chờ đang có môn `DANG_HOC` liên kết với đầu sách đó → `isStudyingRelatedCourse: true`, **thứ tự `position` FIFO không đổi**; trên `HistoryLookupPage`, hiện thẻ `<Tag>` *"Đang học môn liên quan kỳ này"*.
- [ ] **Step 2: Chạy test** → FAIL.
- [ ] **Step 3: Cập nhật `HistoryLookupService.getTitleDetail`** thêm 1 truy vấn kiểm tra `student_course_progress (status = 'DANG_HOC')` JOIN `course_materials (titleId)` cho danh sách `waiting` và gắn `isStudyingRelatedCourse`.
- [ ] **Step 4: Cập nhật `HistoryLookupPage.tsx`** render `<Tag color="blue">Đang học môn liên quan kỳ này</Tag>`.
- [ ] **Step 5: Chạy full suite + kiểm chứng trực tiếp §10 Phần 2** (`TM-01`, `TM-02`, `TM-03`, `TM-04`) trên Chrome, cập nhật `e2e/E2E-REPORT.md`.
- [ ] **Step 6: Commit & PR cuối GĐ2 vào `dev`**.
