import { NestFactory } from '@nestjs/core'
import { AppModule } from './app.module'
import { configureApp } from './app.setup'
import { API_GLOBAL_PREFIX, getPort, isAllowedOrigin } from './common/http'

async function bootstrap() {
  const app = await NestFactory.create(AppModule)
  configureApp(app)
  app.enableCors({
    origin: (origin: string | undefined, callback: (error: Error | null, allow?: boolean) => void) => {
      callback(null, isAllowedOrigin(origin))
    },
    credentials: true,
  })
  const port = getPort()
  await app.listen(port)
  console.log(`API http://localhost:${port}/${API_GLOBAL_PREFIX}`)
}

void bootstrap()
