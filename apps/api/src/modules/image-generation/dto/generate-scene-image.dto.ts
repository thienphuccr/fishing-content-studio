import { IsIn, IsOptional } from 'class-validator'

const PROVIDERS = ['gemini', 'cloudflare', 'flux', 'flux-schnell'] as const

export class GenerateSceneImageDto {
  @IsOptional()
  @IsIn([...PROVIDERS])
  provider?: (typeof PROVIDERS)[number]
}