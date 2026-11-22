import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import {
  createAppHeaderBackRegistry,
  normalizeHeaderBackTo,
  type AppHeaderBackConfig,
} from './app-header-back-registry'

export type { AppHeaderBackConfig } from './app-header-back-registry'

type AppHeaderBackContextValue = {
  back: AppHeaderBackConfig | null
  register: (ownerId: string, config: AppHeaderBackConfig) => void
  clear: (ownerId: string) => void
}

const AppHeaderBackContext = createContext<AppHeaderBackContextValue | null>(null)

export function AppHeaderBackProvider({ children }: { children: ReactNode }) {
  const registryRef = useRef(createAppHeaderBackRegistry())
  const [back, setBack] = useState<AppHeaderBackConfig | null>(null)

  const syncFromRegistry = useCallback(() => {
    setBack(registryRef.current.get())
  }, [])

  const register = useCallback(
    (ownerId: string, config: AppHeaderBackConfig) => {
      registryRef.current.register(ownerId, {
        ...config,
        to: normalizeHeaderBackTo(config.to),
      })
      syncFromRegistry()
    },
    [syncFromRegistry],
  )

  const clear = useCallback(
    (ownerId: string) => {
      registryRef.current.clear(ownerId)
      syncFromRegistry()
    },
    [syncFromRegistry],
  )

  const value = useMemo(() => ({ back, register, clear }), [back, register, clear])
  return <AppHeaderBackContext.Provider value={value}>{children}</AppHeaderBackContext.Provider>
}

export function useAppHeaderBack() {
  const ctx = useContext(AppHeaderBackContext)
  if (!ctx) throw new Error('useAppHeaderBack must be used within AppHeaderBackProvider')
  return ctx.back
}

export function useRegisterAppHeaderBack(config: AppHeaderBackConfig | null) {
  const ctx = useContext(AppHeaderBackContext)
  if (!ctx) throw new Error('useRegisterAppHeaderBack must be used within AppHeaderBackProvider')
  const ownerId = useId()
  const { register, clear } = ctx
  const to = config?.to ?? ''
  const label = config?.label
  const ariaLabel = config?.ariaLabel
  const enabled = config != null

  useEffect(() => {
    if (!enabled) {
      clear(ownerId)
      return
    }
    register(ownerId, { to, label, ariaLabel })
  }, [enabled, to, label, ariaLabel, ownerId, register, clear])

  useEffect(() => {
    return () => clear(ownerId)
  }, [ownerId, clear])
}