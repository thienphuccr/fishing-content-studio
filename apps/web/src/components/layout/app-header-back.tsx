import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

export type AppHeaderBackConfig = {
  to: string
  label?: string
  ariaLabel?: string
}

type AppHeaderBackContextValue = {
  back: AppHeaderBackConfig | null
  setBack: (back: AppHeaderBackConfig | null) => void
}

const AppHeaderBackContext = createContext<AppHeaderBackContextValue | null>(null)

export function AppHeaderBackProvider({ children }: { children: ReactNode }) {
  const [back, setBackState] = useState<AppHeaderBackConfig | null>(null)
  const setBack = useCallback((next: AppHeaderBackConfig | null) => {
    setBackState(next)
  }, [])
  const value = useMemo(() => ({ back, setBack }), [back, setBack])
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
  const { setBack } = ctx
  const to = config?.to ?? ''
  const label = config?.label
  const ariaLabel = config?.ariaLabel
  useEffect(() => {
    if (!config) {
      setBack(null)
      return
    }
    setBack({ to, label, ariaLabel })
    return () => setBack(null)
  }, [config, to, label, ariaLabel, setBack])
}