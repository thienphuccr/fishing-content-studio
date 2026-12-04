import { queryKeys } from '@/lib/query-keys'
import type { Script } from '@/types/api'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  createScene,
  createScript,
  deleteScene,
  deleteScript,
  generateSceneImage,
  uploadSceneImage,
  uploadSceneFootage,
  generateScriptDraft,
  getScript,
  listScripts,
  markScriptPublished,
  regenerateScriptTikTokCaption,
  deleteScriptTikTokCover,
  uploadScriptTikTokCover,
  reorderScenes,
  updateScene,
  updateScript,
  type ScenePayload,
  type ScriptPayload,
  type ScriptQuery,
} from './api'

export function useScripts(query: ScriptQuery) {
  return useQuery({
    queryKey: queryKeys.scripts(query),
    queryFn: () => listScripts(query),
  })
}

export function useScript(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.script(id ?? ''),
    queryFn: () => getScript(id!),
    enabled: Boolean(id),
  })
}

export function useScriptMutations() {
  const client = useQueryClient()
  const invalidate = (scriptId?: string) => {
    void client.invalidateQueries({ queryKey: ['scripts'] })
    void client.invalidateQueries({ queryKey: ['ideas'] })
    void client.invalidateQueries({ queryKey: ['footage'] })
    void client.invalidateQueries({ queryKey: queryKeys.dashboard })
    void client.invalidateQueries({ queryKey: ['video-jobs'] })
    void client.invalidateQueries({ queryKey: ['ideas'] })
    if (scriptId) {
      void client.invalidateQueries({ queryKey: queryKeys.script(scriptId) })
      void client.invalidateQueries({ queryKey: ['production-preflight', scriptId] })
      void client.invalidateQueries({ queryKey: ['image-qa', scriptId] })
    }
  }

  return {
    create: useMutation({
      mutationFn: createScript,
      onSuccess: (script) => invalidate(script.id),
    }),
    generateDraft: useMutation({
      mutationFn: generateScriptDraft,
      onSuccess: (script) => invalidate(script.id),
    }),
    update: useMutation({
      mutationFn: ({ id, payload }: { id: string; payload: Partial<ScriptPayload> }) => updateScript(id, payload),
      onSuccess: (_data, vars) => invalidate(vars.id),
    }),
    regenerateTikTokCaption: useMutation({
      mutationFn: (scriptId: string) => regenerateScriptTikTokCaption(scriptId),
    }),
    remove: useMutation({
      mutationFn: deleteScript,
      onSuccess: () => invalidate(),
    }),
    addScene: useMutation({
      mutationFn: ({ scriptId, payload }: { scriptId: string; payload: ScenePayload }) => createScene(scriptId, payload),
      onSuccess: (_data, vars) => invalidate(vars.scriptId),
    }),
    patchScene: useMutation({
      mutationFn: ({
        scriptId,
        sceneId,
        payload,
      }: {
        scriptId: string
        sceneId: string
        payload: ScenePayload
      }) => updateScene(scriptId, sceneId, payload),
      onSuccess: (_data, vars) => invalidate(vars.scriptId),
    }),
    removeScene: useMutation({
      mutationFn: ({ scriptId, sceneId }: { scriptId: string; sceneId: string }) => deleteScene(scriptId, sceneId),
      onSuccess: (_data, vars) => invalidate(vars.scriptId),
    }),
    reorder: useMutation({
      mutationFn: ({ scriptId, sceneIds }: { scriptId: string; sceneIds: string[] }) =>
        reorderScenes(scriptId, sceneIds),
      onSuccess: (_data, vars) => invalidate(vars.scriptId),
    }),
    generateSceneImage: useMutation({
      mutationFn: ({
        scriptId,
        sceneId,
        provider,
      }: {
        scriptId: string
        sceneId: string
        provider?: import('./api').SceneImageProviderChoice
      }) => generateSceneImage(scriptId, sceneId, provider),
      onSuccess: (_data, vars) => invalidate(vars.scriptId),
    }),
    uploadSceneImage: useMutation({
      mutationFn: ({ scriptId, sceneId, file }: { scriptId: string; sceneId: string; file: File }) =>
        uploadSceneImage(scriptId, sceneId, file),
      onSuccess: (_data, vars) => invalidate(vars.scriptId),
    }),
    uploadSceneFootage: useMutation({
      mutationFn: ({ scriptId, sceneId, file }: { scriptId: string; sceneId: string; file: File }) =>
        uploadSceneFootage(scriptId, sceneId, file),
      onSuccess: (_data, vars) => invalidate(vars.scriptId),
    }),
    markPublished: useMutation({
      mutationFn: ({
        scriptId,
        payload,
      }: {
        scriptId: string
        payload: Parameters<typeof markScriptPublished>[1]
      }) => markScriptPublished(scriptId, payload),
      onSuccess: (_data, vars) => invalidate(vars.scriptId),
    }),
    uploadTikTokCover: useMutation({
      mutationFn: ({ scriptId, file }: { scriptId: string; file: File }) =>
        uploadScriptTikTokCover(scriptId, file),
      onSuccess: (result, vars) => {
        client.setQueryData<Script | undefined>(queryKeys.script(vars.scriptId), (prev) =>
          prev ? { ...prev, tiktokCover: result.tiktokCover } : prev,
        )
        invalidate(vars.scriptId)
      },
    }),
    deleteTikTokCover: useMutation({
      mutationFn: (scriptId: string) => deleteScriptTikTokCover(scriptId),
      onSuccess: (_data, scriptId) => {
        client.setQueryData<Script | undefined>(queryKeys.script(scriptId), (prev) =>
          prev ? { ...prev, tiktokCover: null } : prev,
        )
        invalidate(scriptId)
      },
    }),
  }
}
