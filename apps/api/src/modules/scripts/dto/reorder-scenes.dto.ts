import { ArrayMinSize, IsArray, IsUUID } from 'class-validator'

export class ReorderScenesDto {
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('all', { each: true })
  sceneIds!: string[]
}
