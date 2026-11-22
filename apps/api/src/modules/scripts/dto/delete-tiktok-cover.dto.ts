import { Equals, IsBoolean } from 'class-validator'

export class DeleteTikTokCoverDto {
  @IsBoolean()
  @Equals(true, { message: 'Cần xác nhận thao tác.' })
  confirm!: boolean
}