# Chiến lược nội dung — Fishing Lab

## Content pillar (nhóm nội dung)

ID giữ nguyên trong code/Gemini; nhãn UI:

| ID | Nhãn |
|----|------|
| `FISHING` | Mẹo & kỹ thuật câu cá |
| `FISHING_GEAR` | Thiết bị & bảo dưỡng |
| `FISH_DISCOVERY` | Khám phá & sinh học cá |
| `FISH_CARE` | Chăm sóc cá |
| `FISH_FARMING` | Nuôi cá |

Tình huống & kinh nghiệm câu → pillar `FISHING`, phân biệt qua **Góc nội dung** / mô tả.

## Metadata trong `Idea.notes`

Các dòng đầu (tùy chọn), mỗi khóa tối đa một dòng:

```
contentPillar=FISH_DISCOVERY
labEpisode=5
contentGoal=knowledge
Ghi chú tự do — không bị ghi đè khi lưu form.
```

**contentGoal:** `knowledge` | `engagement` | `affiliate` | `attraction` | `mixed`

Form **Thêm/Sửa ý tưởng** ghép metadata + phần ghi chú tự do. Luồng Gemini đọc `contentPillar=` qua `resolveContentPillarForIdea`; metadata không đưa thẳng vào prompt draft (chỉ phần ghi chú tự do).

## Tỷ lệ nội dung (mềm)

- ~50% mẹo câu + thiết bị
- ~30% khám phá / sinh học
- ~20% tình huống, trải nghiệm

Không ép Gemini theo tỷ lệ mỗi lần gợi ý.

## Kế hoạch video Lab (#5+)

Dùng **Ideas** (thêm/sửa thủ công): `labEpisode`, nhóm nội dung, trạng thái idea → script → VideoJob → Calendar (`ContentPost`).

Video #5 mẫu: `contentPillar=FISH_DISCOVERY`, `labEpisode=5`, `contentGoal=knowledge`.