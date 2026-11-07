import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { CareerDetailView } from '../CareerDetailView';
import { careers } from '@/helpers';
import { t, tList } from '@/lib/i18n/t';
import type { Locale } from '@/lib/i18n/constants';

/** API 경계: 네트워크 호출 없음. 서버 컴포넌트이며 데이터·i18n만 읽는다. */

/** 항목이 가장 많은 회사를 고른다 — 이미지·직무 meta가 있는 항목이 실제로 렌더돼야 한다 */
const career = [...careers].sort((a, b) => b.items.length - a.items.length)[0];
const base = `career.companies.${career.slug}` as const;

/** 기술내용 섹션의 항목 article들 — 업무내용 섹션의 article(역시 id를 가진다)과 섞이지 않게 region 이름으로 좁힌다 */
function renderItems(locale: Locale) {
  render(<CareerDetailView locale={locale} slug={career.slug} />);
  const region = screen.getByRole('region', { name: t(locale, 'career.section.technical') });
  return within(region).getAllByRole('article');
}

describe('CareerDetailView — 경력 상세 본문', () => {
  it('[AC-39.1] 기술내용 article의 id 목록이 데이터의 항목 id 목록과 순서까지 같다 (URL 해시 계약)', () => {
    // id는 외부 링크의 해시다(/career/wadiz#msw) — 바뀌면 V4(앵커 짝)는 통과해도 외부 링크가 깨진다
    const articles = renderItems('ko');

    expect(articles.map((article) => article.id)).toEqual(career.items.map((item) => item.id));
  });

  it('[AC-39.2] 영어 화면의 meta 직무명은 영어 값이고 한국어 값은 나오지 않는다', () => {
    const roleMetas = career.items.flatMap((item, index) =>
      (item.meta ?? []).filter((meta) => meta.valueKey).map((meta) => ({ index, key: meta.valueKey! }))
    );
    expect(roleMetas.length).toBeGreaterThan(0); // 검사할 대상이 실제로 있어야 이 테스트가 의미가 있다

    const articles = renderItems('en');

    for (const { index, key } of roleMetas) {
      const values = within(articles[index]).getAllByRole('definition').map((dd) => dd.textContent);
      expect(values).toContain(t('en', `career.roles.${key}`));
    }
    for (const { key } of roleMetas) {
      expect(document.body.textContent).not.toContain(t('ko', `career.roles.${key}`));
    }
  });

  it('[AC-39.3] 항목 이미지의 alt는 i18n imageAlts[i]다', () => {
    const withImages = career.items
      .map((item, index) => ({ item, index }))
      .filter(({ item }) => item.images?.length);
    expect(withImages.length).toBeGreaterThan(0);

    const articles = renderItems('ko');

    for (const { item, index } of withImages) {
      const alts = tList('ko', `${base}.items.${item.id}.imageAlts`);
      // alt를 i18n에서 읽는다 — 개수가 모자라면 제목으로 폴백되어 AC를 어긴다
      expect(alts).toHaveLength(item.images!.length);
      for (const alt of alts) {
        expect(within(articles[index]).getByRole('img', { name: alt })).toBeInTheDocument();
      }
    }
  });
});
