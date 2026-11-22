import { ValidationPipe, type INestApplication } from '@nestjs/common'
import { ApiExceptionFilter } from './common/filters/api-exception.filter'
import { API_GLOBAL_PREFIX } from './common/http'

export function configureApp(app: INestApplication) {
  app.setGlobalPrefix(API_GLOBAL_PREFIX)
  app.useGlobalFilters(new ApiExceptionFilter())
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  )
}
