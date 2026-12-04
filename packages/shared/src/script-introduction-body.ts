import { stripEnvironmentPlan } from './environment-planner-v2'
import { stripProductionLock } from './production-lock'

/** Phần mở đầu do người chỉnh — không gồm ENVIRONMENT_PLAN / PRODUCTION_LOCK nhúng. */
export function extractScriptIntroductionBody(introduction: string): string {
  return stripProductionLock(stripEnvironmentPlan(introduction)).trim()
}