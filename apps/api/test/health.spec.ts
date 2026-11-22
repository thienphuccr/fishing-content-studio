import type { INestApplication } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { AppModule } from '../src/app.module'
import { configureApp } from '../src/app.setup'
import { API_GLOBAL_PREFIX } from '../src/common/http'

describe('GET /health', () => {
  let app: INestApplication
  let baseUrl: string

  beforeAll(async () => {
    app = await NestFactory.create(AppModule, { logger: false })
    configureApp(app)
    await app.listen(0)
    baseUrl = await app.getUrl()
  }, 30_000)

  afterAll(async () => {
    await app.close()
  })

  it('returns ok without auth', async () => {
    const response = await fetch(`${baseUrl}/${API_GLOBAL_PREFIX}/health`)
    expect(response.status).toBe(200)
    const body = (await response.json()) as { ok?: boolean; service?: string }
    expect(body.ok).toBe(true)
    expect(body.service).toBe('fcs-api')
  })
})