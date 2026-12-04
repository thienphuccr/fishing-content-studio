import { describe, expect, it } from 'vitest'
import {
  coverContractFingerprint,
  imageQaCacheKeyMatches,
  referencePackFingerprint,
  sceneContractFingerprint,
} from './image-qa-cache'
import {
  buildImageQaFixPrompt,
  buildImageQaVisionSystemInstruction,
  buildImageQaVisionUserPrompt,
  parseImageQaModelJson,
  resolveImageQaStatus,
  type ImageQaFinding,
} from './image-qa'

describe('image qa parsing', () => {
  it('PASS when no blockers', () => {
    const findings: ImageQaFinding[] = [
      {
        category: 'CONTENT',
        severity: 'SUGGESTION',
        expected: 'a',
        observed: 'b',
        reason: 'góc khác',
        evidence: 'góc máy',
        suggestedCorrection: '',
      },
    ]
    expect(resolveImageQaStatus(findings, [])).toBe('PASS')
  })

  it('FAIL when blocker with evidence', () => {
    const findings: ImageQaFinding[] = [
      {
        category: 'EQUIPMENT',
        severity: 'BLOCKER',
        expected: 'conventional overhead reel',
        observed: 'spinning reel visible',
        reason: 'sai loại máy',
        evidence: 'spool opening faces top',
        suggestedCorrection: 'use overhead reel',
      },
    ]
    expect(resolveImageQaStatus(findings, [])).toBe('FAIL')
  })

  it('REVIEW when unverifiable', () => {
    expect(resolveImageQaStatus([], ['Không đọc được chữ nhỏ'])).toBe('REVIEW')
  })

  it('invalid JSON safe', () => {
    expect(parseImageQaModelJson('not json')).toBeNull()
  })

  it('ignores model PASS status when blockers absent (aesthetic suggestion)', () => {
    const parsed = parseImageQaModelJson(
      JSON.stringify({
        status: 'FAIL',
        summary: 'góc máy khác',
        findings: [
          {
            category: 'CONTENT',
            severity: 'SUGGESTION',
            expected: 'x',
            observed: 'y',
            reason: 'bố cục khác',
            evidence: 'góc hơi lệch',
            suggestedCorrection: '',
          },
        ],
        unverifiableChecks: [],
      }),
    )
    expect(parsed).not.toBeNull()
    expect(resolveImageQaStatus(parsed!.findings, parsed!.unverifiableChecks)).toBe('PASS')
  })

  it('parses valid structured JSON', () => {
    const parsed = parseImageQaModelJson(
      JSON.stringify({
        summary: 'ok',
        findings: [
          {
            category: 'EQUIPMENT',
            severity: 'WARNING',
            expected: 'overhead',
            observed: 'unclear',
            reason: 'không chắc',
            evidence: 'mờ',
            suggestedCorrection: '',
          },
        ],
        unverifiableChecks: ['Không đo được trọng lượng chì'],
      }),
    )
    expect(parsed?.findings).toHaveLength(1)
    expect(resolveImageQaStatus(parsed!.findings, parsed!.unverifiableChecks)).toBe('REVIEW')
  })

  it('scene prompt does not require logo on image', () => {
    const text = buildImageQaVisionUserPrompt({
      assetKind: 'SCENE',
      scriptId: 's',
      lockVersion: 1,
      snapshotHash: 'abc',
      title: 'T',
      sceneNumber: 1,
      hasLogoReference: false,
      hasCharacterReference: false,
      contract: {
        sceneNumber: 1,
        title: 'x',
        narration: 'n',
        screenText: 'st',
        mustShow: [],
        mustNotShow: [],
        equipmentLock: [],
        environmentLock: 'e',
        characterLock: 'c',
        imagePromptEn: 'p',
        qaCriteria: [],
      },
    })
    expect(text).toContain('không kiểm tra logo')
    expect(text).toContain('Không có character reference')
  })

  it('fix prompt keeps locked fields', () => {
    const text = buildImageQaFixPrompt({
      sceneNumber: 2,
      lockVersion: 3,
      assetKind: 'SCENE',
      findings: [
        {
          category: 'TEXT',
          severity: 'BLOCKER',
          expected: '500g',
          observed: '300g',
          reason: 'sai khối lượng',
          evidence: 'chữ trên ảnh',
          suggestedCorrection: 'đổi thành 500g',
        },
      ],
      contract: {
        sceneNumber: 2,
        title: 'Thu dây',
        narration: 'n',
        screenText: '500g',
        mustShow: [],
        mustNotShow: [],
        equipmentLock: ['máy ngang'],
        environmentLock: 'biển',
        characterLock: 'nam',
        imagePromptEn: 'en',
        qaCriteria: [],
      },
    })
    expect(text).toContain('Production Lock v3')
    expect(text).toContain('Exact screen text: 500g')
    expect(text).toContain('Không thêm thông số ngoài contract')
  })
})

describe('image qa cache key', () => {
  const baseContract = {
    sceneNumber: 1,
    title: 't',
    narration: 'n',
    screenText: 'st',
    mustShow: [] as string[],
    mustNotShow: [] as string[],
    equipmentLock: [] as string[],
    environmentLock: 'e',
    characterLock: 'c',
    imagePromptEn: 'p',
    qaCriteria: [] as string[],
  }
  const modelId = 'gemini-test'
  const expected = {
    assetContentHash: 'abc',
    snapshotHash: 'snap',
    qaPolicyVersion: 'image-qa-v1',
    modelId,
    contractFingerprint: sceneContractFingerprint(baseContract),
    referencePackHash: referencePackFingerprint({ hasLogoBinary: true, logoContentHash: 'logo1' }),
  }

  it('rejects when model changes', () => {
    expect(
      imageQaCacheKeyMatches(
        { ...expected, modelId: 'other' },
        expected,
      ),
    ).toBe(false)
  })

  it('rejects when contract fingerprint changes', () => {
    expect(
      imageQaCacheKeyMatches(
        { ...expected, contractFingerprint: coverContractFingerprint('other') },
        expected,
      ),
    ).toBe(false)
  })

  it('matches full key', () => {
    expect(imageQaCacheKeyMatches(expected, expected)).toBe(true)
  })
})

describe('image qa anti-drift prompts', () => {
  it('system instruction flags narration on image', () => {
    expect(buildImageQaVisionSystemInstruction(null)).toContain('narration')
    expect(buildImageQaVisionSystemInstruction(null)).toContain('mustShow')
  })

  it('user prompt separates narration from screen text', () => {
    const text = buildImageQaVisionUserPrompt({
      assetKind: 'SCENE',
      scriptId: 's1',
      lockVersion: 1,
      snapshotHash: 'h',
      title: 'T',
      sceneNumber: 1,
      contract: {
        sceneNumber: 1,
        title: 'C1',
        narration: 'Narr dài',
        screenText: 'Ngắn',
        mustShow: ['subject'],
        mustNotShow: [],
        equipmentLock: [],
        environmentLock: 'hồ',
        characterLock: 'nam',
        imagePromptEn: 'prompt',
        qaCriteria: [],
      },
      hasLogoReference: false,
      hasCharacterReference: false,
    })
    expect(text).toContain('TTS only')
    expect(text).toContain('screenText only')
  })
})