import { cn } from '@/lib/cn'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import {
  buttonAiClass,
  buttonFocusDanger,
  buttonFocusIndigo,
  buttonFocusSlate,
  buttonSoftPrimaryClass,
} from './button-tokens'

type Variant = 'primary' | 'soft' | 'ai' | 'secondary' | 'ghost' | 'danger' | 'outline'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: 'sm' | 'md'
  icon?: ReactNode
}

const VARIANTS: Record<Variant, string> = {
  /** Xác nhận modal, submit form — nhấn mạnh vừa phải. */
  primary:
    `border border-transparent bg-indigo-700 text-white shadow-sm hover:bg-indigo-800 ${buttonFocusIndigo}`,
  soft: buttonSoftPrimaryClass,
  ai: buttonAiClass,
  secondary:
    `border border-slate-200 bg-slate-50 text-slate-800 hover:border-slate-300 hover:bg-slate-100 ${buttonFocusSlate}`,
  ghost: `border border-transparent bg-transparent text-muted hover:bg-slate-100 hover:text-ink ${buttonFocusSlate}`,
  danger: `border border-transparent bg-red-600 text-white hover:bg-red-700 ${buttonFocusDanger}`,
  outline:
    `border border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50 ${buttonFocusSlate}`,
}

export function Button({
  variant = 'primary',
  size = 'md',
  icon,
  className,
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-[10px] font-medium transition-colors',
        size === 'sm' ? 'h-9 px-3 text-sm' : 'h-10 px-4 text-sm',
        VARIANTS[variant],
        className,
      )}
      {...props}
    >
      {icon}
      {children}
    </button>
  )
}