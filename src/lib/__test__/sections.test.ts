import { describe, it, expect } from 'vitest';
import { SECTIONS, isSectionId, sectionPath } from '../sections';

/** API 경계: 해당 없음. 셀렉터: 해당 없음(비-DOM). */

describe('홈 섹션 목록', () => {
  it('[AC-6.3] 목차 순서는 about→career→projects→study→faq→contact이고 chat이 없다', { tags: ['regression', 'nightly'] }, () => {
    expect(SECTIONS.map((section) => section.id)).toEqual([
      'about',
      'career',
      'projects',
      'study',
      'faq',
      'contact',
    ]);
    // 섹션 이동과 챗 탭이 `?tab=`을 공유하므로 섹션 id에 chat이 끼면 탭과 충돌한다(sections.ts 주석)
    expect(SECTIONS.some((section) => (section.id as string) === 'chat')).toBe(false);
  });

  it('[AC-6.4] isSectionId는 섹션 id에만 참이고 chat·null·빈 값에는 거짓이다', { tags: ['regression', 'nightly'] }, () => {
    for (const { id } of SECTIONS) expect(isSectionId(id)).toBe(true);
    expect(isSectionId('chat')).toBe(false);
    expect(isSectionId('portfolio')).toBe(false);
    expect(isSectionId('')).toBe(false);
    expect(isSectionId(null)).toBe(false);
    expect(isSectionId(undefined)).toBe(false);
  });

  it('[AC-6.5] sectionPath는 로케일 접두사 뒤에 ?tab=을 붙인다', { tags: ['regression', 'nightly'] }, () => {
    expect(sectionPath('ko', 'about')).toBe('/?tab=about');
    // `/en/?tab=`처럼 슬래시가 하나 더 붙으면 다른 URL이 된다
    expect(sectionPath('en', 'about')).toBe('/en?tab=about');
    expect(sectionPath('en', 'contact')).toBe('/en?tab=contact');
  });
});
