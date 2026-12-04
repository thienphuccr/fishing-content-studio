export interface Paginated<T> {
  data: T[]
  pagination: {
    page: number
    limit: number
    total: number
    totalPages: number
  }
}

export interface ListQuery {
  page?: number
  limit?: number
  order?: 'asc' | 'desc'
  sort?: string
  search?: string
}

export const IDEA_CATEGORIES = [
  'FISHING_KNOWLEDGE',
  'GEAR_REVIEW',
  'FISH_SPECIES',
  'FISHING_TIPS',
  'PRODUCT_PROMOTION',
  'ENTERTAINMENT',
] as const
export type IdeaCategory = (typeof IDEA_CATEGORIES)[number]

export const IDEA_STATUSES = ['BACKLOG', 'SELECTED', 'IN_PRODUCTION', 'COMPLETED', 'ARCHIVED'] as const
export type IdeaStatus = (typeof IDEA_STATUSES)[number]

export const IDEA_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH'] as const
export type IdeaPriority = (typeof IDEA_PRIORITIES)[number]

export const IDEA_SOURCES = ['MANUAL', 'RESEARCH', 'DEMO'] as const
export type IdeaSource = (typeof IDEA_SOURCES)[number]

export interface Idea {
  id: string
  userId: string
  title: string
  description: string
  category: IdeaCategory
  targetAudience: string
  contentAngle: string
  priority: IdeaPriority
  status: IdeaStatus
  source: IdeaSource
  notes: string
  createdAt: string
  updatedAt: string
  scriptCount: number
  publishedScriptCount: number
  linkedScriptId?: string | null
  tiktokUrl?: string | null
  platformPublishing?: ScriptPlatformPublishSummary[]
}

export const SCRIPT_STATUSES = ['DRAFT', 'REVIEW', 'APPROVED', 'PUBLISHED', 'ARCHIVED'] as const
export type ScriptStatus = (typeof SCRIPT_STATUSES)[number]

export const SCRIPT_PRODUCTION_MODES = ['AI_GENERATED', 'FROM_FOOTAGE'] as const
export type ScriptProductionMode = (typeof SCRIPT_PRODUCTION_MODES)[number]

export type ScriptSceneFootage = Pick<
  FootageAsset,
  'id' | 'originalName' | 'durationMs' | 'format' | 'width' | 'height' | 'hasAudioStream' | 'audioMetaProbed'
> & {
  previewUrl?: string
  sizeBytes?: number
}

export const SCENE_RENDER_MEDIA_KINDS = ['IMAGE', 'VIDEO'] as const
export type SceneRenderMediaKind = (typeof SCENE_RENDER_MEDIA_KINDS)[number]

export interface SceneGeneratedImage {
  id: string
  sceneId?: string | null
  prompt: string
  mimeType: string
  width: number
  height: number
  provider: string
  variant: number
  createdAt: string
  previewUrl: string
}

export interface ScriptScene {
  id: string
  scriptId: string
  sceneOrder: number
  duration: number
  narration: string
  visualDescription: string
  imagePromptEn: string
  screenText: string
  transition: string
  renderMediaKind: SceneRenderMediaKind
  keepFootageAudio: boolean
  footageAudioVolumePercent: number
  footageAssetId: string | null
  footage?: ScriptSceneFootage | null
  generatedImageAssetId: string | null
  generatedImage?: SceneGeneratedImage | null
  createdAt: string
  updatedAt: string
}

export interface ScriptPublishInfo {
  contentPostId: string | null
  publishedAt: string | null
  tiktokUrl: string | null
}

export interface ScriptTikTokCover {
  mimeType: string
  width: number
  height: number
  sizeBytes: number
  updatedAt: string | null
  previewUrl: string
}

export interface Script {
  id: string
  userId: string
  ideaId: string | null
  title: string
  hook: string
  introduction: string
  mainContent: string
  conclusion: string
  caption: string
  hashtags: string[]
  estimatedDuration: number
  voiceStyle: string
  status: ScriptStatus
  productionMode: ScriptProductionMode
  sourceFootageId: string | null
  sourceFootage?: ScriptSceneFootage | null
  createdAt: string
  updatedAt: string
  scenes?: ScriptScene[]
  videoCount?: number
  linkedVideoId?: string | null
  /** APPROVED: có video PREVIEW_READY + output hợp lệ; PUBLISHED: luôn true. */
  readyVideoForPublish?: boolean
  publishInfo?: ScriptPublishInfo | null
  platformPublishing?: ScriptPlatformPublishSummary[]
  tiktokCover?: ScriptTikTokCover | null
}

export type ScriptPlatformPublishSummary = {
  platform: PostPlatform
  status: PostStatus
  statusLabel: string
  postUrl: string | null
  contentPostId: string | null
  publishedAt?: string | null
  scheduledAt?: string | null
}

export const POST_PLATFORMS = ['TIKTOK', 'YOUTUBE_SHORTS', 'FACEBOOK_REELS'] as const
export type PostPlatform = (typeof POST_PLATFORMS)[number]

export const POST_STATUSES = [
  'PLANNED',
  'IN_PRODUCTION',
  'READY_FOR_REVIEW',
  'APPROVED',
  'PUBLISHED',
  'FAILED',
  'CANCELLED',
] as const
export type PostStatus = (typeof POST_STATUSES)[number]

export interface ContentPost {
  id: string
  userId: string
  scriptId: string | null
  title: string
  caption?: string
  hashtags?: string[]
  platform: PostPlatform
  scheduledAt: string | null
  publishedAt: string | null
  status: PostStatus
  externalPostId: string | null
  postUrl?: string
  notes: string
  createdAt: string
  updatedAt: string
  products?: ProductPost[]
  analytics?: PostAnalytics[]
}

export const PRODUCT_CATEGORIES = ['ROD', 'REEL', 'LINE', 'LURE', 'BAIT', 'ACCESSORY', 'OTHER'] as const
export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number]

export const PRODUCT_STATUSES = ['RESEARCHING', 'ACTIVE', 'INACTIVE', 'ARCHIVED'] as const
export type ProductStatus = (typeof PRODUCT_STATUSES)[number]

export interface Product {
  id: string
  userId: string
  name: string
  brand: string
  category: ProductCategory
  description: string
  price: number | null
  currency: string
  productUrl: string
  affiliateUrl: string
  imageUrl: string
  status: ProductStatus
  notes: string
  createdAt: string
  updatedAt: string
  posts?: ProductPost[]
}

export interface ProductPost {
  id: string
  productId: string
  contentPostId: string
  createdAt: string
  product?: Product
  contentPost?: ContentPost
}

export interface PostAnalytics {
  id: string
  contentPostId: string
  recordedAt: string
  views: number | null
  likes: number | null
  comments: number | null
  shares: number | null
  saves: number | null
  clicks: number | null
  orders: number | null
  revenue: number | null
  notes: string
  createdAt: string
  updatedAt: string
}

export interface AnalyticsSummary {
  totalRecords: number
  publishedScripts: number
  totalViews: number
  totalLikes: number
  totalComments: number
  totalShares: number
  totalSaves: number
  totalClicks: number
  totalOrders: number
  totalRevenue: number
  viewsByDay: { date: string; views: number }[]
}

export interface AnalyticsDay {
  date: string
  views: number | null
  hasData?: boolean
  likes: number
  comments: number
  revenue: number
}

export type DashboardPublishingRow = {
  platform: PostPlatform
  published: number
  scheduled: number
  readyNotPublished: number
}

export const VIDEO_JOB_STATUSES = ['QUEUED', 'SYNTHESIZING', 'RENDERING', 'PREVIEW_READY', 'FAILED'] as const
export type VideoJobStatus = (typeof VIDEO_JOB_STATUSES)[number]

export const VIDEO_JOB_RENDER_KINDS = ['SINGLE_FOOTAGE', 'SCRIPT_IMAGES'] as const
export type VideoJobRenderKind = (typeof VIDEO_JOB_RENDER_KINDS)[number]

export interface FootageAsset {
  id: string
  userId: string
  originalName: string
  storedName: string
  format: string
  sizeBytes: number
  durationMs: number
  width: number
  height: number
  hasAudioStream?: boolean
  audioMetaProbed?: boolean
  createdAt: string
  jobCount?: number
}

export interface VideoJob {
  id: string
  userId: string
  renderKind: VideoJobRenderKind
  footageAssetId: string | null
  scriptId: string | null
  videoTitle?: string
  status: VideoJobStatus
  overlayText: string
  narration: string
  voiceName: string
  audioDurationMs: number
  showSubtitles: boolean
  transitionPreset?: 'none' | 'gentle' | 'dynamic' | 'light_rotate' | 'random'
  lastError: string
  attempts: number
  workerId: string | null
  claimedAt: string | null
  startedAt: string | null
  finishedAt: string | null
  createdAt: string
  updatedAt: string
  footage?: FootageAsset | null
  script?: {
    id: string
    title: string
    ideaId: string | null
    status: ScriptStatus
    publishInfo?: ScriptPublishInfo | null
    idea?: { id: string; title: string } | null
  } | null
  scriptRenderMeta?: {
    totalDurationMs: number
    extendedScenes: number[]
    sceneCount: number
  } | null
}

export interface DashboardSummary {
  totalIdeas: number
  totalScripts: number
  publishedScripts: number
  plannedPosts: number
  publishedPosts: number
  totalProducts: number
  totalViews: number
  totalLikes: number
  totalComments: number
  totalShares: number
  totalSaves: number
  totalClicks: number
  totalOrders: number
  totalRevenue: number
  ideasByStatus: Partial<Record<IdeaStatus, number>>
  ideasByCategory: Partial<Record<IdeaCategory, number>>
  ideasByContentPillar?: Partial<Record<string, number>>
  ideasUnassignedContentPillar?: number
  scriptsByStatus: Partial<Record<ScriptStatus, number>>
  postsByStatus: Partial<Record<PostStatus, number>>
  postsByPlatform: Partial<Record<PostPlatform, number>>
  publishedPostsByPlatform?: Partial<Record<PostPlatform, number>>
  readyNotPublishedByPlatform?: Partial<Record<PostPlatform, number>>
  enabledPlatforms?: PostPlatform[]
  publishingByPlatform?: DashboardPublishingRow[]
  productsByStatus: Partial<Record<ProductStatus, number>>
  analyticsByDay: AnalyticsDay[]
  analyticsByDayByPlatform?: Partial<Record<PostPlatform, AnalyticsDay[]>>
  upcomingPosts: ContentPost[]
  recentPosts: ContentPost[]
}
