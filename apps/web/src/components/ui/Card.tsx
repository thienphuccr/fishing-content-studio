import { cn } from '@/lib/cn'
import type { ReactNode } from 'react'

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'overflow-hidden rounded-[20px] bg-white shadow-[0_1px_2px_rgb(15_23_42/0.05)]',
        className,
      )}
    >
      {children}
    </div>
  )
}

export function CardToolbar({ children }: { children: ReactNode }) {
  return <div className="px-5 pt-5 pb-4">{children}</div>
}

export function CardBody({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('p-5', className)}>{children}</div>
}

export function CardFooter({ children }: { children: ReactNode }) {
  return <div className="border-t border-[#F1F5F9] px-5 py-4">{children}</div>
}
