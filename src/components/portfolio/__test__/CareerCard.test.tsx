import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import CareerCard from '../CareerCard';
import { t } from '@/lib/i18n/t';
import { getCareerDetail } from '@/helpers';
import type { Locale } from '@/lib/i18n/constants';

/** API 경계: 해당 없음. 셀렉터: 1 getByRole('article' | 'link' | 'listitem'), 4 getByText. */
const PREVIEW = 4;
const TECH = 8;

function renderCard(slug: string, locale: Locale) {
  const career = getCareerDetail(slug)!;
  const view = render(<CareerCard career={career} locale={locale} />);
  return { career, card: within(screen.getByRole('article')), unmount: view.unmount };
}

/** `career.more` 문구 모양 — 숫자 자리를 아무 수로 바꾼 정규식 */
const moreText = (locale: Locale) =>
  new RegExp(`^${t(locale, 'career.more').replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace('{count}', '\\d+')}$`);

describe('CareerCard', () => {
  it('[AC-17.1] 카드 제목과 상세 보기는 로케일 상세 경로로 간다', { tags: ['regression', 'nightly'] }, () => {
    const { card } = renderCard('wadiz', 'en');
    expect(card.getByRole('link', { name: t('en', 'career.companies.wadiz.title') })).toHaveAttribute('href', '/en/career/wadiz');
    expect(card.getByRole('link', { name: t('en', 'career.details') })).toHaveAttribute('href', '/en/career/wadiz');
    expect(card.getByAltText(t('en', 'career.companies.wadiz.logoAlt'))).toBeInTheDocument();
  });

  it('[AC-17.2] 대표 항목은 앞에서 4개까지만 해시 링크로 보이고, 나머지 수를 알린다', { tags: ['regression', 'nightly'] }, () => {
    const { career, card } = renderCard('wadiz', 'ko');
    expect(career.items.length).toBeGreaterThan(PREVIEW);

    const highlights = card.getAllByRole('listitem').map((li) => within(li).getByRole('link'));
    expect(highlights.map((link) => link.getAttribute('href'))).toEqual(
      career.items.slice(0, PREVIEW).map((item) => `/career/wadiz#${item.id}`)
    );
    expect(highlights.map((link) => link.textContent)).toEqual(
      career.items.slice(0, PREVIEW).map((item) => t('ko', `career.companies.wadiz.items.${item.id}.title`))
    );
    expect(card.getByText(t('ko', 'career.more', { count: career.items.length - PREVIEW }))).toBeInTheDocument();
  });

  it('[AC-17.3] 기술 배지는 앞에서 8개까지만 보이고, 항목이 4개 이하면 나머지 안내가 없다', { tags: ['regression', 'nightly'] }, () => {
    const wadiz = renderCard('wadiz', 'ko');
    expect(wadiz.career.techStack.length).toBeGreaterThan(TECH);
    for (const tech of wadiz.career.techStack.slice(0, TECH)) expect(wadiz.card.getByText(tech)).toBeInTheDocument();
    expect(wadiz.card.queryByText(wadiz.career.techStack[TECH])).not.toBeInTheDocument();
    wadiz.unmount();

    const hancom = renderCard('hancom', 'en');
    expect(hancom.career.items.length).toBeLessThanOrEqual(PREVIEW);
    expect(hancom.card.queryByText(moreText('en'))).not.toBeInTheDocument();
  });
});
