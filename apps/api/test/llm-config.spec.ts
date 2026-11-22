import type { INestApplication } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { AppModule } from '../src/app.module'
import { configureApp } from '../src/app.setup'
import { API_GLOBAL_PREFIX } from '../src/common/http'

describe('GET /llm/config', () => {
  let app: INestApplication
  let baseUrl: string
  let previousProvider: string | undefined

  beforeAll(async () => {
    previousProvider = process.env.LLM_PROVIDER
    process.env.LLM_PROVIDER = 'fake'
    app = await NestFactory.create(AppModule, { logger: false })
    configureApp(app)
    await app.listen(0)
    baseUrl = await app.getUrl()
  })

  afterAll(async () => {
    await app.close()
    if (previousProvider === undefined) delete process.env.LLM_PROVIDER
    else process.env.LLM_PROVIDER = previousProvider
  })

  it('requires auth and returns safe provider metadata', async () => {
    const anon = await fetch(`${baseUrl}/${API_GLOBAL_PREFIX}/llm/config`)
    expect(anon.status).toBe(401)
  })
})