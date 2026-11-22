/** Ring focus chung — đồng bộ keyboard a11y. */
export const buttonFocus =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50'

export const buttonFocusIndigo = `${buttonFocus} focus-visible:ring-indigo-400/45`
export const buttonFocusBlue = `${buttonFocus} focus-visible:ring-blue-400/45`
export const buttonFocusSlate = `${buttonFocus} focus-visible:ring-slate-400/40`
export const buttonFocusDanger = `${buttonFocus} focus-visible:ring-red-400/45`

/** Nút tạo mới (header / empty state). */
export const buttonSoftPrimaryClass = `border border-indigo-200 bg-indigo-50 text-indigo-700 shadow-none hover:border-indigo-300 hover:bg-indigo-100 ${buttonFocusIndigo}`

/** Hành động AI (Sparkles). */
export const buttonAiClass = `border border-blue-200 bg-blue-50 text-blue-700 shadow-none hover:border-blue-300 hover:bg-blue-100 ${buttonFocusBlue}`

/** Nút hàng bảng (Ideas table actions). */
export const tableActionBase =
  'inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1'