import { describe, it, expect } from 'vitest';
import { buildPortfolioSystemPrompt } from '../portfolio-context';
import { careers, experienceYears, profileData } from '@/helpers';
import { t } from '@/lib/i18n/t';
import { localizedPath } from '@/lib/i18n/constants';
import { blogHomeUrl } from '@/lib/blog';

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
  it('[AC-5.26] 질의가 없으면 core 7개 섹션만 싣고 Details가 없다', { tags: ['regression'] }, () => {
    for (const locale of ['ko', 'en'] as const) {
      const prompt = buildPortfolioSystemPrompt(locale);
      for (const header of CORE_SECTIONS) expect(prompt, `${locale} ${header}`).toContain(header);
      expect(prompt).not.toContain(DETAILS_HEADER);
    }
  });

  it('[AC-5.27] core의 사실은 화면과 같은 데이터에서 온다', { tags: ['regression'] }, () => {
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
  it('[AC-5.28] 질문에 걸린 항목만 Details에 싣는다', { tags: ['regression'] }, () => {
    const body = details(buildPortfolioSystemPrompt('ko', 'MSW 도입 경험이 궁금해요'));

    expect(body).toContain('anchor: /career/wadiz#msw');
    // 무관한 회사 항목은 실리지 않는다 — 실리면 예산을 엉뚱한 데 쓴다
    expect(body).not.toContain('anchor: /career/bluebird#modem-device');
    expect(body).not.toContain('anchor: /career/osstem#');
  });

  it('[AC-5.29] Details 본문 총량은 로케일 예산(ko 3,600자 · en 6,120자) 이하다', { tags: ['regression'] }, () => {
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

  it('[AC-5.30] 항목 제목을 다른 언어로 물어도 같은 항목이 걸린다', { tags: ['regression'] }, () => {
    const koTitle = t('ko', 'career.companies.hancom.items.webhwp.title');
    const enTitle = t('en', 'career.companies.hancom.items.webhwp.title');

    expect(details(buildPortfolioSystemPrompt('en', koTitle))).toContain('anchor: /en/career/hancom#webhwp');
    expect(details(buildPortfolioSystemPrompt('ko', enTitle))).toContain('anchor: /career/hancom#webhwp');
  });

  it('[AC-5.31] en 프롬프트는 영어 문구·영어 블로그 주소·같은 언어로 답하라는 지시를 쓴다', { tags: ['regression'] }, () => {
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
