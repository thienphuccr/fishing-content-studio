# Fishing Content Studio

Workspace nội dung TikTok nội bộ cho Fishing Lab. Monorepo **web (React + Vite)** + **API (NestJS)** + **Prisma / PostgreSQL**.

Phase 1: đăng nhập, dashboard, ideas, scripts/scenes, calendar, products, analytics, settings (chỉ xem hồ sơ).

## Setup

1. Cài [Node.js 20+](https://nodejs.org/) và **PostgreSQL 16**.
2. Copy biến môi trường:

```bash
copy .env.example .env
```

3. Điền `.env` (không commit file này):

| Biến | Ý nghĩa |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string |
| `JWT_SECRET` | Chuỗi ngẫu nhiên dài, bắt buộc |
| `JWT_EXPIRES_IN` | Ví dụ `7d` |
| `PORT` | Cổng API, mặc định `3001` |
| `WEB_ORIGIN` | Origin CORS của web. Nhiều origin: `http://localhost:5173,http://localhost:5174` |
| `NGROK_AUTHTOKEN` | Token ngrok để `npm run tunnel` (lấy từ dashboard ngrok, không commit) |
| `SEED_EMAIL` | Email admin khi seed |
| `SEED_PASSWORD` | Mật khẩu admin khi seed (không có mặc định trong code) |
| `SEED_NAME` | Tên hiển thị admin |

4. Tạo database nếu chưa có, rồi cài và seed:

```bash
npm install
npm run db:setup
```

`db:setup` chạy `prisma generate`, `prisma migrate deploy`, rồi `prisma db seed`. Seed **thất bại** nếu thiếu `SEED_EMAIL` hoặc `SEED_PASSWORD`.

Đăng nhập bằng đúng `SEED_EMAIL` / `SEED_PASSWORD` trong `.env` của máy bạn. Không ghi mật khẩu thật vào git hoặc tài liệu.

## PostgreSQL local

| | |
| --- | --- |
| Host | `localhost:5432` |
| Database | `fishing_content_studio` |
| User / password (Docker / `.env.example`) | `fishing` / `fishing` |
| GUI | pgAdmin 4 |

`docker-compose.yml` tạo cùng user/database nếu dùng Docker thay vì Postgres cài máy.

```bash
npx prisma migrate deploy
npx prisma studio
```

Không reset database và không chạy `migrate dev` trừ khi có yêu cầu thay schema (Phase 1 schema đã khóa).

## Chạy development

```bash
npm run dev
```

- Web: http://localhost:5173 (Vite có thể nhảy sang 5174 nếu 5173 bận; proxy `/api` vẫn trỏ API)
- API: http://localhost:3001/api/v1

Chạy riêng:

```bash
npm run dev:api
npm run dev:web
```

`npm run dev:api` dùng `nest start --watch`. Incremental cache nằm trong `apps/api/dist/tsconfig.tsbuildinfo` để lần start watch luôn emit lại `dist` — **không** cần `nest build` thủ công trước khi `dev`.

## Remote local (ngrok)

Mở app đang chạy trên máy này từ điện thoại / máy khác:

1. Tạo tài khoản miễn phí tại [dashboard.ngrok.com](https://dashboard.ngrok.com/signup) và copy authtoken.
2. Thêm vào `.env`: `NGROK_AUTHTOKEN="..."`.
3. Chạy một trong hai cách:

```bash
npm run dev
npm run tunnel
```

hoặc một lệnh:

```bash
npm run dev:remote
```

Tunnel trỏ vào Vite (`/api` vẫn proxy sang API). Terminal in URL `https://….ngrok-free.app`. Gói miễn phí hiện trang cảnh báo lần đầu — bấm **Visit Site**.

Không share URL công khai lâu: đây là workspace nội bộ, JWT vẫn đăng nhập được từ internet khi tunnel đang mở.

## Production build

```bash
npm run build
```

Build lần lượt `@fcs/shared`, `@fcs/api` (`nest build` → `apps/api/dist`), `@fcs/web` (`tsc -b` + `vite build` → `apps/web/dist`).

Chạy API đã build:

```bash
npm run start -w @fcs/api
```

Web tĩnh: serve `apps/web/dist` và proxy `/api` tới API, hoặc đặt `WEB_ORIGIN` đúng origin production.

## Scripts

| Lệnh | Việc |
| --- | --- |
| `npm run dev` | API watch + web Vite |
| `npm run dev:api` | Nest watch |
| `npm run dev:web` | Vite |
| `npm run tunnel` | Ngrok HTTPS trỏ vào Vite (cần `NGROK_AUTHTOKEN`) |
| `npm run dev:remote` | API + Vite + ngrok |
| `npm run build` | Production build cả monorepo |
| `npm run lint` | oxlint (web) + `tsc --noEmit` (api) |
| `npm run test` | Vitest web + api |
| `npm run db:setup` | generate + migrate deploy + seed |
| `npm run db:seed` | seed admin + dữ liệu mẫu **của tài khoản seed** |
| `npm run db:studio` | Prisma Studio |

## Frontend routes

| Path | Trang |
| --- | --- |
| `/login` | Đăng nhập |
| `/` | Dashboard |
| `/ideas` | Chủ đề |
| `/scripts` | Kịch bản |
| `/scripts/:id` | Scene của một kịch bản |
| `/calendar` | Lịch nội dung |
| `/products` | Sản phẩm + gắn bài đăng |
| `/analytics` | Snapshot phân tích |
| `/settings` | Hồ sơ (chỉ đọc từ `/auth/me`) |

JWT lưu `localStorage` key `fishing-content-studio:token`. Axios gửi `Authorization: Bearer`. 401 (trừ `/auth/login`) xóa token và chuyển `/login`.

Chi tiết API: [docs/api.md](docs/api.md). Kiến trúc: [docs/architecture.md](docs/architecture.md).

## Chưa hỗ trợ (cố ý, Phase 1)

- Đăng ký tài khoản
- Đổi mật khẩu / cập nhật hồ sơ
- AI generation
- TikTok API / đăng bài tự động
- FFmpeg / xử lý video
- Studio / Production
