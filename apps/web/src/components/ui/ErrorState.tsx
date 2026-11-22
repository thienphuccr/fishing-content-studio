import { Button } from './Button'

export function ErrorState({
  message,
  onRetry,
}: {
  message: string
  onRetry?: () => void
}) {
  return (
    <div className="rounded-[20px] border border-[#FECACA] bg-[#FEF2F2] px-6 py-10 text-center">
      <p className="text-sm font-medium text-[#DC2626]">{message}</p>
      {onRetry ? (
        <div className="mt-4">
          <Button variant="outline" onClick={onRetry}>
            Thử lại
          </Button>
        </div>
      ) : null}
    </div>
  )
}
