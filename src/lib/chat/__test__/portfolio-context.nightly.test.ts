import { describe, it, expect } from 'vitest';
import { buildPortfolioSystemPrompt } from '../portfolio-context';
import { careers } from '@/helpers';
import { t } from '@/lib/i18n/t';
import { seeded } from '@/lib/__test__/fuzz';

/**
 * nightly — 인수조건 밖 테스트(AC-ID 없음). 사유: 무작위 질의 탐색이라 매 실행 입력이 바뀐다.
 * API 경계: 해당 없음 — 프롬프트 조립만 본다(LLM 호출 없음). 셀렉터: 해당 없음(비-DOM).
 * 고정 사례는 portfolio-context.test.ts의 [AC-5.26]·[AC-5.29]가 본다. 예산 수치는 [AC-5.29]의 인수조건 값이다(ADR 0008).
 */
const DETAILS_HEADER = '# Details (loaded for this question)';
const CORE_SECTIONS = [
  '# Profile',
  '# Skills',
  '# Career (index)',
  '# Personal Projects',
  '# Presentations & Articles',
  '# Personal Study (tech blog archive — index)',
  '# FAQ (verified answers',
];
const BUDGETS = { ko: 3600, en: 6120 } as const;
const ITERATIONS = 400;

/** 데이터의 실제 용어(회사명 양 언어·기술명·항목 id) — 실제 질문처럼 여러 항목이 한꺼번에 걸리게 해 예산을 압박한다 */
const VOCAB = [
  ...careers.flatMap((career) => [
    career.slug,
    t('ko', `career.companies.${career.slug}.title`),
    t('en', `career.companies.${career.slug}.title`),
    ...career.techStack,
    ...career.items.map((item) => item.id),
  ]),
  '프론트엔드',
  'frontend',
  '테스트',
  'test',
  '성능',
  'performance',
  '개선',
  '도입',
];
const NOISE = ['오늘', '날씨', '그거', '알려줘', 'hello', '?', '!!'];

/** portfolio-context.test.ts와 같은 측정 — Details 본문을 후보 블록 단위로 나눈다 */
function detailBlocks(prompt: string): string[] {
  const index = prompt.indexOf(DETAILS_HEADER);
  if (index === -1) return [];
  return prompt
    .slice(index + DETAILS_HEADER.length)
    .split('\n\n')
    .map((block) => block.trim())
    .filter(Boolean);
}

describe('챗 시스템 프롬프트 예산 (fuzz)', () => {
  it('fuzz — 무작위 질의에서도 Details 총량은 로케일 예산 이하이고 core 섹션은 그대로다', { tags: ['nightly'] }, () => {
    const rng = seeded('prompt-budget');
    let loaded = 0;

    for (let i = 0; i < ITERATIONS; i++) {
      const locale = rng.pick(['ko', 'en'] as const);
      const query = Array.from({ length: rng.int(16) }, () => rng.pick(rng.next() < 0.8 ? VOCAB : NOISE)).join(' ');
      const detail = `locale=${locale} query=${JSON.stringify(query)}`;

      const prompt = buildPortfolioSystemPrompt(locale, query);
      const total = detailBlocks(prompt).reduce((sum, block) => sum + block.length, 0);
      if (total > 0) loaded++;

      expect(total, rng.note(detail)).toBeLessThanOrEqual(BUDGETS[locale]);
      for (const header of CORE_SECTIONS) {
        expect(prompt, rng.note(`${detail} ${header}`)).toContain(header);
      }
      expect(buildPortfolioSystemPrompt(locale, query), rng.note(detail)).toBe(prompt);
    }

    // 빈 탐색 방지 — Details가 한 번도 안 실렸다면 어휘가 셀렉터에 걸리지 않은 것이고, 위 단언은 공허하다
    expect(loaded).toBeGreaterThan(0);
  });
});
