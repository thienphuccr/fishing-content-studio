import {
  embedEnvironmentPlan,
  embedProductionLock,
  extractScriptIntroductionBody,
  readEnvironmentPlan,
  readProductionLock,
} from '@fcs/shared'
import { readEnvironmentApplyError, reattachEnvironmentApplyError } from './environment-plan-apply'

export { extractScriptIntroductionBody }

export function mergeIntroductionBodyPreserveMetadata(storedIntroduction: string, body: string): string {
  let next = body.trim()
  const plan = readEnvironmentPlan(storedIntroduction)
  if (plan) next = embedEnvironmentPlan(next, plan)
  const lock = readProductionLock(storedIntroduction)
  if (lock) next = embedProductionLock(next, lock)
  const applyError = readEnvironmentApplyError(storedIntroduction)
  if (applyError) next = reattachEnvironmentApplyError(next, applyError)
  return next
}