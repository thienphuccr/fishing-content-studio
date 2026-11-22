export type VideoTopic =
  | 'sea'
  | 'lake'
  | 'lure'
  | 'bottom'
  | 'gear'
  | 'fish-knowledge'

export type Audience = 'beginner' | 'experienced' | 'sea-specialist'

export type ContentType = 'knowledge' | 'review' | 'entertainment'

export type ContentStatus =
  | 'idea'
  | 'script'
  | 'editing'
  | 'scheduled'
  | 'published'

export type VoiceStyle = 'energetic' | 'calm' | 'expert' | 'storytelling'

export type ScriptDuration = 30 | 45 | 60

export type ProductCategory =
  | 'rod'
  | 'reel'
  | 'line'
  | 'lure'
  | 'bait'
  | 'accessory'
  | 'other'

export type ResearchStatus =
  | 'researching'
  | 'tested'
  | 'recommended'
  | 'not-recommended'

export interface Idea {
  id: string
  title: string
  hook: string
  mainContent: string
  cta: string
  topic: VideoTopic
  audience: Audience
  contentType: ContentType
  verificationNotes: string[]
  prompt: string
  createdAt: string
  updatedAt: string
  isDemo: boolean
}

export interface ScriptScene {
  id: string
  order: number
  durationSec: number
  dialogue: string
  footage: string
  overlay: string
}

export interface Script {
  id: string
  ideaId: string | null
  title: string
  duration: ScriptDuration
  voiceStyle: VoiceStyle
  hook: string
  introduction: string
  mainContent: string
  conclusion: string
  cta: string
  caption: string
  hashtags: string
  scenes: ScriptScene[]
  verificationNotes: string[]
  prompt: string
  createdAt: string
  updatedAt: string
  isDemo: boolean
}

export type IdeaDraft = Pick<
  Idea,
  'title' | 'hook' | 'mainContent' | 'cta' | 'verificationNotes' | 'prompt'
>

export interface IdeaGenerateInput {
  topic: VideoTopic
  audience: Audience
  contentType: ContentType
  count: number
}

export type ScriptDraft = Pick<
  Script,
  | 'title'
  | 'hook'
  | 'introduction'
  | 'mainContent'
  | 'conclusion'
  | 'cta'
  | 'caption'
  | 'hashtags'
  | 'verificationNotes'
  | 'prompt'
> & {
  scenes: Omit<ScriptScene, 'id'>[]
}

export interface ScriptGenerateInput {
  duration: ScriptDuration
  voiceStyle: VoiceStyle
  customTitle: string
  idea?: Idea | null
}

export interface CalendarItem {
  id: string
  title: string
  scheduledDate: string
  status: ContentStatus
  contentType: ContentType
  ideaId: string | null
  scriptId: string | null
  notes: string
  createdAt: string
  updatedAt: string
  isDemo: boolean
}

export interface Product {
  id: string
  name: string
  category: ProductCategory
  referencePrice: number | null
  productUrl: string
  affiliateCommission: number | null
  reviewNotes: string
  promoScript: string
  researchStatus: ResearchStatus
  createdAt: string
  updatedAt: string
  isDemo: boolean
}

export interface AnalyticsVideo {
  id: string
  title: string
  publishedAt: string
  topic: VideoTopic | null
  views: number
  likes: number
  comments: number
  shares: number
  saves: number
  avgWatchTimeSec: number
  videoDurationSec: number
  orders: number | null
  createdAt: string
  updatedAt: string
  isDemo: boolean
}

export type AppLocale = 'vi' | 'en'

export type ProductionStage =
  | 'topic'
  | 'script'
  | 'assets'
  | 'render'
  | 'review'
  | 'publish'
  | 'measure'

export type PublishMode = 'none' | 'direct' | 'tiktok-draft'

export type ProductionAssetKind = 'image' | 'clip' | 'voice' | 'caption'

export interface ProductionAsset {
  id: string
  kind: ProductionAssetKind
  title: string
  prompt: string
  notes: string
  ready: boolean
}

export interface Production {
  id: string
  title: string
  topicInput: string
  topic: VideoTopic
  ideaId: string | null
  scriptId: string | null
  calendarId: string | null
  productId: string | null
  stage: ProductionStage
  assets: ProductionAsset[]
  renderNotes: string
  approved: boolean
  publishMode: PublishMode
  createdAt: string
  updatedAt: string
  isDemo: boolean
}

export interface AppSettings {
  channelName: string
  username: string
  bio: string
  locale: AppLocale
}

export interface AppStoreData {
  version: 1
  settings: AppSettings
  ideas: Idea[]
  scripts: Script[]
  calendarItems: CalendarItem[]
  products: Product[]
  videos: AnalyticsVideo[]
  productions: Production[]
}

export type UserRole = 'ADMIN' | 'MEMBER'

export interface AuthUser {
  id: string
  email: string
  displayName: string
  role: UserRole
}

export interface LoginResponse {
  accessToken: string
  user: AuthUser
}

export { API_BASE_PATH, API_GLOBAL_PREFIX } from './http'

export {
  CONTENT_PILLARS,
  CONTENT_PILLAR_LABELS,
  CONTENT_PILLAR_PROMPT_GUIDE,
  IDEA_PILLAR_NOTE_PREFIX,
  PILLAR_DEFAULT_IDEA_CATEGORY,
  formatIdeaContentPillarNote,
  isContentPillar,
  normalizeTitleForDedupe,
  parseContentPillarFromNotes,
  resolveContentPillarForIdea,
  type ContentPillar,
} from './content-pillars'

export {
  CONTENT_GOALS,
  CONTENT_GOAL_LABELS,
  IDEA_CONTENT_GOAL_PREFIX,
  IDEA_LAB_EPISODE_PREFIX,
  mergeIdeaNotesMetadata,
  parseContentGoalFromNotes,
  parseFreeformNotesBody,
  parseLabEpisodeFromNotes,
  stripIdeaMetadataFromNotes,
  isContentGoal,
  type ContentGoal,
  type IdeaNotesMetadataInput,
} from './idea-notes-metadata'

export {
  VISUAL_STYLES,
  VISUAL_STYLE_LABELS,
  VISUAL_STYLE_PROMPT,
  DEFAULT_VISUAL_STYLE,
  defaultVisualStyleForPillar,
  isVisualStyle,
  type VisualStyle,
} from './visual-styles'

export { scriptVideoDownloadName } from './download-filename'

export {
  DEFAULT_TARGET_DURATION_SEC,
  ABSOLUTE_MAX_SCENES,
  SCRIPT_RENDER_MAX_TOTAL_SEC,
  IMAGE_MAX_PER_SCRIPT_PER_DAY,
  sceneCountBounds,
  pickTargetSceneCount,
  maxNarrationCharsForDuration,
  resolveDraftPlan,
  previewDraftPlan,
  clampDuration,
  type DraftPlan,
  type DraftPlanInput,
  type DraftPlanPreview,
} from './draft-planning'

export {
  VIETNAMESE_NARRATION_CHARS_PER_SEC,
  INTER_SCENE_PAUSE_SEC,
  HOOK_MAX_CHARS,
  speakingBudgetSeconds,
  maxNarrationCharsForScene,
  maxNarrationCharsForSpeakingPlan,
  estimateSpeechSecondsFromChars,
  fitNarrationToCharBudget,
} from './narration-budget'

export {
  DRAFT_SCENE_DURATION_MIN_SEC,
  DRAFT_SCENE_DURATION_MAX_SEC,
  estimateSceneDurationSecondsFromNarration,
  estimatedSpeechSecondsForNarration,
  estimateDraftTimelineSeconds,
  manualTargetSlackSec,
  absoluteMaxDraftTimelineSec,
  type DraftDurationMode,
} from './content-duration'

export {
  UNNAMED_VIDEO_LABEL,
  resolveVideoDisplayTitle,
  resolveVideoTitleSnapshot,
} from './video-title'

export const defaultSettings = (): AppSettings => ({
  channelName: 'Fishing Lab',
  username: 'fishinglab.vn',
  bio: 'Mẹo câu cá & kiến thức thực chiến\nReview cần, máy, dây, mồi câu\nĐam mê câu cá',
  locale: 'vi',
})
