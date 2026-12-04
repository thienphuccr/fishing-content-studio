# Production QA — UX automation + UAT

## Trạng thái: **UAT READY**

## Automation

| Tính năng | Hành vi |
|-----------|---------|
| Preflight | Invalidate/refetch khi script đổi |
| Production Lock | `APPROVED` → API `ensureProductionLock` + client sync |
| Copy ChatGPT | `GET production-pack` server trước; fallback nháp |
| Image QA | Upload/gán ảnh → debounce batch; Lab #1–11 / DRAFT không auto |
| PASS | `userApproval=APPROVED` khi status PASS |
| UI | Card thu gọn; *Nâng cao* cho thủ công |

## Test (đã chạy)

- Vitest QA shared + api vision/config + `production-qa-prefs.test`
- Build web + api

Gemini thật: cần bật consent + 1 upload trên Lab #12.

## UAT

Xem [production-qa-uat.md](./production-qa-uat.md).