# Hướng dẫn cho người và công cụ AI khi code dự án DT-06

Đọc file này trước khi sửa code. Áp dụng cho mọi thành viên và mọi công cụ (Claude Code, Codex, Cursor, Copilot…).

> Dùng Claude Code: `CLAUDE.md` nằm trong `.gitignore` (mỗi người tự giữ), nên thêm dòng `@AGENTS.md` vào `CLAUDE.md` của bạn để Claude tự nạp file này.

## Giao diện (bắt buộc)

Mọi thay đổi trong `apps/web` phải tuân **[docs/design/ui-ux-constraints.md](docs/design/ui-ux-constraints.md)**. Đọc **mục 0 – Phạm vi áp dụng** trước.

- **Màu, cỡ chữ, bo góc, thời lượng chuyển động** lấy từ `apps/web/src/theme/tokens.ts`. Không viết mã màu trực tiếp trong component. Màu chỉ được nằm trong bảng mục 2 của file ràng buộc.
- **Dùng thành phần chung** trong `apps/web/src/components` thay vì tự dựng lại:
  - `StatusTag`: nhãn trạng thái, luôn có icon kèm chữ.
  - `ConfirmSheet`: hộp xác nhận; trên điện thoại là bảng trượt từ đáy.
  - `ErrorBanner`: dải lỗi kèm nút "Thử lại".
  - `ListSkeleton`: khung xương khi đang tải.
  - `EmptyState`: trạng thái rỗng.
  - `PageHeader`: tiêu đề trang.
  - `AnimatedList` / `AnimatedItem` / `animatedTableComponents`: danh sách có chuyển động.
  - Lớp CSS `btn-navy`, `btn-danger`, `btn-danger-soft`, `seg-tabs`, `num`.
- **Mỗi khung nhìn chỉ một nút cam** (`Button type="primary"`, chữ navy). Nút trên từng dòng của danh sách dùng nút navy hoặc nút ghost.
- **Phông duy nhất là Be Vietnam Pro.** Chuyển động không quá 300ms, chỉ dùng `transform`/`opacity`, và phải tắt khi bật giảm chuyển động.
- **Màn chưa có bản Stitch** thì dựng theo mẫu của màn gần nhất (bảng mục 10 của file ràng buộc; ảnh tham chiếu ở `docs/design/stitch/`).
- **Nội dung và luồng theo SRS và plan**: [docs/srs.md](docs/srs.md), `docs/superpowers/plans/`.
  - Chỉ được sửa UX và giao diện.
  - **Không tự sửa hay bịa thêm** chức năng, bước, trường, dữ liệu hay câu chữ nghiệp vụ, kể cả khi thấy luồng có thiếu sót.
  - Thấy thiếu sót thì ghi vào `docs/design/ui-ux-followups.md` để nhóm quyết.
- Trước khi mở PR, đi hết danh sách kiểm ở **mục 11** của file ràng buộc (mẫu PR đã có sẵn danh sách này).

## Lệnh

Chạy từ thư mục gốc repo:

- `pnpm --filter @dt06/web test`: chạy test giao diện (Vitest + Testing Library).
- `pnpm --filter @dt06/web lint`: chạy lint.
- `pnpm --filter @dt06/web build`: chạy kiểm tra kiểu và build.
- `pnpm dev`: chạy API và web cùng lúc (web ở `http://localhost:5173`).

Test bắt theo chữ hiển thị. Đổi câu chữ nghiệp vụ là đổi hành vi: phải có căn cứ trong SRS hoặc plan.
