import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useRef } from 'react'
import type { Script } from '@/types/api'
import { ensureProductionLock, getImageQaSummary, runImageQaCover, runImageQaScene } from './api'
import { isAutoImageQaAllowedForScript, readAutoImageQaPrefs } from './production-qa-prefs'

type FlushTarget = { kind: 'cover' } | { kind: 'scene'; sceneId: string }

function needsImageQa(status: string | undefined) {
  return status === 'UNCHECKED' || status === 'STALE' || status === 'ERROR'
}

export function useProductionPreflightSync(scriptId: string | undefined, script: Script | undefined) {
  const client = useQueryClient()
  useEffect(() => {
    if (!scriptId || !script) return
    void client.invalidateQueries({ queryKey: ['production-preflight', scriptId] })
    void client.invalidateQueries({ queryKey: ['image-qa', scriptId] })
  }, [client, scriptId, script?.updatedAt, script?.introduction, script?.status])
}

export function useAutoProductionLock(scriptId: string | undefined, script: Script | undefined) {
  const client = useQueryClient()
  useEffect(() => {
    if (!scriptId || !script || script.status !== 'APPROVED') return
    void ensureProductionLock(scriptId).then(() => {
      void client.invalidateQueries({ queryKey: ['production-preflight', scriptId] })
      void client.invalidateQueries({ queryKey: ['scripts'] })
    })
  }, [client, scriptId, script?.status, script?.updatedAt])
}

export function useAutoImageQa(scriptId: string | undefined, script: Script | undefined) {
  const client = useQueryClient()
  const queueRef = useRef<FlushTarget[]>([])
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const flush = useCallback(async () => {
    if (!scriptId || !script) return
    const prefs = readAutoImageQaPrefs()
    if (!prefs.consented || !prefs.enabled) return
    if (!isAutoImageQaAllowedForScript(script)) return

    const batch = queueRef.current
    queueRef.current = []
    if (batch.length === 0) return

    try {
      const summary = await getImageQaSummary(scriptId)
      if (!summary.ready) return

      const coverQueued = batch.some((b) => b.kind === 'cover')
      const sceneIds = [...new Set(batch.filter((b) => b.kind === 'scene').map((b) => b.sceneId))]

      if (coverQueued && summary.cover && needsImageQa(summary.cover.status)) {
        try {
          await runImageQaCover(scriptId, false)
        } catch {
          /* quota / lock — retry Nâng cao */
        }
      }

      for (const sceneId of sceneIds) {
        const sceneRow = script.scenes?.find((s) => s.id === sceneId)
        if (sceneRow?.renderMediaKind === 'VIDEO') continue
        const st = summary.scenes.find((s) => s.sceneId === sceneId)?.status
        if (!needsImageQa(st)) continue
        try {
          await runImageQaScene(scriptId, sceneId, false)
        } catch {
          // quota / lock
        }
      }

      void client.invalidateQueries({ queryKey: ['image-qa', scriptId] })
    } catch {
      // Gemini / lock — user retry từ UI
    }
  }, [client, script, scriptId])

  const schedule = useCallback(
    (target: FlushTarget) => {
      if (!scriptId || !script) return
      const prefs = readAutoImageQaPrefs()
      if (!prefs.consented || !prefs.enabled) return
      if (!isAutoImageQaAllowedForScript(script)) return
      queueRef.current.push(target)
      if (timerRef.current) clearTimeout(timerRef.current)
      timerRef.current = setTimeout(() => {
        timerRef.current = null
        void flush()
      }, 900)
    },
    [flush, script, scriptId],
  )

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    },
    [],
  )

  return {
    scheduleCoverQa: () => schedule({ kind: 'cover' }),
    scheduleSceneQa: (sceneId: string) => schedule({ kind: 'scene', sceneId }),
  }
}