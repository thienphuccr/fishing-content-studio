import { useQuery } from '@tanstack/react-query'
import { getLlmConfig } from './api'

export function LlmProviderBadge({ className }: { className?: string }) {
  const { data, isError } = useQuery({
    queryKey: ['llm', 'config'],
    queryFn: getLlmConfig,
    staleTime: 60_000,
  })

  if (isError || !data) return null

  return (
    <p className={className ?? 'text-xs text-muted'}>
      Nhà cung cấp AI: <span className="font-medium text-foreground">{data.providerLabel}</span>
      {data.model ? (
        <>
          {' '}
          · Model: <span className="font-medium text-foreground">{data.model}</span>
        </>
      ) : null}
      {' '}
      · Timeout: {Math.round(data.timeoutMs / 1000)}s
    </p>
  )
}