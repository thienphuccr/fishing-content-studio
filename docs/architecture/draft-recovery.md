# Draft Recovery (Gemini Reliability)

## Mục đích

Khi Gemini trả **có nội dung** nhưng JSON parse hoặc draft pipeline thất bại, hệ thống lưu `DraftRecovery` để người dùng sửa JSON và chạy lại pipeline **không gọi Gemini**.

## Luồng

1. `POST /scripts/generate-draft` → `fetchDraftPayload` (1 lần Gemini, không retry).
2. Parse / pipeline lỗi → `DraftRecoveryService.create` (raw text + `workingJson` nếu có).
3. HTTP `400` kèm `recoveryId`, `stage`, `errorCode` (backward compatible: vẫn có `message`).
4. Studio: `/scripts/draft-recoveries/:id` — sửa JSON → validate → apply (tạo Script mới) hoặc discard.

## Apply atomic (concurrency)

Trong **một** `prisma.$transaction`:

1. `SELECT … FOR UPDATE` trên `DraftRecovery` (chỉ `PENDING` + đúng `userId`).
2. (Tuỳ chọn) `FOR UPDATE` trên `Script` khi `targetScriptId` + kiểm tra `targetScriptUpdatedAt`.
3. Tạo Script mới hoặc thay scenes (`script-ai-draft-persist`).
4. `updateMany` recovery `PENDING → RECOVERED` (`finalizeRecoveryRecovered`) — `count !== 1` → `ConflictException`.

Hai apply song song: transaction thứ hai chờ lock; sau commit của transaction đầu, lock/query PENDING thất bại → **409 Conflict**, không tạo Script thứ hai.

## Không lưu recovery

- Lỗi mạng, timeout, thiếu key trước khi có response body.
- Lỗi persist recovery: log warn, client chỉ thấy lỗi gốc.

## API

| Method | Path | Mô tả |
|--------|------|--------|
| GET | `/draft-recoveries` | Pending của user |
| GET | `/draft-recoveries/:id` | Chi tiết (+ raw khi cần) |
| PATCH | `/draft-recoveries/:id` | Cập nhật raw / workingJson |
| POST | `/draft-recoveries/:id/validate` | Pipeline hiện tại, không LLM |
| POST | `/draft-recoveries/:id/apply` | `{ confirm: true }` — validate rồi persist |
| POST | `/draft-recoveries/:id/discard` | DISCARDED |

## Phiên bản pipeline

`pipelineVersion` trên record phải khớp `DRAFT_RECOVERY_PIPELINE_VERSION`. Thay đổi plan/validator breaking → tăng version và xử lý record cũ.

## Ownership

Mọi truy vấn filter `userId` từ JWT.

## Migration

`20261123150000_draft_recovery` — bảng `DraftRecovery`, enum `DraftRecoveryStatus`.

## PostgreSQL integration (concurrency)

Unit test `draft-recovery-apply.spec.ts` mock transaction; **không** chứng minh `FOR UPDATE` trên Postgres thật.

File `draft-recovery-concurrency.integration.spec.ts`:

| Guard | Hành vi |
|-------|---------|
| Thiếu `DATABASE_URL_TEST` | **Skip** toàn suite |
| `DATABASE_URL_TEST` = `DATABASE_URL` | **Skip** (không chạy trên dev DB) |
| Kết nối | Chỉ `datasources.db.url` = `DATABASE_URL_TEST` — không fallback |
| Migration/reset | Test **không** gọi migrate/reset/prisma db push |
| Dữ liệu | User email `fcs-recovery-pg-*@integration.test`, xóa sau suite |

**Chuẩn bị DB test (một lần, ngoài harness):**

1. Tạo database riêng, ví dụ `fishing_content_studio_test`.
2. `DATABASE_URL=...test... npx prisma migrate deploy` (từ repo root).
3. Set `DATABASE_URL_TEST` trỏ DB test — **khác** `DATABASE_URL` dev.

**Chạy** (từ `apps/api`):

```bash
set DATABASE_URL_TEST=postgresql://USER:PASS@localhost:5432/fishing_content_studio_test?schema=public
npx vitest run test/draft-recovery-concurrency.integration.spec.ts
```

**Assertion:** hai apply song song (một success, một `ConflictException`), đúng một Script, recovery `RECOVERED` + `appliedScriptId`; `FAKE_LLM_FAIL=persist` trong apply → rollback, recovery vẫn `PENDING`, không Script mồ côi.

Khi không set `DATABASE_URL_TEST` hoặc trùng dev URL, `npm test` vẫn an toàn (skip).

Mở rộng tương lai: apply vào `targetScriptId` khi script đã đổi → 409.