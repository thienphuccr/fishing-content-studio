import {
  IdeaCategory,
  IdeaPriority,
  IdeaSource,
  IdeaStatus,
  PostPlatform,
  PostStatus,
  PrismaClient,
  ProductCategory,
  ProductStatus,
  ScriptStatus,
  UserRole,
} from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

const SEED_IDEAS: {
  id: string
  title: string
  description: string
  category: IdeaCategory
  targetAudience: string
  contentAngle: string
  priority: IdeaPriority
}[] = [
  {
    id: '11111111-1111-4111-8111-111111111001',
    title: 'PE1, PE2, PE3 khác nhau thế nào?',
    description: 'Giải thích khác biệt dây PE theo số hiệu cho người mới, không bịa thông số hãng.',
    category: IdeaCategory.FISHING_KNOWLEDGE,
    targetAudience: 'Người mới câu biển / câu đáy',
    contentAngle: 'So sánh khái niệm, nhắc đọc bao bì thật',
    priority: IdeaPriority.HIGH,
  },
  {
    id: '11111111-1111-4111-8111-111111111002',
    title: 'Máy câu 8000 và 10000 khác nhau gì?',
    description: 'Kích thước máy, khi nào cân nhắc size lớn hơn. Không cam kết sức kéo.',
    category: IdeaCategory.GEAR_REVIEW,
    targetAudience: 'Người đang chọn máy câu biển',
    contentAngle: 'Checklist quan sát, không review một model cụ thể như đã đo',
    priority: IdeaPriority.HIGH,
  },
  {
    id: '11111111-1111-4111-8111-111111111003',
    title: '5 loại lưỡi câu biển phổ biến.',
    description: 'Hình dạng lưỡi thường gặp và tình huống dùng. Không khẳng định lưỡi nào chắc cá.',
    category: IdeaCategory.GEAR_REVIEW,
    targetAudience: 'Người mới setup hộp đồ biển',
    contentAngle: 'Nhận diện, không ranking hiệu quả',
    priority: IdeaPriority.MEDIUM,
  },
  {
    id: '11111111-1111-4111-8111-111111111004',
    title: 'Chọn chì câu biển 200g, 300g hay 500g?',
    description: 'Gió, dòng, độ sâu — cách nghĩ khi chọn chì. Nhắc kiểm điều kiện thực tế.',
    category: IdeaCategory.FISHING_TIPS,
    targetAudience: 'Câu đáy biển',
    contentAngle: 'Ra quyết định theo điều kiện, không công thức chắc ăn',
    priority: IdeaPriority.HIGH,
  },
  {
    id: '11111111-1111-4111-8111-111111111005',
    title: 'Cách chọn dây câu cho câu đáy.',
    description: 'PE, nylon, shock leader — vai trò từng đoạn. Không bịa test breaking strength.',
    category: IdeaCategory.FISHING_TIPS,
    targetAudience: 'Câu đáy',
    contentAngle: 'Cấu trúc bộ dây, nhắc đọc thông số trên bao',
    priority: IdeaPriority.MEDIUM,
  },
  {
    id: '11111111-1111-4111-8111-111111111006',
    title: 'Những lỗi người mới thường gặp khi câu biển.',
    description: 'An toàn, chỗ đứng, đồ thiếu, đổi kiểu câu liên tục.',
    category: IdeaCategory.FISHING_TIPS,
    targetAudience: 'Người mới ra biển',
    contentAngle: 'Checklist tránh lỗi, nhấn an toàn',
    priority: IdeaPriority.HIGH,
  },
  {
    id: '11111111-1111-4111-8111-111111111007',
    title: 'Cách bảo dưỡng máy câu sau khi đi biển.',
    description: 'Xả muối, lau, bảo quản. Không hướng dẫn tháo máy nếu chưa có tài liệu hãng.',
    category: IdeaCategory.FISHING_KNOWLEDGE,
    targetAudience: 'Người đã có máy câu biển',
    contentAngle: 'Bảo dưỡng cơ bản, không thay thế bảo hành hãng',
    priority: IdeaPriority.MEDIUM,
  },
  {
    id: '11111111-1111-4111-8111-111111111008',
    title: 'Cách chọn cần câu cho chì nặng.',
    description: 'Power, chiều dài, cảm giác tải. Nhắc đối chiếu thông số ghi trên blank.',
    category: IdeaCategory.GEAR_REVIEW,
    targetAudience: 'Người câu chì nặng / biển',
    contentAngle: 'Đọc thông số cần, không cam kết cây nào kéo được bao nhiêu',
    priority: IdeaPriority.MEDIUM,
  },
]

const DEMO_SCRIPT_ID = '22222222-2222-4222-8222-222222222001'
const DEMO_SCENE_1 = '22222222-2222-4222-8222-222222222011'
const DEMO_SCENE_2 = '22222222-2222-4222-8222-222222222012'
const DEMO_POST_ID = '33333333-3333-4333-8333-333333333001'
const DEMO_PRODUCT_ID = '44444444-4444-4444-8444-444444444001'
const DEMO_PRODUCT_POST_ID = '55555555-5555-4555-8555-555555555001'
const DEMO_ANALYTICS_ID = '66666666-6666-4666-8666-666666666001'

async function main() {
  const email = process.env.SEED_EMAIL?.trim().toLowerCase()
  const password = process.env.SEED_PASSWORD
  const displayName = process.env.SEED_NAME?.trim() || process.env.SEED_DISPLAY_NAME?.trim() || 'Fishing Lab'

  if (!email) {
    throw new Error('SEED_EMAIL is required in .env')
  }
  if (!password) {
    throw new Error('SEED_PASSWORD is required in .env')
  }

  const passwordHash = await bcrypt.hash(password, 10)
  const admin = await prisma.user.upsert({
    where: { email },
    update: { displayName, passwordHash, role: UserRole.ADMIN },
    create: { email, displayName, passwordHash, role: UserRole.ADMIN },
  })

  for (const idea of SEED_IDEAS) {
    await prisma.idea.upsert({
      where: { id: idea.id },
      update: {
        userId: admin.id,
        title: idea.title,
        description: idea.description,
        category: idea.category,
        targetAudience: idea.targetAudience,
        contentAngle: idea.contentAngle,
        priority: idea.priority,
        status: IdeaStatus.BACKLOG,
        source: IdeaSource.DEMO,
        notes: '[DEMO] Sample idea for Fishing Lab. Not a published claim.',
      },
      create: {
        id: idea.id,
        userId: admin.id,
        title: idea.title,
        description: idea.description,
        category: idea.category,
        targetAudience: idea.targetAudience,
        contentAngle: idea.contentAngle,
        priority: idea.priority,
        status: IdeaStatus.BACKLOG,
        source: IdeaSource.DEMO,
        notes: '[DEMO] Sample idea for Fishing Lab. Not a published claim.',
      },
    })
  }

  await prisma.script.upsert({
    where: { id: DEMO_SCRIPT_ID },
    update: {
      userId: admin.id,
      ideaId: SEED_IDEAS[0]!.id,
      title: '[DEMO] PE1 / PE2 / PE3 — kịch bản mẫu',
      hook: 'Đừng chọn dây PE theo lời đồn — hãy biết số hiệu nghĩa là gì.',
      introduction: 'Fishing Lab. Video này giải thích khái niệm, không phải bài test dây.',
      mainContent: 'Nêu PE1, PE2, PE3 là cách gọi số hiệu. Nhắc đọc bao bì thật trước khi mua.',
      conclusion: 'Chưa đo breaking strength thì đừng khẳng định.',
      caption: '[DEMO] Kịch bản mẫu, không phải nội dung đã đăng.',
      hashtags: ['#FishingLab', '#DEMO'],
      estimatedDuration: 45,
      voiceStyle: 'expert',
      status: ScriptStatus.DRAFT,
    },
    create: {
      id: DEMO_SCRIPT_ID,
      userId: admin.id,
      ideaId: SEED_IDEAS[0]!.id,
      title: '[DEMO] PE1 / PE2 / PE3 — kịch bản mẫu',
      hook: 'Đừng chọn dây PE theo lời đồn — hãy biết số hiệu nghĩa là gì.',
      introduction: 'Fishing Lab. Video này giải thích khái niệm, không phải bài test dây.',
      mainContent: 'Nêu PE1, PE2, PE3 là cách gọi số hiệu. Nhắc đọc bao bì thật trước khi mua.',
      conclusion: 'Chưa đo breaking strength thì đừng khẳng định.',
      caption: '[DEMO] Kịch bản mẫu, không phải nội dung đã đăng.',
      hashtags: ['#FishingLab', '#DEMO'],
      estimatedDuration: 45,
      voiceStyle: 'expert',
      status: ScriptStatus.DRAFT,
    },
  })

  await prisma.scriptScene.upsert({
    where: { id: DEMO_SCENE_1 },
    update: {
      scriptId: DEMO_SCRIPT_ID,
      sceneOrder: 1,
      duration: 8,
      narration: 'Mở bằng câu hỏi: PE1 và PE3 khác nhau ở chỗ nào?',
      visualDescription: 'Cảnh thật: bao dây PE, không dùng hình AI giả thông số.',
      screenText: 'PE1 vs PE3',
      transition: 'cut',
    },
    create: {
      id: DEMO_SCENE_1,
      scriptId: DEMO_SCRIPT_ID,
      sceneOrder: 1,
      duration: 8,
      narration: 'Mở bằng câu hỏi: PE1 và PE3 khác nhau ở chỗ nào?',
      visualDescription: 'Cảnh thật: bao dây PE, không dùng hình AI giả thông số.',
      screenText: 'PE1 vs PE3',
      transition: 'cut',
    },
  })

  await prisma.scriptScene.upsert({
    where: { id: DEMO_SCENE_2 },
    update: {
      scriptId: DEMO_SCRIPT_ID,
      sceneOrder: 2,
      duration: 12,
      narration: 'Nhắc đọc số trên bao, không lấy số từ mạng.',
      visualDescription: 'Close-up nhãn bao dây thật.',
      screenText: 'Đọc bao bì',
      transition: 'cut',
    },
    create: {
      id: DEMO_SCENE_2,
      scriptId: DEMO_SCRIPT_ID,
      sceneOrder: 2,
      duration: 12,
      narration: 'Nhắc đọc số trên bao, không lấy số từ mạng.',
      visualDescription: 'Close-up nhãn bao dây thật.',
      screenText: 'Đọc bao bì',
      transition: 'cut',
    },
  })

  await prisma.contentPost.upsert({
    where: { id: DEMO_POST_ID },
    update: {
      userId: admin.id,
      scriptId: DEMO_SCRIPT_ID,
      title: '[DEMO] Lịch mẫu — PE number',
      platform: PostPlatform.TIKTOK,
      scheduledAt: new Date('2026-11-25T02:00:00.000Z'),
      publishedAt: null,
      status: PostStatus.PLANNED,
      notes: '[DEMO] Sample calendar post. Not published.',
    },
    create: {
      id: DEMO_POST_ID,
      userId: admin.id,
      scriptId: DEMO_SCRIPT_ID,
      title: '[DEMO] Lịch mẫu — PE number',
      platform: PostPlatform.TIKTOK,
      scheduledAt: new Date('2026-11-25T02:00:00.000Z'),
      publishedAt: null,
      status: PostStatus.PLANNED,
      notes: '[DEMO] Sample calendar post. Not published.',
    },
  })

  await prisma.product.upsert({
    where: { id: DEMO_PRODUCT_ID },
    update: {
      userId: admin.id,
      name: '[DEMO] Dây PE câu biển (mẫu nghiên cứu)',
      brand: '',
      category: ProductCategory.LINE,
      description: 'Bản ghi sản phẩm mẫu để gắn affiliate sau này. Không phải endorsement.',
      price: null,
      currency: 'VND',
      productUrl: '',
      affiliateUrl: '',
      status: ProductStatus.RESEARCHING,
      notes: '[DEMO] Research placeholder. Not a real product recommendation.',
    },
    create: {
      id: DEMO_PRODUCT_ID,
      userId: admin.id,
      name: '[DEMO] Dây PE câu biển (mẫu nghiên cứu)',
      brand: '',
      category: ProductCategory.LINE,
      description: 'Bản ghi sản phẩm mẫu để gắn affiliate sau này. Không phải endorsement.',
      price: null,
      currency: 'VND',
      productUrl: '',
      affiliateUrl: '',
      status: ProductStatus.RESEARCHING,
      notes: '[DEMO] Research placeholder. Not a real product recommendation.',
    },
  })

  await prisma.productPost.upsert({
    where: { id: DEMO_PRODUCT_POST_ID },
    update: {
      productId: DEMO_PRODUCT_ID,
      contentPostId: DEMO_POST_ID,
    },
    create: {
      id: DEMO_PRODUCT_POST_ID,
      productId: DEMO_PRODUCT_ID,
      contentPostId: DEMO_POST_ID,
    },
  })

  await prisma.postAnalytics.upsert({
    where: { id: DEMO_ANALYTICS_ID },
    update: {
      contentPostId: DEMO_POST_ID,
      recordedAt: new Date('2026-11-20T00:00:00.000Z'),
      views: 0,
      likes: 0,
      comments: 0,
      shares: 0,
      saves: 0,
      clicks: 0,
      orders: 0,
      revenue: 0,
      notes: '[DEMO] Placeholder metrics. Not real performance.',
    },
    create: {
      id: DEMO_ANALYTICS_ID,
      contentPostId: DEMO_POST_ID,
      recordedAt: new Date('2026-11-20T00:00:00.000Z'),
      views: 0,
      likes: 0,
      comments: 0,
      shares: 0,
      saves: 0,
      clicks: 0,
      orders: 0,
      revenue: 0,
      notes: '[DEMO] Placeholder metrics. Not real performance.',
    },
  })

  console.log(`Seeded admin ${email} as ${admin.role}`)
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
