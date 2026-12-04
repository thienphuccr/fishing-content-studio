import { apiClient } from '@/lib/api'
import type { PostPlatform, PostStatus } from '@/types/api'

export type ScriptPlatformPost = {
  id: string | null
  platform: PostPlatform
  title: string
  caption: string
  hashtags: string[]
  status: PostStatus
  scheduledAt: string | null
  publishedAt: string | null
  postUrl: string
  externalPostId: string | null
  notes: string
}

export type ScriptPublishingResponse = {
  scriptId: string
  scriptTitle: string
  scriptCaption: string
  scriptHashtags: string[]
  platforms: { platform: PostPlatform; post: ScriptPlatformPost }[]
}

export type PublishingSettings = {
  brandName: string
  tiktokChannelUrl: string
  facebookPageUrl: string
  youtubeChannelUrl: string
  websiteUrl: string
  platformTiktokEnabled: boolean
  platformFacebookEnabled: boolean
  platformYoutubeEnabled: boolean
}

export async function getScriptPublishing(scriptId: string) {
  const { data } = await apiClient.get<ScriptPublishingResponse>(`/scripts/${scriptId}/publishing`)
  return data
}

export async function upsertScriptPlatformPost(
  scriptId: string,
  platform: PostPlatform,
  payload: Partial<ScriptPlatformPost> & { scheduledAt?: string | null; publishedAt?: string | null },
) {
  const { data } = await apiClient.put<ScriptPlatformPost>(`/scripts/${scriptId}/publishing/${platform}`, payload)
  return data
}

export async function initScriptPlatformPost(scriptId: string, platform: PostPlatform) {
  const { data } = await apiClient.post<ScriptPlatformPost>(`/scripts/${scriptId}/publishing/${platform}/init`)
  return data
}

export async function copyScriptPlatformPost(
  scriptId: string,
  platform: PostPlatform,
  sourcePlatform: PostPlatform,
) {
  const { data } = await apiClient.post<ScriptPlatformPost>(
    `/scripts/${scriptId}/publishing/${platform}/copy-from`,
    { sourcePlatform },
  )
  return data
}

export async function getPublishingSettings() {
  const { data } = await apiClient.get<PublishingSettings>('/publishing/settings')
  return data
}

export async function updatePublishingSettings(patch: Partial<PublishingSettings>) {
  const { data } = await apiClient.patch<PublishingSettings>('/publishing/settings', patch)
  return data
}