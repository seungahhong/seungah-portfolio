import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import FaqSection from '../FaqSection';
import { t } from '@/lib/i18n/t';
import { experienceYears, faqIds } from '@/helpers';
import { faqAnswerParams } from '@/lib/seo/config';

/** API 경계: 해당 없음. 셀렉터: 1 getByRole('region' | 'heading' | 'link'), 4 getByText. */
const questionsOf = (locale: 'ko' | 'en') => faqIds.map((id) => t(locale, `faq.items.${id}.question`));

describe('FaqSection', () => {
  it('[AC-20.1] 질문을 faqIds 순서로 보이고 첫 질문만 펼쳐 둔다', { tags: ['regression', 'nightly'] }, () => {
    render(<FaqSection locale="ko" />);
    const headings = within(screen.getByRole('region', { name: t('ko', 'faq.title') })).getAllByRole('heading', { level: 3 });
    expect(headings.map((h) => h.textContent)).toEqual(questionsOf('ko'));

    const open = headings.map((h) => h.closest('details')!.open);
    expect(open).toEqual(faqIds.map((_, i) => i === 0));
  });

  it('[AC-20.2] 접힌 답변도 DOM에 있고 데이터 수치로 치환돼 자리표시자가 없다', { tags: ['regression', 'nightly'] }, () => {
    render(<FaqSection locale="en" />);
    const region = screen.getByRole('region', { name: t('en', 'faq.title') });
    const params = faqAnswerParams('en');

    // 크롤러가 추출해야 하므로 접힘 여부와 무관하게 답변 본문이 있어야 한다(references/seo-geo.md)
    for (const id of faqIds) expect(within(region).getByText(t('en', `faq.items.${id}.answer`, params))).toBeInTheDocument();
    expect(region.textContent).not.toMatch(/\{\w+\}/);
    expect(region.textContent).toContain(`${experienceYears}`);
  });

  it('[AC-20.3] 딥링크는 summary 밖에 있어 질문의 접근성 이름에 섞이지 않는다', { tags: ['regression', 'nightly'] }, () => {
    render(<FaqSection locale="ko" />);
    faqIds.forEach((id, i) => {
      const question = questionsOf('ko')[i];
      const anchor = screen.getByRole('link', { name: question });
      expect(anchor).toHaveAttribute('href', `#faq-${id}`);
      expect(anchor.closest('summary')).toBeNull();
      // summary 안에는 질문 문구만 있다 — 링크가 섞이면 질문이 두 번 읽힌다
      expect(screen.getByRole('heading', { level: 3, name: question }).closest('summary')!.textContent).toBe(question);
    });
  });
});
