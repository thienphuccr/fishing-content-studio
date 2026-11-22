import { cn } from '@/lib/cn'
import type { ReactNode } from 'react'

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('ui-surface overflow-hidden', className)}>
      {children}
    </div>
  )
}

export function CardToolbar({ children }: { children: ReactNode }) {
  return <div className="border-b border-line px-4 py-4 sm:px-5">{children}</div>
}

export function CardBody({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('p-4 sm:p-5', className)}>{children}</div>
}

export function CardFooter({ children }: { children: ReactNode }) {
  return <div className="border-t border-line px-4 py-4 sm:px-5">{children}</div>
}