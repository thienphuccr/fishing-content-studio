# Kiến trúc Fishing Content Studio

```
Web (React + Vite)  --REST /api/v1 + JWT-->  NestJS API  -->  PostgreSQL 16
                                                      Prisma ORM
                                                      File storage: giai đoạn sau
```

## Apps

- `apps/web` — React 19, TypeScript, Tailwind CSS, TanStack Query, React Hook Form + Zod. 7 khu vực Phase 1: Dashboard, Ideas, Scripts, Calendar, Products, Analytics, Settings.
- `apps/api` — NestJS 11, JWT (`passport-jwt`) + bcrypt, ValidationPipe whitelist + `forbidNonWhitelisted`, prefix `api/v1`.
- `packages/shared` — types/enums dùng chung (không chứa demo data).
- `prisma/` — schema + migrations (Phase 1 đã khóa; không đổi schema khi chưa được duyệt).

Không dùng Metronic. Không dùng `useAppStore` / localStorage làm database nghiệp vụ. Không có endpoint `/workspace`.

## Auth

`POST /api/v1/auth/login` trả JWT payload `{ sub, email, role }` và user công khai `{ id, email, displayName, role }` — **không** có `passwordHash`.

Mọi route cá nhân cần `Authorization: Bearer`. `userId` luôn lấy từ JWT (`sub`), không tin `userId` client gửi (bị ValidationPipe loại). Record của user khác trả **404** (không 403) để không lộ sự tồn tại.

Seed admin bắt buộc `SEED_EMAIL` + `SEED_PASSWORD` trong `.env` (không có mật khẩu mặc định trong code). Seed không log mật khẩu.

Web lưu JWT trong `localStorage` (`fishing-content-studio:token`). Đây là cơ chế Phase 1 đã khóa: phù hợp app nội bộ SPA; rủi ro XSS nếu inject script. Không log token. Không tự chuyển httpOnly cookie trong Phase 1.

## Database

Local **PostgreSQL 16** (`localhost:5432`), database `fishing_content_studio`. Connection qua `DATABASE_URL`.

Phase 1 models (UUID, `userId` ownership): User, Idea, Script, ScriptScene, ContentPost, Product, ProductPost, PostAnalytics.

## Module API

| Module | REST |
| --- | --- |
| auth | `/api/v1/auth/login`, `/api/v1/auth/me` |
| users | `/api/v1/users/me` (cùng public user) |
| dashboard | `/api/v1/dashboard` |
| ideas | `/api/v1/ideas` |
| scripts + scenes | `/api/v1/scripts`, `/api/v1/scripts/:scriptId/scenes` |
| calendar | `/api/v1/calendar` |
| products | `/api/v1/products` |
| product-posts | `/api/v1/product-posts` |
| analytics | `/api/v1/analytics` |

Contract đầy đủ: [api.md](api.md).

## Frontend

Vite proxy `/api` → `http://localhost:3001` nên CORS ít khi dùng lúc `npm run dev`. Production: set `WEB_ORIGIN` đúng origin web (có thể nhiều origin, phân tách bằng dấu phẩy). `npm run tunnel` mở HTTPS ngrok vào Vite; CORS cũng chấp nhận origin `*.ngrok-free.app` / `*.ngrok.app`.

Ngày giờ lịch/analytics trên UI dùng **local calendar day** (không `toISOString().slice(0, 10)`). API lưu ISO UTC.

## Development API watch

`nest start --watch`: `deleteOutDir` tắt trong `nest-cli.json` để tránh xóa `dist` giữa lúc incremental TSC “0 errors” nhưng không emit lại → `Cannot find module dist/main`. Incremental cache vẫn nằm trong `dist` (`tsBuildInfoFile: ./dist/tsconfig.tsbuildinfo`).

## Chưa có (Phase 2+)

Đăng ký, đổi mật khẩu, cập nhật hồ sơ, AI, TikTok, FFmpeg/video, Studio/Production, file storage.
