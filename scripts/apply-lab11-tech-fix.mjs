import fs from 'node:fs'
import { createRequire } from 'node:module'
import { PrismaClient } from '@prisma/client'

const require = createRequire(import.meta.url)
const { estimateDraftTimelineSeconds } = require('../packages/shared/dist/index.js')

const SCRIPT_ID = 'a4a24101-e043-46f3-a2fa-59dc27f8a520'
const prisma = new PrismaClient()

const row = await prisma.script.findFirst({
  where: { id: SCRIPT_ID },
  include: { scenes: { orderBy: { sceneOrder: 'asc' } } },
})
if (!row) throw new Error('Script not found')

fs.mkdirSync('storage/backups', { recursive: true })
fs.writeFileSync(
  `storage/backups/lab11-${SCRIPT_ID}-pre-tech-fix.json`,
  JSON.stringify(row, null, 2),
  'utf8',
)

const sceneUpdates = {
  2: {
    narration:
      'Ở tầng sâu, dòng chảy dưới nước có thể đẩy dây và chì lệch sang, không còn thẳng đứng như lúc thả.',
    screenText: 'Dòng chảy tầng sâu',
    visualDescription:
      'Subject: Dây câu chìm sâu dưới nước · Action: dòng chảy tầng sâu có thể uốn cong dây và chì nhẹ · Location: lớp nước sâu dưới biển · Time/lighting: ánh sáng xanh thẳm đại dương · Camera: góc trung cảnh nhìn ngang · Equipment: dây PE, chì câu · Avoid: không chữ, không hoạt hình trẻ con',
    imagePromptEn:
      'Cinematic 3D vertical 9:16 illustration of deep sea water movement gently deflecting a fishing line and sinker at depth, deep blue ocean layers, realistic water pressure gradient, sharp details, no text, no watermark. Environment: Boong tàu / vùng biển sâu. Boong tàu, vùng biển và kỹ thuật câu nước mặn (kể cả ngâm/jig sâu) — không đổi sang bàn kỹ thuật làm primary. Keep person, clothes, tackle, time of day and light consistent.',
  },
  4: {
    visualDescription:
      'Subject: Cần thủ · Action: đang tập trung nhìn đầu cần · Location: trên mạn tàu câu · Time/lighting: ánh sáng ban ngày tự nhiên · Camera: góc ngang tầm mắt · Equipment: cần câu biển, máy ngang · Avoid: không chữ, không méo hình',
    imagePromptEn:
      'Photorealistic vertical 9:16 documentary photography of an angler closely watching a boat rod tip with spinning reel on a fishing vessel, focused expression, overcast daylight, sharp focus on rod tip, no text, no watermark. Environment: Biển / tàu câu ngoài khơi. Boong tàu, vùng biển và kỹ thuật câu nước mặn (kể cả ngâm/jig sâu) — không đổi sang bàn kỹ thuật làm primary. Keep person, clothes, tackle, time of day and light consistent.',
  },
  5: {
    narration:
      'Khi thu dây từ độ sâu, quay tay đều, giữ lực căng vừa phải và tránh để dây bị chùng quá nhanh.',
    visualDescription:
      'Subject: Đôi tay cần thủ · Action: quay tay quay máy câu ngang đều đặn khi thu dây · Location: trên tàu câu biển · Time/lighting: ánh sáng tự nhiên rõ nét · Camera: góc cận cảnh bàn tay · Equipment: máy câu ngang, cần câu biển · Avoid: không chữ, không mờ nhòe',
    imagePromptEn:
      'Photorealistic vertical 9:16 documentary photography of hands steadily cranking a spinning reel on a boat fishing rod while retrieving line, even tension, boat railing background, natural daylight, no text, no watermark. Environment: Boong tàu / vùng biển sâu. Boong tàu, vùng biển và kỹ thuật câu nước mặn (kể cả ngâm/jig sâu) — không đổi sang bàn kỹ thuật làm primary. Keep person, clothes, tackle, time of day and light consistent.',
  },
  3: {
    narration:
      'Chì thường cần đủ nặng để cân với dòng chảy, giúp mồi nằm gần đáy hơn.',
  },
}

const newCaption =
  'Thả chì trăm mét, chạm đáy thế nào? Ở tầng sâu, dòng chảy dưới nước có thể đẩy dây và chì lệch sang. Chì thường cần đủ nặng để cân dòng, giúp mồi gần đáy hơn. Anh em đang chọn loại nào trong thực tế — chia kinh nghiệm nhé?'

await prisma.$transaction(async (tx) => {
  for (const scene of row.scenes) {
    const patch = sceneUpdates[scene.sceneOrder]
    if (!patch) continue
    await tx.scriptScene.update({
      where: { id: scene.id },
      data: patch,
    })
  }

  const refreshed = await tx.scriptScene.findMany({
    where: { scriptId: SCRIPT_ID },
    orderBy: { sceneOrder: 'asc' },
  })

  const draftLike = {
    scenes: refreshed.map((s) => ({
      narration: s.narration,
      durationSeconds: s.duration,
    })),
  }
  const timeline = Math.max(15, Math.round(estimateDraftTimelineSeconds(draftLike.scenes)))

  await tx.script.update({
    where: { id: SCRIPT_ID },
    data: {
      caption: newCaption,
      mainContent: refreshed.map((s) => s.narration).join('\n\n'),
      estimatedDuration: timeline,
    },
  })
})

console.log('Lab #11 technical fix applied:', SCRIPT_ID)
await prisma.$disconnect()