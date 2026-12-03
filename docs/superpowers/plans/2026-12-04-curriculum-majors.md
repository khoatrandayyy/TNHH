# Nạp khung chương trình theo ngành – kế hoạch thực hiện

**Mục tiêu:** đưa khung chương trình SE, SS vào database và lọc bản đồ kiến thức theo ngành của sinh viên.

**Kiến trúc:** migration chỉ thêm (bảng `majors`, `curriculum_courses`, cột `users.major_id`, `course_prerequisites.min_score` / `alternative_group`); module nhập CSV thuần trong `apps/api/prisma/curriculum/` (đọc CSV → kế hoạch → ghi), lệnh `pnpm --filter @dt06/api db:import-curriculum` mặc định chạy thử; `RecommendationsService.knowledgeMap` lọc môn theo ngành.

**Công nghệ:** NestJS 11, Prisma 6.19, Postgres (Supabase), React 19 + Sigma.js.

**Thiết kế:** `docs/superpowers/specs/2026-12-04-curriculum-majors-design.md`

## Ràng buộc chung
- Chỉ thêm, không sửa/xoá cột hay dữ liệu cũ; 30 môn mẫu giữ nguyên.
- Bảng mới bật RLS như các bảng GĐ2.
- CSV nằm ngoài git; script không ghi gì nếu thiếu `--apply`.
- Chỉ ghi vào Supabase thật khi người phụ trách đồng ý.

---

### Task 1: Schema và migration
**Files:** `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/20261204000000_curriculum_majors/migration.sql`, `apps/api/test/db/db-helpers.ts`, `apps/api/test/db/smart-library-schema.db-spec.ts`
- [ ] Thêm model `Major`, `CurriculumCourse`; `User.majorId`; `CoursePrerequisite.minScore`, `alternativeGroup`.
- [ ] Viết migration SQL tay, bật RLS cho `majors`, `curriculum_courses`.
- [ ] `resetDb` truncate thêm hai bảng mới.
- [ ] Test CSDL: lưu ngành, khung, gán ngành cho SV, tiên quyết có điểm tối thiểu.
- [ ] Kiểm tra `prisma migrate diff` giữa CSDL test và schema rỗng.

### Task 2: Nhập khung chương trình
**Files:** `apps/api/prisma/curriculum/import.ts`, `apps/api/prisma/import-curriculum.ts`, `apps/api/test/curriculum-import.spec.ts`, `apps/api/test/db/curriculum-import.db-spec.ts`, `apps/api/package.json`, `apps/api/tsconfig.json`
- [ ] `parseCurriculumCsv(text)`: đọc CSV có ngoặc kép; tách tiên quyết `MA(>=4)` → 4, `(dat)` → null.
- [ ] `buildImportPlan(majors)`: gộp môn chung, bỏ mã ngoài khung (in danh sách), nhóm thay thế MAS291.
- [ ] `applyImportPlan(prisma, plan, {apply})`: đếm thêm/sửa; chỉ ghi khi `apply`, trong một transaction; chạy lại không tạo trùng.
- [ ] Lệnh CLI nạp env như `prisma-env.mjs`, nhận `--se <csv> --ss <csv> [--apply]`.
- [ ] Test đơn vị cho parser, test CSDL cho chạy thử / ghi / chạy lại.

### Task 3: Lọc bản đồ theo ngành
**Files:** `packages/shared/src/smart-library.ts`, `apps/api/src/recommendations/recommendations.service.ts`, `apps/api/test/db/recommendations-map.db-spec.ts`, `apps/web/src/pages/student/knowledge-map-graph.ts`, `KnowledgeMapPage.tsx`, các spec web
- [ ] `CourseNode.semester` (kỳ trong khung, null nếu không thuộc khung), `KnowledgeMap.major`.
- [ ] SV có ngành: môn trong khung ngành + môn có tiến độ. SV chưa có ngành: bỏ môn chỉ thuộc khung. Cạnh chỉ giữa các môn hiển thị.
- [ ] Web: môn ngoài lộ trình nhưng có trong khung xếp cột theo kỳ khung ("Khung · Kỳ dự bị", "Khung · Kỳ 3").
- [ ] Đồng bộ dự phòng: bỏ `majorId` khi chép `users` (bảng ngành không được đồng bộ).

### Task 4: Kiểm tra và gộp
- [ ] `pnpm lint`, `pnpm test`, `pnpm --filter @dt06/api test:db`, `pnpm build`.
- [ ] Gộp `--no-ff` vào dev, đẩy dev, xoá nhánh.
- [ ] Chạy thử nhập trên Supabase thật (chỉ đọc), báo kết quả, hỏi trước khi migrate và `--apply`.
