import fs from 'node:fs'
import { PrismaClient } from '@prisma/client'

const SCRIPT_ID = 'a4a24101-e043-46f3-a2fa-59dc27f8a520'
const prisma = new PrismaClient()

const row = await prisma.script.findFirst({
  where: { id: SCRIPT_ID },
  include: { scenes: { orderBy: { sceneOrder: 'asc' } } },
})
if (!row) throw new Error('Script not found')

const stamp = new Date().toISOString().replace(/[:.]/g, '-')
fs.mkdirSync('storage/backups', { recursive: true })
fs.writeFileSync(
  `storage/backups/lab11-${SCRIPT_ID}-pre-reel-term-${stamp}.json`,
  JSON.stringify(row, null, 2),
  'utf8',
)

const envSuffix =
  ' Environment: Boong tàu / vùng biển sâu. Boong tàu, vùng biển và kỹ thuật câu nước mặn (kể cả ngâm/jig sâu) — không đổi sang bàn kỹ thuật làm primary. Keep person, clothes, tackle, time of day and light consistent.'

const patches = {
  1: {
    visualDescription:
      'Subject: Nam cần thủ áo khoác gió · Action: đang kiểm tra viên chì nặng và cuộn dây · Location: trên boong tàu câu giữa biển · Time/lighting: ánh sáng sớm mai tự nhiên · Camera: góc cận cảnh đứng 9:16 · Equipment: chì nặng, cuộn dây PE, cần câu biển, máy câu ngang · Avoid: không chữ, không mờ, không ghép ảnh',
    imagePromptEn: `Photorealistic vertical 9:16 documentary photography of an experienced angler preparing deep sea fishing gear on a boat deck, morning golden light, holding heavy lead sinker and braided PE line, boat rod with saltwater conventional overhead reel visible on deck, cinematic depth of field, sharp focus, no text, no watermark.${envSuffix}`,
  },
  2: {
    visualDescription:
      'Subject: Dây câu chìm sâu dưới nước · Action: dòng chảy tầng sâu có thể uốn cong dây và chì nhẹ · Location: lớp nước sâu dưới biển · Time/lighting: ánh sáng xanh thẳm đại dương · Camera: góc trung cảnh nhìn ngang · Equipment: dây PE, chì câu, rig câu ngâm biển · Avoid: không chữ, không hoạt hình trẻ con',
  },
  3: {
    visualDescription:
      'Subject: Viên chì lớn · Action: nằm ổn định trên đáy cát biển sâu · Location: đáy biển sâu một trăm mét · Time/lighting: ánh sáng mờ dưới sâu · Camera: góc thấp hướng lên · Equipment: chì câu đáy, dây PE · Avoid: không chữ, không mờ, không ghép ảnh',
  },
  4: {
    imagePromptEn: `Photorealistic vertical 9:16 documentary photography of an angler closely watching a boat rod tip rigged with saltwater conventional overhead reel on a fishing vessel, focused expression, overcast daylight, sharp focus on rod tip, no text, no watermark. Environment: Biển / tàu câu ngoài khơi. Boong tàu, vùng biển và kỹ thuật câu nước mặn (kể cả ngâm/jig sâu) — không đổi sang bàn kỹ thuật làm primary. Keep person, clothes, tackle, time of day and light consistent.`,
  },
  5: {
    imagePromptEn: `Photorealistic vertical 9:16 documentary photography of hands steadily cranking a saltwater conventional overhead reel on a boat fishing rod while retrieving line from depth, even tension, boat railing background, natural daylight, no text, no watermark.${envSuffix}`,
  },
  6: {
    visualDescription:
      'Subject: Khóa nối kim loại · Action: được cần thủ kiểm tra độ chắc chắn · Location: trên boong tàu · Time/lighting: ánh sáng ban ngày · Camera: góc cận cảnh macro · Equipment: khóa nối, dây PE, cần câu biển, máy câu ngang · Avoid: không chữ, không ghép ảnh',
    imagePromptEn: `Photorealistic vertical 9:16 documentary photography of an angler checking a metal snap swivel on a braided deep-sea rig, boat rod with saltwater conventional overhead reel softly blurred on deck, close-up shot, clear daylight, no text, no watermark.${envSuffix}`,
  },
  7: {
    visualDescription:
      'Subject: Tàu câu · Action: đang neo đậu trên mặt biển xanh · Location: vùng biển khơi xa bờ · Time/lighting: ánh sáng ban ngày rực rỡ · Camera: góc toàn cảnh rộng 9:16 · Equipment: tàu câu biển, cần và máy ngang trên boong · Avoid: không chữ, không watermark',
    imagePromptEn: `Photorealistic vertical 9:16 documentary photography of a fishing boat anchored in open blue sea, boat rods with saltwater conventional overhead reels on deck rails, wide shot under clear sky, natural lighting, professional framing, no text, no watermark.${envSuffix}`,
  },
}

const changed = []
await prisma.$transaction(async (tx) => {
  for (const scene of row.scenes) {
    const patch = patches[scene.sceneOrder]
    if (!patch) continue
    if (
      (patch.visualDescription && patch.visualDescription !== scene.visualDescription) ||
      (patch.imagePromptEn && patch.imagePromptEn !== scene.imagePromptEn)
    ) {
      changed.push(scene.sceneOrder)
    }
    await tx.scriptScene.update({
      where: { id: scene.id },
      data: {
        ...(patch.visualDescription ? { visualDescription: patch.visualDescription } : {}),
        ...(patch.imagePromptEn ? { imagePromptEn: patch.imagePromptEn } : {}),
      },
    })
  }
})

console.log('Lab #11 reel terminology fix. Scenes updated:', changed.join(', '))
await prisma.$disconnect()