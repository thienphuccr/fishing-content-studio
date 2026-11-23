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