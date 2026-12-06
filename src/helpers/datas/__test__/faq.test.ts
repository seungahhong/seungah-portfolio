import { describe, it, expect } from 'vitest';
import { faqIds, faqParams } from '../faq';
import { careers } from '../career';
import ko from '@/lib/i18n/ko.json';
import en from '@/lib/i18n/en.json';

/**
 * faqParams — FAQ 문구의 `{years}` 같은 자리표시자에 주입할 실측값.
 * 문구에 새 자리표시자를 넣고 여기 값을 빠뜨리면 화면·FAQPage JSON-LD·llms.txt·챗에 `{xxx}`가 그대로 새어 나간다.
 * 렌더 결과에서 새는지는 FaqSection [AC-20.2]·llms·schema 테스트가 보고, 여기서는 **원인 쪽 계약**을 본다 —
 * 문구가 쓰는 자리표시자 전부를 faqParams(수치) 또는 faqAnswerParams의 `{slug}Url`(경력 페이지 링크)이 채우는가.
 *
 * 오라클: 두 언어 JSON의 FAQ 문구를 정규식으로 훑은 자리표시자 집합(문구가 정본). 구현 값을 베끼지 않는다.
 * API 경계: 해당 없음. 셀렉터: 해당 없음(비-DOM).
 */
const PLACEHOLDER = /\{(\w+)\}/g;

function placeholdersOf(locale: 'ko' | 'en') {
  const items = (locale === 'ko' ? ko : en).faq.items as Record<string, { question: string; answer: string }>;
  const names = new Set<string>();
  for (const id of faqIds) {
    for (const text of [items[id].question, items[id].answer]) {
      for (const [, name] of text.matchAll(PLACEHOLDER)) names.add(name);
    }
  }
  return names;
}

describe('faqParams', () => {
  it('[AC-25.1] FAQ 문구의 모든 자리표시자는 실측값 또는 실제 경력 페이지 링크로 채워진다', { tags: ['regression', 'nightly'] }, () => {
    const params = faqParams();
    const careerUrls = new Set(careers.map((career) => `${career.slug}Url`));

    for (const locale of ['ko', 'en'] as const) {
      const names = placeholdersOf(locale);
      // 빈 탐색 방지 — 자리표시자가 하나도 안 잡히면 아래 단언은 공허하다
      expect(names.size, locale).toBeGreaterThan(0);

      for (const name of names) {
        const filled = name in params ? params[name] : careerUrls.has(name) ? 'career-url' : undefined;
        expect(filled, `${locale}: {${name}}`).toBeDefined();
        expect(String(filled).trim(), `${locale}: {${name}}`).not.toBe('');
      }
    }
  });
});
