export type VideoTopic = 'sea' | 'lake' | 'lure' | 'bottom' | 'gear' | 'fish-knowledge';
export type Audience = 'beginner' | 'experienced' | 'sea-specialist';
export type ContentType = 'knowledge' | 'review' | 'entertainment';
export type ContentStatus = 'idea' | 'script' | 'editing' | 'scheduled' | 'published';
export type VoiceStyle = 'energetic' | 'calm' | 'expert' | 'storytelling';
export type ScriptDuration = 30 | 45 | 60;
export type ProductCategory = 'rod' | 'reel' | 'line' | 'lure' | 'bait' | 'accessory' | 'other';
export type ResearchStatus = 'researching' | 'tested' | 'recommended' | 'not-recommended';
export interface Idea {
    id: string;
    title: string;
    hook: string;
    mainContent: string;
    cta: string;
    topic: VideoTopic;
    audience: Audience;
    contentType: ContentType;
    verificationNotes: string[];
    prompt: string;
    createdAt: string;
    updatedAt: string;
    isDemo: boolean;
}
export interface ScriptScene {
    id: string;
    order: number;
    durationSec: number;
    dialogue: string;
    footage: string;
    overlay: string;
}
export interface Script {
    id: string;
    ideaId: string | null;
    title: string;
    duration: ScriptDuration;
    voiceStyle: VoiceStyle;
    hook: string;
    introduction: string;
    mainContent: string;
    conclusion: string;
    cta: string;
    caption: string;
    hashtags: string;
    scenes: ScriptScene[];
    verificationNotes: string[];
    prompt: string;
    createdAt: string;
    updatedAt: string;
    isDemo: boolean;
}
export interface CalendarItem {
    id: string;
    title: string;
    scheduledDate: string;
    status: ContentStatus;
    contentType: ContentType;
    ideaId: string | null;
    scriptId: string | null;
    notes: string;
    createdAt: string;
    updatedAt: string;
    isDemo: boolean;
}
export interface Product {
    id: string;
    name: string;
    category: ProductCategory;
    referencePrice: number | null;
    productUrl: string;
    affiliateCommission: number | null;
    reviewNotes: string;
    promoScript: string;
    researchStatus: ResearchStatus;
    createdAt: string;
    updatedAt: string;
    isDemo: boolean;
}
export interface AnalyticsVideo {
    id: string;
    title: string;
    publishedAt: string;
    topic: VideoTopic | null;
    views: number;
    likes: number;
    comments: number;
    shares: number;
    saves: number;
    avgWatchTimeSec: number;
    videoDurationSec: number;
    orders: number | null;
    createdAt: string;
    updatedAt: string;
    isDemo: boolean;
}
export type AppLocale = 'vi' | 'en';
export type ProductionStage = 'topic' | 'script' | 'assets' | 'render' | 'review' | 'publish' | 'measure';
export type PublishMode = 'none' | 'direct' | 'tiktok-draft';
export type ProductionAssetKind = 'image' | 'clip' | 'voice' | 'caption';
export interface ProductionAsset {
    id: string;
    kind: ProductionAssetKind;
    title: string;
    prompt: string;
    notes: string;
    ready: boolean;
}
export interface Production {
    id: string;
    title: string;
    topicInput: string;
    topic: VideoTopic;
    ideaId: string | null;
    scriptId: string | null;
    calendarId: string | null;
    productId: string | null;
    stage: ProductionStage;
    assets: ProductionAsset[];
    renderNotes: string;
    approved: boolean;
    publishMode: PublishMode;
    createdAt: string;
    updatedAt: string;
    isDemo: boolean;
}
export interface AppSettings {
    channelName: string;
    username: string;
    bio: string;
    locale: AppLocale;
}
export interface AppStoreData {
    version: 1;
    settings: AppSettings;
    ideas: Idea[];
    scripts: Script[];
    calendarItems: CalendarItem[];
    products: Product[];
    videos: AnalyticsVideo[];
    productions: Production[];
}
export interface AuthUser {
    id: string;
    email: string;
    name: string;
}
export interface LoginResponse {
    accessToken: string;
    user: AuthUser;
}
export { buildDemoData } from './demo';
export declare const defaultSettings: () => AppSettings;
