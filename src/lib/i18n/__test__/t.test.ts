import { describe, it, expect, afterEach, vi } from 'vitest';
import { t, tList, hasTranslation } from '../t';
import ko from '../ko.json';
import en from '../en.json';

/**
 * API 경계: 해당 없음. 셀렉터: 해당 없음(비-DOM).
 *
 * [AC-8.4]·[AC-8.5]의 치환/폴백 경로는 실제 사전으로 만들 수 없다 — ko/en 파리티는 i18n-guard R6가
 * 빌드에서 강제하므로 "en에만 없는 키"가 존재하지 않고, 자리표시자를 가진 배열도 없다.
 * 그래서 그 두 경우만 부분 사전을 모듈 double로 주입한다(검증 대상은 t.ts의 해석 규칙이지 사전 내용이 아니다).
 */

async function loadWithDictionaries(dicts: { ko: unknown; en: unknown }) {
  vi.resetModules();
  vi.doMock('../ko.json', () => ({ default: dicts.ko }));
  vi.doMock('../en.json', () => ({ default: dicts.en }));
  return import('../t');
}

afterEach(() => {
  vi.doUnmock('../ko.json');
  vi.doUnmock('../en.json');
  vi.resetModules();
});

describe('t — 키 해석', () => {
  it('[AC-8.1] 점 경로로 중첩 문자열을 로케일별로 해석한다', { tags: ['regression', 'nightly'] }, () => {
    expect(t('ko', 'nav.tab.chat')).toBe(ko.nav.tab.chat);
    expect(t('en', 'nav.tab.chat')).toBe(en.nav.tab.chat);
    // 같은 키가 언어별로 실제로 다른 값이어야 "로케일별 해석"이 의미가 있다
    expect(ko.nav.tab.chat).not.toBe(en.nav.tab.chat);
  });

  it('[AC-8.2] 없는 키와 문자열이 아닌 리프는 키 문자열을 그대로 반환한다', { tags: ['regression', 'nightly'] }, () => {
    expect(t('ko', 'career.companies.nope.title')).toBe('career.companies.nope.title');
    // 객체 리프
    expect(t('ko', 'career.companies.wadiz')).toBe('career.companies.wadiz');
    // 배열 리프
    expect(t('ko', 'career.companies.wadiz.items.msw.points')).toBe('career.companies.wadiz.items.msw.points');
  });

  it('[AC-8.3] {name} 자리표시자를 치환하고 넘기지 않은 자리표시자는 남긴다', { tags: ['regression', 'nightly'] }, () => {
    const template = ko.career.more;
    expect(template).toContain('{count}');

    expect(t('ko', 'career.more', { count: 3 })).toBe(template.split('{count}').join('3'));
    expect(t('ko', 'career.more', { other: 1 })).toBe(template);
  });

  it('[AC-8.4] 알 수 없는 로케일은 ko로, en에 없는 키는 ko 원문으로 폴백한다', { tags: ['regression', 'nightly'] }, async () => {
    expect(t('fr', 'nav.tab.chat')).toBe(ko.nav.tab.chat);

    const isolated = await loadWithDictionaries({
      ko: { greet: { hello: '안녕하세요', bye: '안녕히 가세요' } },
      en: { greet: { hello: 'Hello' } },
    });
    expect(isolated.t('en', 'greet.hello' as never)).toBe('Hello');
    expect(isolated.t('en', 'greet.bye' as never)).toBe('안녕히 가세요');
  });
});

describe('tList · hasTranslation', () => {
  it('[AC-8.5] tList는 배열을 문자열 배열로 돌려주고 치환하며, 배열이 아니면 빈 배열이다', { tags: ['regression', 'nightly'] }, async () => {
    expect(tList('ko', 'about.descriptions')).toEqual(ko.about.descriptions);
    expect(tList('ko', 'about.descriptions').length).toBeGreaterThan(0);
    expect(tList('ko', 'career.companies.wadiz.title')).toEqual([]);
    expect(tList('ko', 'career.companies.nope.items')).toEqual([]);

    const isolated = await loadWithDictionaries({
      ko: { list: ['{n}개', '고정'] },
      en: { list: ['{n} items', 'fixed'] },
    });
    expect(isolated.tList('en', 'list' as never, { n: 2 })).toEqual(['2 items', 'fixed']);
  });

  it('[AC-8.6] hasTranslation은 문자열·배열 키에 참, 없는 키에 거짓이다', { tags: ['regression', 'nightly'] }, () => {
    expect(hasTranslation('ko', 'nav.tab.chat')).toBe(true);
    expect(hasTranslation('en', 'about.descriptions')).toBe(true);
    // 선택 항목 분기의 실제 사례: linkTitle이 있는 항목과 없는 항목
    expect(hasTranslation('ko', 'career.companies.wadiz.items.msw.linkTitle')).toBe(true);
    expect(hasTranslation('ko', 'career.companies.wadiz.items.fullstack-devops.linkTitle')).toBe(false);
  });
});
