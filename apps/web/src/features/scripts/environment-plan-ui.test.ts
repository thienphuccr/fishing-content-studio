import { describe, expect, it } from 'vitest'
import {
  environmentApplyStatusLabel,
  sceneEnvironmentKindLabel,
  shouldShowAutoRetry,
} from './environment-plan-ui'

describe('environment plan ui', () => {
  it('labels apply status in Vietnamese', () => {
    expect(environmentApplyStatusLabel('applied')).toBe('Đã áp dụng')
    expect(environmentApplyStatusLabel('needs_review')).toBe('Cần kiểm tra')
  })

  it('labels scene kinds for users', () => {
    expect(sceneEnvironmentKindLabel('technical_insert')).toBe('Chi tiết kỹ thuật')
    expect(sceneEnvironmentKindLabel('no_human')).toBe('Không người')
  })

  it('shows retry only for auto problem states', () => {
    expect(shouldShowAutoRetry('applied', 'AUTO')).toBe(false)
    expect(shouldShowAutoRetry('error', 'AUTO')).toBe(true)
    expect(shouldShowAutoRetry('error', 'MANUAL')).toBe(false)
  })
})