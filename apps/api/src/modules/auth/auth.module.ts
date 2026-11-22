import { Module } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { JwtModule } from '@nestjs/jwt'
import { PassportModule } from '@nestjs/passport'
import { AuthController } from './auth.controller'
import { AuthService } from './auth.service'
import { JwtStrategy } from './jwt.strategy'

@Module({
  imports: [
    PassportModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const secret = config.get<string>('JWT_SECRET')
        if (!secret) {
          throw new Error('JWT_SECRET is required.')
        }
        return {
          secret,
          signOptions: { expiresIn: parseExpiresIn(config.get<string>('JWT_EXPIRES_IN')) },
        }
      },
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy],
  exports: [AuthService],
})
export class AuthModule {}

function parseExpiresIn(value: string | undefined): number {
  if (!value) return 60 * 60 * 24 * 7
  if (/^\d+$/.test(value)) return Number(value)
  const days = /^(\d+)d$/i.exec(value)
  if (days) return Number(days[1]) * 60 * 60 * 24
  const hours = /^(\d+)h$/i.exec(value)
  if (hours) return Number(hours[1]) * 60 * 60
  return 60 * 60 * 24 * 7
}
