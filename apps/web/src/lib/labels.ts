import type {
  IdeaCategory,
  IdeaPriority,
  IdeaSource,
  IdeaStatus,
  PostPlatform,
  PostStatus,
  ProductCategory,
  ProductStatus,
  ScriptProductionMode,
  ScriptStatus,
  VideoJobStatus,
} from '@/types/api'

export const IDEA_CATEGORY_LABEL: Record<IdeaCategory, string> = {
  FISHING_KNOWLEDGE: 'Kiến thức câu',
  GEAR_REVIEW: 'Review đồ câu',
  FISH_SPECIES: 'Loài cá',
  FISHING_TIPS: 'Mẹo câu',
  PRODUCT_PROMOTION: 'Giới thiệu sản phẩm',
  ENTERTAINMENT: 'Giải trí',
}

export const IDEA_STATUS_LABEL: Record<IdeaStatus, string> = {
  BACKLOG: 'Tồn đọng',
  SELECTED: 'Đã chọn',
  IN_PRODUCTION: 'Đang sản xuất',
  COMPLETED: 'Hoàn thành',
  ARCHIVED: 'Lưu trữ',
}

export const IDEA_PRIORITY_LABEL: Record<IdeaPriority, string> = {
  LOW: 'Thấp',
  MEDIUM: 'Trung bình',
  HIGH: 'Cao',
}

export const IDEA_SOURCE_LABEL: Record<IdeaSource, string> = {
  MANUAL: 'Thủ công',
  RESEARCH: 'Nghiên cứu',
  DEMO: 'Demo',
}

export const SCRIPT_STATUS_LABEL: Record<ScriptStatus, string> = {
  DRAFT: 'Nháp',
  REVIEW: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  PUBLISHED: 'Đã đăng',
  ARCHIVED: 'Lưu trữ',
}

export const SCRIPT_PRODUCTION_MODE_LABEL: Record<ScriptProductionMode, string> = {
  AI_GENERATED: 'AI tự tạo',
  FROM_FOOTAGE: 'Từ tư liệu',
}

export const POST_PLATFORM_LABEL: Record<PostPlatform, string> = {
  TIKTOK: 'TikTok',
  YOUTUBE_SHORTS: 'YouTube Shorts',
  FACEBOOK_REELS: 'Facebook Reels',
}

export const POST_STATUS_LABEL: Record<PostStatus, string> = {
  PLANNED: 'Lên lịch',
  IN_PRODUCTION: 'Đang sản xuất',
  READY_FOR_REVIEW: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  PUBLISHED: 'Đã đăng',
  FAILED: 'Thất bại',
  CANCELLED: 'Đã hủy',
}

export const PRODUCT_CATEGORY_LABEL: Record<ProductCategory, string> = {
  ROD: 'Cần',
  REEL: 'Máy',
  LINE: 'Dây',
  LURE: 'Mồi giả',
  BAIT: 'Mồi',
  ACCESSORY: 'Phụ kiện',
  OTHER: 'Khác',
}

export const PRODUCT_STATUS_LABEL: Record<ProductStatus, string> = {
  RESEARCHING: 'Đang nghiên cứu',
  ACTIVE: 'Đang dùng',
  INACTIVE: 'Tạm dừng',
  ARCHIVED: 'Lưu trữ',
}

export const VIDEO_JOB_STATUS_LABEL: Record<VideoJobStatus, string> = {
  QUEUED: 'Đang chờ',
  SYNTHESIZING: 'Đang tạo giọng đọc',
  RENDERING: 'Đang dựng',
  PREVIEW_READY: 'Sẵn sàng xem',
  FAILED: 'Thất bại',
}

export const STATUS_TONE: Record<string, 'neutral' | 'success' | 'warning' | 'danger' | 'info'> = {
  BACKLOG: 'neutral',
  SELECTED: 'info',
  IN_PRODUCTION: 'warning',
  COMPLETED: 'success',
  ARCHIVED: 'neutral',
  DRAFT: 'neutral',
  REVIEW: 'warning',
  APPROVED: 'success',
  PLANNED: 'info',
  READY_FOR_REVIEW: 'warning',
  PUBLISHED: 'success',
  FAILED: 'danger',
  CANCELLED: 'neutral',
  RESEARCHING: 'info',
  ACTIVE: 'success',
  INACTIVE: 'warning',
  QUEUED: 'info',
  SYNTHESIZING: 'info',
  RENDERING: 'warning',
  PREVIEW_READY: 'success',
  LOW: 'neutral',
  MEDIUM: 'info',
  HIGH: 'danger',
  MANUAL: 'neutral',
  RESEARCH: 'info',
  DEMO: 'warning',
}
