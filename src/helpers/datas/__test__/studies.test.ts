import { describe, it, expect } from 'vitest';
import { studyGroups, studyLinkCount } from '../studies';
import ko from '@/lib/i18n/ko.json';
import en from '@/lib/i18n/en.json';

/**
 * 학습 아카이브 — 데이터에는 링크 id와 블로그 slug만 두고, 제목은 i18n, URL은 로케일별로 조립한다.
 * `studyLinkCount`는 FAQ·About 문구의 `{links}`로 노출되는 인용 가능한 수치다(GEO).
 *
 * 오라클: 링크 수는 데이터가 아니라 **i18n의 링크 제목 수**와 대조한다 — 화면에 실제로 보이는 항목 수가 정본이고,
 * 데이터와 문구 중 한쪽에만 링크를 추가하면 둘이 어긋난다. slug 규칙은 references/i18n.md
 * ("절대 URL이 아니라 blogSlug를 저장 — 영어 페이지에서 한국어 글로 보내지 않기 위해").
 * API 경계: 해당 없음. 셀렉터: 해당 없음(비-DOM).
 */
type Groups = Record<string, { links: Record<string, string> }>;

describe('studies', () => {
  it('[AC-26.1] 아카이브 링크 수는 두 언어 화면의 링크 제목 수와 같다', { tags: ['regression', 'nightly'] }, () => {
    for (const [locale, copy] of [['ko', ko], ['en', en]] as const) {
      const groups = copy.study.groups as Groups;
      const titled = studyGroups.reduce(
        (total, group) => total + group.links.filter((link) => typeof groups[group.id]?.links[link.id] === 'string').length,
        0
      );
      const allTitles = Object.values(groups).reduce((total, group) => total + Object.keys(group.links).length, 0);

      // 데이터의 모든 링크에 제목이 있고, 제목만 있고 데이터가 없는 링크도 없다
      expect(studyLinkCount, locale).toBe(titled);
      expect(studyLinkCount, locale).toBe(allTitles);
    }
  });

  it('[AC-26.2] 링크는 절대 URL이 아니라 블로그 slug로 저장되고 그룹 안에서 id가 겹치지 않는다', { tags: ['regression', 'nightly'] }, () => {
    for (const group of studyGroups) {
      const ids = group.links.map((link) => link.id);
      expect(new Set(ids).size, group.id).toBe(ids.length);

      for (const link of group.links) {
        expect(link.blogSlug, `${group.id}/${link.id}`).not.toMatch(/:\/\/|\//);
        expect(link.blogSlug.trim(), `${group.id}/${link.id}`).not.toBe('');
      }
    }
  });
});
