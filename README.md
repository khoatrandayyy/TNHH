# [DT-06] Mượn và xếp hàng chờ học liệu

Hệ thống web giúp **sinh viên** tìm học liệu, gửi yêu cầu mượn và tự xếp hàng chờ khi hết bản; giúp **nhân viên thư viện** giữ đúng bản sao, bàn giao, nhận trả và chuyển lượt cho người kế tiếp **đúng thứ tự (FIFO)**.

- Yêu cầu nghiệp vụ: [docs/srs.md](docs/srs.md)
- Công nghệ đã chốt: [docs/cong-nghe.md](docs/cong-nghe.md)
- Thiết kế & kế hoạch: [docs/superpowers/specs](docs/superpowers/specs) · [docs/superpowers/plans](docs/superpowers/plans)
- Giao diện – nguồn chuẩn: [docs/design/ui-ux-constraints.md](docs/design/ui-ux-constraints.md) (áp dụng cho mọi màn, kể cả GĐ2); token ở `apps/web/src/theme`; hướng dẫn cho người và công cụ AI: [AGENTS.md](AGENTS.md); wireframe cũ để tham khảo: [docs/design/wireframes.html](docs/design/wireframes.html)
- Bảng công việc: [GitHub Project](https://github.com/users/khoatrandayyy/projects/6)

---

## 1. Công nghệ

| Lớp | Công nghệ |
|---|---|
| Frontend | React 19 + Vite 7 + TypeScript, Ant Design 5 (tiếng Việt), react-router 7, dayjs (giờ `Asia/Ho_Chi_Minh`) |
| Backend | NestJS 11 (REST), Prisma 6, `@nestjs/schedule` |
| CSDL / Đăng nhập / Realtime | Supabase (Postgres + Auth + Realtime), **2 dự án**: chính + dự phòng |
| Tìm kiếm tiếng Việt | Postgres `unaccent` + `pg_trgm` |
| Email | Mailpit (hộp thư giả lập, chạy bằng Docker) |
| Kiểm thử | Jest + Supertest (API), Vitest + Testing Library (web) |

Nguyên tắc: **chỉ NestJS ghi dữ liệu nghiệp vụ**. Frontend chỉ dùng Supabase để đăng nhập (và nghe Realtime bảng `notifications`). Mọi bảng đều bật RLS nên khóa public của Supabase không đọc/ghi được dữ liệu.

## 2. Cấu trúc monorepo

```
.
├── apps/
│   ├── api/                 NestJS
│   │   ├── prisma/          schema.prisma, migrations/, seed.ts
│   │   ├── scripts/         prisma-env.mjs (nạp .env gốc rồi gọi Prisma)
│   │   ├── src/             auth/, users/, health/, mail/, notifications/, prisma/, common/
│   │   └── test/            test e2e (Supertest)
│   └── web/                 React + Vite
│       └── src/             auth/, pages/, layouts/, lib/
├── packages/
│   └── shared/              enum trạng thái, hằng số nghiệp vụ, mã bản sao, kiểu dùng chung
├── docs/                    SRS, công nghệ, spec, plan
├── docker-compose.yml       Mailpit
├── .env.example             mẫu biến môi trường – Supabase CHÍNH
└── .env.backup.example      mẫu biến môi trường – Supabase DỰ PHÒNG
```

## 3. Yêu cầu cài đặt

| Phần mềm | Phiên bản | Ghi chú |
|---|---|---|
| Node.js | **≥ 22** (nhóm dùng 24.x) | `node -v` |
| pnpm | **12.21** | `npm i -g pnpm@12.21.0` hoặc `corepack enable` |
| Docker Desktop | ≥ 4 (Docker Engine 28) | chỉ để chạy Mailpit |
| Git | ≥ 2.40 | |

> Ổ đĩa cài dự án nên trống **≥ 3 GB** (lần cài đầu tải ~500 MB gói vào kho của pnpm).

## 4. Lấy thông tin 2 dự án Supabase

Nhóm dùng 2 dự án Supabase (gói miễn phí): **chính** cho phát triển và demo, **dự phòng** khi dự án chính gặp sự cố. Xin trưởng nhóm quyền vào cả hai dự án, rồi với **mỗi** dự án lấy:

| Thông tin | Vị trí trên Supabase Dashboard |
|---|---|
| `SUPABASE_URL`, `VITE_SUPABASE_URL` | `https://<project-ref>.supabase.co` (Project Settings → General → Project ID) |
| `VITE_SUPABASE_ANON_KEY` | Project Settings → **API Keys** → *Publishable key* (`sb_publishable_…`) |
| `SUPABASE_SERVICE_ROLE_KEY` | Project Settings → **API Keys** → *Secret keys* (`sb_secret_…`). **Bí mật – chỉ để trong `.env`** |
| `SUPABASE_JWT_SECRET` | Project Settings → **JWT Keys**. Nếu khóa *Current* là **ECC (P-256)** hoặc RSA → **để trống**. Chỉ điền khi *Current* là *Legacy HS256 (Shared Secret)* |
| `DATABASE_URL`, `DIRECT_URL` | Nút **Connect** ở đầu trang → thẻ **ORMs** → **Prisma** |

### Tạo file `.env` và `.env.backup`

```powershell
Copy-Item .env.example .env
Copy-Item .env.backup.example .env.backup
```

Điền thông tin dự án chính vào `.env`, dự án dự phòng vào `.env.backup`. **Không bao giờ** điền giá trị thật vào file `*.example` (các file này được commit lên GitHub).

| Biến | Ý nghĩa |
|---|---|
| `NODE_ENV` | `development` khi chạy máy cá nhân/demo |
| `TZ` | Múi giờ tiến trình API – giữ `Asia/Ho_Chi_Minh` |
| `API_PORT` | Cổng API (mặc định `3000`) |
| `WEB_ORIGIN` | Địa chỉ web được phép gọi API (CORS), mặc định `http://localhost:5173` |
| `SUPABASE_URL` | Địa chỉ dự án Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Khóa bí mật: dùng cho script seed và cho API khi Quản trị viên tạo / khoá tài khoản |
| `SUPABASE_JWT_SECRET` | Chỉ cho dự án còn dùng khóa HS256 kiểu cũ (xem bảng trên) |
| `DATABASE_URL` | Kết nối Postgres qua *transaction pooler* (cổng **6543**) cho ứng dụng. **Bắt buộc** có `?pgbouncer=true&connection_limit=5` ở cuối |
| `DIRECT_URL` | Kết nối qua *session pooler* (cổng **5432**) cho migrate |
| `SMTP_HOST`, `SMTP_PORT` | Mailpit: `localhost`, `1025` |
| `SMTP_USER`, `SMTP_PASS`, `SMTP_SECURE` | Để trống khi dùng Mailpit. Gửi thư thật (VD Gmail): `smtp.gmail.com`, cổng `465`, Gmail + App Password, `MAIL_FROM` dùng chính Gmail đó |
| `MAIL_FROM` | Tên/địa chỉ người gửi email |
| `WEB_URL` | Địa chỉ web dùng trong link đặt mật khẩu, mặc định `http://localhost:5173` |
| `SEED_DEFAULT_PASSWORD` | Mật khẩu chung của các tài khoản mẫu (tối thiểu 6 ký tự, cả nhóm dùng chung một giá trị) |
| `SEED_BENCHMARK` | `1` = sinh thêm ~10.000 bản sao khi seed |
| `LLM_PROVIDER` | Nhà cung cấp AI của trợ lý, hiện chỉ có `gemini` |
| `GEMINI_API_KEY` | Khóa Gemini, chỉ API đọc. **Bí mật – chỉ để trong `.env`**; để trống được |
| `GEMINI_MODEL` | Model Gemini, mặc định `gemini-3.5-flash-lite` |
| `VITE_API_URL` | Địa chỉ API cho web: `http://localhost:3000` |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Dùng ở trình duyệt để đăng nhập (công khai, được RLS bảo vệ) |

> Mật khẩu DB có ký tự đặc biệt phải mã hóa trong URL: `@`→`%40`, `&`→`%26`, `$`→`%24`, `!`→`%21`, `#`→`%23`, `/`→`%2F`, `:`→`%3A`.

## 5. Chạy dự án (theo thứ tự)

```powershell
pnpm install                 # 1. cài thư viện (tự build packages/shared và sinh Prisma Client)
docker compose up -d         # 2. bật Mailpit
pnpm db:migrate              # 3a. tạo bảng trên Supabase CHÍNH
pnpm db:migrate:backup       # 3b. tạo bảng trên Supabase DỰ PHÒNG (cần .env.backup)
pnpm db:seed                 # 4a. dữ liệu mẫu (tài khoản, cấu hình, "Giải tích 1/2")
pnpm db:seed:backup          # 4b. dữ liệu mẫu cho dự án dự phòng
pnpm dev                     # 5. chạy API + web
```

- Seed **chạy lại nhiều lần không bị trùng** (cập nhật lại mật khẩu tài khoản mẫu, không ghi đè cấu hình đã chỉnh).
- Kiểm thử hiệu năng NFR-04: `pnpm db:seed:benchmark` (thêm 2.000 đầu sách × 5 bản = 10.000 bản sao, ~30 giây).

| Địa chỉ | Nội dung |
|---|---|
| http://localhost:5173 | Web (tự chuyển tới trang đăng nhập) |
| http://localhost:5173/status | Tình trạng API / CSDL / giờ Việt Nam |
| http://localhost:3000/health | API health check |
| http://localhost:8025 | Mailpit – xem mọi email hệ thống gửi |

Nạp khung chương trình theo ngành (SE, SS) từ hai file CSV đặt ngoài git, sau khi đã chạy `pnpm db:migrate`. Mặc định chỉ chạy thử; thêm `--apply` mới ghi:

```powershell
pnpm --filter @dt06/api db:import-curriculum --se <đường dẫn SE.csv> --ss <đường dẫn SS.csv>
```

Cột CSV: `stt,ma_mon,ten_mon,ky,mon_to_hop,tien_quyet,tuong_duong` (kỳ 0 = kỳ dự bị; tiên quyết dạng `MA(>=4)` hoặc `MA(dat)`, cách nhau bằng `;`). Gán ngành và kỳ hiện tại cho sinh viên ở trang Quản trị (`/admin/users`).

Sau khi nhập khung, **chạy lại `pnpm db:seed`**: sách demo của trợ lý được gắn vào môn theo mã môn, môn chưa có thì seed bỏ qua và in ra.

### Trợ lý học liệu

Sinh viên mở bong bóng chat ở góc dưới bên phải (mục 6.5 trong [SRS](docs/srs.md)). Trợ lý đề xuất mỗi môn kỳ tới một giáo trình chính, tóm tắt sách, báo số bản còn và đặt sách ngay. Phần lớn thao tác không dùng AI; AI chỉ được gọi khi không hiểu câu gõ tự do hoặc viết tóm tắt lần đầu cho cuốn chưa có (mỗi SV 20 lượt/ngày). Chưa có `GEMINI_API_KEY` thì các nút và tóm tắt đã lưu vẫn dùng được, còn hai việc cần AI sẽ báo lỗi và không trừ lượt.

Thử gửi email (chỉ nhân viên đã đăng nhập): `Invoke-RestMethod -Method Post http://localhost:3000/dev/mail/test -Headers @{ Authorization = "Bearer <access_token của NV>" }` rồi mở Mailpit.

Các lệnh khác:

| Lệnh | Việc |
|---|---|
| `pnpm lint` / `pnpm build` / `pnpm test` | Kiểm tra toàn bộ repo (chạy trước khi merge) |
| `pnpm dev:backup` | Chạy API + web với **dự án dự phòng** (`.env.backup`) |
| `pnpm db:studio` | Mở Prisma Studio xem/sửa dữ liệu |
| `pnpm db:migrate:dev` | Tạo migration mới sau khi sửa `schema.prisma` (chỉ người đổi schema) |

### Đổi sang dự án dự phòng khi demo
Dừng `pnpm dev` (Ctrl+C) → chạy `pnpm dev:backup` → đăng nhập lại. Không cần sửa file nào.

## 6. Tài khoản mẫu

| Vai trò | Email | Mã SV | Mật khẩu |
|---|---|---|---|
| Sinh viên A | `sv.a@dt06.test` | SE180001 | giá trị `SEED_DEFAULT_PASSWORD` |
| Sinh viên B | `sv.b@dt06.test` | SS180002 | 〃 |
| Sinh viên C | `sv.c@dt06.test` | SS180003 | 〃 |
| Sinh viên D | `sv.d@dt06.test` | SE180004 | 〃 |
| Nhân viên thư viện | `nv.1@dt06.test` | – | 〃 |
| Quản trị viên | `admin@dt06.test` | – | 〃 |

Demo trợ lý học liệu (cần đã nhập khung rồi chạy seed): `sv.a` là SV ngành SE đang ở **kỳ 2** (kỳ tới: CSD201, DBI202, JPD113), `sv.c` là SV ngành SS đang ở **kỳ 3** (kỳ tới: CCO201, CHN113, MPL201). Seed chỉ gán ngành / kỳ khi tài khoản chưa có kỳ, và thêm bảng điểm **giả** cho hai tài khoản này.

SV đăng nhập vào `/student`, NV vào `/staff`, Quản trị viên vào `/admin`. Không có trang đăng ký. Vai trò lấy từ bảng `users` (không lấy từ token).

### Tài khoản và link đặt mật khẩu

Quản trị viên tạo tài khoản ở `/admin/users`; người dùng đặt mật khẩu qua link gửi email, quên thì chọn "Quên mật khẩu?" ở trang đăng nhập.

- Mỗi dự án Supabase cần thêm `<WEB_URL>/set-password` vào **Authentication → URL Configuration → Redirect URLs**, nếu không link sẽ đưa về địa chỉ mặc định của dự án.
- Thư đi vào Mailpit (http://localhost:8025) cho đến khi cấu hình SMTP thật qua `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`.
- Nhập CSV (UTF-8, tối đa 500 dòng), `vai_tro` là `SV` hoặc `NV`, `nganh` là mã ngành hoặc để trống. Có thể thêm cột cuối `ky_hien_tai` (0–9, chỉ cho SV có ngành):
  ```csv
  email,ho_ten,vai_tro,ma_sv,nganh,ky_hien_tai
  sv.moi@dt06.test,Nguyễn Văn Mới,SV,SV101,SE,2
  nv.moi@dt06.test,Trần Thị Thư,NV,,,
  ```
- Nếu ghi hồ sơ lỗi giữa chừng, có thể còn lại tài khoản trong Supabase Auth mà không có dòng trong `users`; khi đó email bị báo đã tồn tại. Xoá tài khoản đó ở **Authentication → Users** rồi nhập lại.

## 7. Chế độ demo (NFR-06)

Hạn giữ / hạn mượn / mốc nhắc nằm trong bảng `system_configs`. Bật chế độ demo để các hạn tính bằng **phút** (giữ 5 phút, mượn 10 phút, nhắc trước 1–2 phút):

- Cách 1: `pnpm db:studio` → bảng `SystemConfig` → dòng `demoMode` → đổi `value` thành `true` → *Save*.
- Cách 2: Supabase Dashboard → **SQL Editor**:
  ```sql
  UPDATE system_configs SET value = 'true'::jsonb WHERE key = 'demoMode';   -- bật
  UPDATE system_configs SET value = 'false'::jsonb WHERE key = 'demoMode';  -- tắt
  ```

Các tham số khác (`demoHoldDurationMinutes`, `maxWaitingRequests`, …) sửa cùng cách. Mặc định xem `packages/shared/src/config.ts`.

## 7b. Deploy web lên Vercel

`vercel.json` ở gốc repo build `packages/shared` rồi `apps/web`, lấy kết quả ở `apps/web/dist` và chuyển mọi đường dẫn về `index.html` (để F5 ở `/student/...` không bị 404). Chỉ web chạy trên Vercel; API NestJS cần chạy ở nơi khác (VD Render, Railway) hoặc máy demo.

Trên Vercel → Project → Settings:
- **Root Directory** để trống (gốc repo), Framework Preset: Other.
- **Environment Variables:** `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_API_URL` (địa chỉ API đã deploy, không có `/` ở cuối).
- Phía API: đặt `WEB_ORIGIN` = địa chỉ Vercel (CORS) và `WEB_URL` = địa chỉ Vercel (link đặt mật khẩu); thêm `<địa chỉ Vercel>/set-password` vào Supabase → Authentication → URL Configuration → Redirect URLs.

## 8. Quy trình Git của nhóm

- `main`: bản ổn định để demo. `dev`: nhánh tích hợp. **Không commit trực tiếp** lên hai nhánh này, **không force push**.
- Mỗi việc một nhánh từ `dev`: `feature/<mã-issue>` (VD `feature/sv-01`), `fix/<…>`, `docs/<…>`.
  ```powershell
  git checkout dev; git pull
  git checkout -b feature/sv-01
  ```
- Commit nhỏ, tiếng Anh, theo [Conventional Commits](https://www.conventionalcommits.org): `feat(api): …`, `fix(web): …`, `docs: …`, `chore: …`, `test: …`.
- Xong việc:
  ```powershell
  git pull origin dev            # tự xử lý conflict, giữ đúng logic cả hai phía
  pnpm lint; pnpm build; pnpm test
  git push -u origin feature/sv-01
  git checkout dev; git pull
  git merge --no-ff feature/sv-01
  git push origin dev
  git branch -d feature/sv-01; git push origin --delete feature/sv-01
  ```
- Cuối mỗi giai đoạn (#18) trưởng nhóm merge `dev` → `main` bằng `--no-ff`.
- Đổi `schema.prisma` → tạo migration bằng `pnpm db:migrate:dev`, commit cả thư mục `migrations/`; người khác chỉ cần `pnpm db:migrate` (+ `:backup`).
- Code nghiệp vụ gửi thông báo **qua `NOTIFICATIONS_PORT`** (`apps/api/src/notifications`), không gọi thẳng email/Realtime.
- Endpoint chỉ cho NV: thêm `@Roles('NV')` (Quản trị viên: `@Roles('AD')`). Dữ liệu của SV: gọi `assertSelfOrStaff(user, id)`. Route không cần đăng nhập: `@Public()`.

## 9. Lỗi thường gặp

| Hiện tượng | Cách xử lý |
|---|---|
| `prepared statement "s0" already exists` | `DATABASE_URL` thiếu `?pgbouncer=true&connection_limit=5` |
| `P1000 Authentication failed` / URL không hợp lệ | Sai mật khẩu DB hoặc chưa mã hóa ký tự đặc biệt (mục 4) |
| `P1001 Can't reach database server` | Dự án Supabase bị **tạm dừng** do lâu không dùng → vào Dashboard bấm *Restore*; kiểm tra mạng |
| `[prisma-env] Không tìm thấy …/.env` | Chưa tạo `.env` / `.env.backup` từ file `.example` |
| `ERR_PNPM_IGNORED_BUILDS` | Dùng đúng pnpm 12.21; danh sách gói được build nằm ở `allowBuilds` trong `pnpm-workspace.yaml` |
| `There is not enough space on the disk` | Giải phóng ổ đĩa (≥ 3 GB) rồi `pnpm install` lại |
| Đăng nhập báo "Tài khoản chưa có hồ sơ trong hệ thống" | Chưa chạy `pnpm db:seed` cho đúng dự án đang dùng |
| Mọi API trả 401 dù đã đăng nhập | Web và API đang dùng **khác dự án** Supabase (VD web chạy `.env`, API chạy `.env.backup`) → chạy lại cùng một lệnh `pnpm dev` hoặc `pnpm dev:backup`; hoặc điền nhầm `SUPABASE_JWT_SECRET` cho dự án dùng ECC → để trống |
| Web báo "Chưa cấu hình Supabase" | Thiếu `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` trong `.env` → khởi động lại `pnpm dev` |
| `Port 5173 is already in use` / `EADDRINUSE :3000` | Còn tiến trình cũ. `Get-NetTCPConnection -LocalPort 5173,3000 -State Listen` để xem PID rồi `Stop-Process -Id <PID>` |
| `docker compose up -d` báo `open //./pipe/dockerDesktopLinuxEngine` | Docker Desktop chưa chạy → mở Docker Desktop, đợi biểu tượng báo *Engine running* rồi chạy lại |
| `Conflict. The container name "/dt06-mailpit" is already in use` | Container cũ tạo trước khi cố định tên project → `docker rm -f dt06-mailpit` rồi `docker compose up -d` |
| Không thấy email trong Mailpit | `docker compose up -d`; kiểm tra http://localhost:8025 và `SMTP_PORT=1025` |
| Seed báo lỗi password | `SEED_DEFAULT_PASSWORD` phải ≥ 6 ký tự |
