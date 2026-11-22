import { tableActionBase } from '@/components/ui/button-tokens'
import {
  tableActionDeleteClass,
  tableActionEditClass,
  tableLinkedCountBadgeClass,
} from '@/components/ui/table-action-styles'

export const ideaActionGenerateClass = `${tableActionBase} border-blue-200 bg-blue-50 text-blue-800 hover:border-blue-300 hover:bg-blue-100 focus-visible:ring-blue-400/50`
export const ideaActionViewClass = `${tableActionBase} border-indigo-200 bg-indigo-50 text-indigo-800 hover:border-indigo-300 hover:bg-indigo-100 focus-visible:ring-indigo-400/50`
export const ideaActionEditClass = tableActionEditClass
export const ideaActionDeleteClass = tableActionDeleteClass

export const ideaScriptBadgeClass = tableLinkedCountBadgeClass