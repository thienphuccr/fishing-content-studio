import { tableActionBase } from './button-tokens'

/** Xem liên kết (video / kịch bản) — xanh dương. */
export const tableActionViewBlueClass = `${tableActionBase} border-blue-200 bg-blue-50 text-blue-800 hover:border-blue-300 hover:bg-blue-100 focus-visible:ring-blue-400/50`

export const tableActionEditClass = `${tableActionBase} border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100 focus-visible:ring-slate-400/40`

export const tableActionDeleteClass = `${tableActionBase} border-red-200 bg-red-50 text-red-700 hover:border-red-300 hover:bg-red-100 focus-visible:ring-red-400/45`

/** Số lượng liên kết (kịch bản / video) — không clickable. */
export const tableLinkedCountBadgeClass =
  'inline-flex h-8 shrink-0 items-center rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-[11px] font-medium text-emerald-700'