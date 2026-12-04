# Production QA — UAT (tối giản)

QA chạy **nền** trong pipeline; chỉ can thiệp khi BLOCKER, ảnh FAIL/REVIEW, hoặc lỗi Gemini.

## Chuẩn bị (một lần)

```bash
npx prisma migrate deploy
```

`.env`: `GEMINI_API_KEY`, `GEMINI_VISION_MODEL` (vision+JSON, không `*-image`).

Trên trang kịch bản: **Bật QA ảnh tự động (Gemini)** — xác nhận chi phí.

## Làm video như trước

1. Tạo / chỉnh kịch bản → preflight tự chạy (card thu gọn).
2. **Duyệt kịch bản (APPROVED)** → tự khóa sản xuất nếu hết BLOCKER.
3. **Copy cho ChatGPT** → Production Pack server (không nút copy riêng).
4. Upload / gán ảnh → QA tự chạy ảnh mới; **PASS** tự đánh dấu đạt.
5. Sửa ảnh chỉ khi card báo FAIL/REVIEW (Copy sửa).
6. TTS + render như cũ.

## Kịch bản

| Video | Việc cần làm |
|-------|----------------|
| **#11** | Không auto QA (bảo vệ 8 ảnh) — QA thủ công trong *Nâng cao* nếu cần |
| **#12** | Full luồng auto từ duyệt → ảnh → render |

## Nâng cao

Card QA → **Nâng cao / retry**: khóa thủ công, batch QA, force.