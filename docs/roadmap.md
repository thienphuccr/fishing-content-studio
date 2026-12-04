# Roadmap — Fishing Content Studio

## Pipeline chung (một render, hai nguồn đầu vào)

```
Script + ScriptScene → (ảnh AI và/hoặc footage + trim) → TTS + phụ đề ASS → FFmpeg 9:16 → VideoJob MP4
```

### Chế độ 1 — AI tự tạo (mặc định)

Chủ đề → Script (4A) → Ảnh AI → motion FFmpeg → TTS/phụ đề → MP4.

### Chế độ 2 — Từ tư liệu

Upload/chọn footage → phân tích AI (sau) → Script → trim/ghép cảnh → TTS/phụ đề → MP4.

## Đã xong

| Bước | Nội dung |
|------|-----------|
| 4A | generate-draft (Fake/Gemini), LLM errors |
| 4B | Gán `FootageAsset` từng `ScriptScene` |
| 5.0 | `Script.productionMode`, UI chọn nguồn, khung FROM_FOOTAGE |
| 5.1 | `GeneratedImageAsset`, FakeImageAdapter, tạo/xem ảnh theo cảnh |
| 5.2 | Multi-scene Ken Burns từ ảnh Fake → MP4 `VideoJob.SCRIPT_IMAGES` |
| 5.3 | TTS từng cảnh + ASS timeline + AAC (giọng vi-VN, Fake/Edge/Azure) |
| — | Fix hiển thị `formatDurationFromMs` |

## Tiếp theo (ưu tiên đã duyệt)

1. **5.5B** — Cloudflare `flux-1-schnell` adapter (opt-in); **5.4+** — QA ảnh thật E2E.
3. Vision phân tích footage, kịch bản từ tư liệu (Mode 2).
4. Trim `trimStartMs`/`trimEndMs` sau khi có timeline UI.
5. Race footage delete / VideoJob create (transaction lock) khi duyệt.

Không hai pipeline render riêng. Dashboard/Analytics ngoài phạm vi các bước trên trừ khi user mở ticket.