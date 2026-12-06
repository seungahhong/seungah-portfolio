import { describe, it, expect } from 'vitest';
import { buildPortfolioSystemPrompt } from '../portfolio-context';
import { careers, experienceYears, profileData } from '@/helpers';
import { t } from '@/lib/i18n/t';
import { localizedPath } from '@/lib/i18n/constants';
import { blogHomeUrl } from '@/lib/blog';
import { seeded } from '@/lib/__test__/fuzz';

/**
 * API 경계: 해당 없음 — 프롬프트 조립(Port)만 본다. LLM 호출은 groq.test.ts. 셀렉터: 해당 없음(비-DOM).
 */
const DETAILS_HEADER = '# Details (loaded for this question)';

/** Details 본문을 후보 블록 단위로 나눈다 — 후보 본문은 내부에 빈 줄이 없고 블록 사이만 빈 줄로 이어진다 */
function detailBlocks(prompt: string): string[] {
  const index = prompt.indexOf(DETAILS_HEADER);
  if (index === -1) return [];
  return prompt
    .slice(index + DETAILS_HEADER.length)
    .split('\n\n')
    .map((block) => block.trim())
    .filter(Boolean);
}
const details = (prompt: string) => detailBlocks(prompt).join('\n\n');

const CORE_SECTIONS = [
  '# Profile',
  '# Skills',
  '# Career (index)',
  '# Personal Projects',
  '# Presentations & Articles',
  '# Personal Study (tech blog archive — index)',
  '# FAQ (verified answers',
];

describe('챗 시스템 프롬프트 — core', () => {
  it('[AC-5.26] 질의가 없으면 core 7개 섹션만 싣고 Details가 없다', { tags: ['regression', 'nightly'] }, () => {
    for (const locale of ['ko', 'en'] as const) {
      const prompt = buildPortfolioSystemPrompt(locale);
      for (const header of CORE_SECTIONS) expect(prompt, `${locale} ${header}`).toContain(header);
      expect(prompt).not.toContain(DETAILS_HEADER);
    }
  });

  it('[AC-5.27] core의 사실은 화면과 같은 데이터에서 온다', { tags: ['regression', 'nightly'] }, () => {
    const prompt = buildPortfolioSystemPrompt('ko');

    expect(prompt).toContain(`Experience: ${experienceYears} years across ${careers.length} companies`);
    expect(prompt).toContain(profileData.email);

    // 경력 색인 — 모든 회사의 상세 경로와 모든 항목·업무 앵커가 빠짐없이 있어야
    // "상세가 안 실린 항목은 색인으로 답하라"는 지시가 성립한다
    for (const company of careers) {
      expect(prompt).toContain(localizedPath('ko', `/career/${company.slug}`));
      for (const entry of [...company.items, ...(company.works ?? [])]) {
        expect(prompt, `${company.slug}#${entry.id}`).toContain(`(#${entry.id})`);
      }
    }

    // FAQ 답변의 {years} 등이 치환되지 않으면 챗이 자리표시자를 그대로 인용한다
    const faq = prompt.slice(prompt.indexOf('# FAQ'));
    expect(faq).toContain(String(experienceYears));
    expect(prompt).not.toMatch(/\{[a-z]+\}/);
  });
});

describe('챗 시스템 프롬프트 — 질문별 Details', () => {
  it('[AC-5.28] 질문에 걸린 항목만 Details에 싣는다', { tags: ['regression', 'nightly'] }, () => {
    const body = details(buildPortfolioSystemPrompt('ko', 'MSW 도입 경험이 궁금해요'));

    expect(body).toContain('anchor: /career/wadiz#msw');
    // 무관한 회사 항목은 실리지 않는다 — 실리면 예산을 엉뚱한 데 쓴다
    expect(body).not.toContain('anchor: /career/bluebird#modem-device');
    expect(body).not.toContain('anchor: /career/osstem#');
  });

  it('[AC-5.29] Details 본문 총량은 로케일 예산(ko 3,600자 · en 6,120자) 이하다', { tags: ['regression', 'nightly'] }, () => {
    // 1,800 토큰 × (ko 2.0 / en 3.4 chars per token) — portfolio-context.ts의 예산 정의
    const broad = '와디즈 wadiz 프론트엔드 frontend react typescript 테스트 test 성능 performance 개선';
    const budgets = { ko: 3600, en: 6120 } as const;

    for (const locale of ['ko', 'en'] as const) {
      const blocks = detailBlocks(buildPortfolioSystemPrompt(locale, broad));
      expect(blocks.length, locale).toBeGreaterThan(1);
      const total = blocks.reduce((sum, block) => sum + block.length, 0);
      expect(total, locale).toBeLessThanOrEqual(budgets[locale]);
    }
  });

  it('[AC-5.30] 항목 제목을 다른 언어로 물어도 같은 항목이 걸린다', { tags: ['regression', 'nightly'] }, () => {
    const koTitle = t('ko', 'career.companies.hancom.items.webhwp.title');
    const enTitle = t('en', 'career.companies.hancom.items.webhwp.title');

    expect(details(buildPortfolioSystemPrompt('en', koTitle))).toContain('anchor: /en/career/hancom#webhwp');
    expect(details(buildPortfolioSystemPrompt('ko', enTitle))).toContain('anchor: /career/hancom#webhwp');
  });

  it('[AC-5.31] en 프롬프트는 영어 문구·영어 블로그 주소·같은 언어로 답하라는 지시를 쓴다', { tags: ['regression', 'nightly'] }, () => {
    const en = buildPortfolioSystemPrompt('en');
    expect(en).toContain(t('en', 'profile.headline'));
    expect(en).toContain(t('en', 'career.companies.wadiz.title'));
    expect(en).toContain(`Blog: ${blogHomeUrl('en')}`);
    expect(en).toContain("Respond in the same language as the user's question");

    const ko = buildPortfolioSystemPrompt('ko');
    expect(ko).toContain(`Blog: ${blogHomeUrl('ko')}`);
    expect(ko).toContain('한국어로 질문하면 한국어로');
  });
});

/**
 * nightly 전용 — 인수조건 밖 테스트(AC-ID 없음). 사유: 무작위 질의 탐색이라 매 실행 입력이 바뀐다.
 * API 경계: 해당 없음 — 프롬프트 조립만 본다(LLM 호출 없음). 셀렉터: 해당 없음(비-DOM).
 * 고정 사례는 위 [AC-5.26]·[AC-5.29]가 본다. 예산 수치는 [AC-5.29]의 인수조건 값이다(ADR 0008).
 * 측정(detailBlocks·CORE_SECTIONS)은 위 고정 사례와 같은 것을 쓴다.
 */
describe('챗 시스템 프롬프트 예산 (fuzz)', () => {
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
