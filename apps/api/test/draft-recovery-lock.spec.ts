import { describe, expect, it } from 'vitest'
import { finalizeRecoveryRecovered } from '../src/modules/scripts/draft-recovery-lock'

describe('finalizeRecoveryRecovered', () => {
  it('throws Conflict khi updateMany count = 0', async () => {
    const tx = {
      draftRecovery: {
        updateMany: async () => ({ count: 0 }),
      },
    }
    await expect(
      finalizeRecoveryRecovered(tx as never, 'r1', 'u1', 's1'),
    ).rejects.toMatchObject({ message: expect.stringContaining('áp dụng') })
  })

  it('passes khi count = 1', async () => {
    const tx = {
      draftRecovery: {
        updateMany: async () => ({ count: 1 }),
      },
    }
    await expect(finalizeRecoveryRecovered(tx as never, 'r1', 'u1', 's1')).resolves.toBeUndefined()
  })
})