import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { CareerResponseCard } from '../CareerResponseCard';
import { I18nProvider } from '@/lib/i18n/provider';
import { t } from '@/lib/i18n/t';
import { careers } from '@/helpers';

/**
 * 챗 답변 아래에 붙는 경력 카드 묶음(A2UI). 어떤 질문에 붙는지는 A2UICards [AC-5.17]이,
 * stagger 클래스 범위 결함은 [AC-5.18]이 본다 — 여기서는 카드 자체의 내용·링크 계약을 본다.
 *
 * 오라클: 회사 순서·기술 스택은 데이터(careers), 문구는 i18n, 상세 경로는 로케일 규칙(`/` = ko, `/en` = en)이다.
 *   경로는 localizedPath를 재사용하지 않고 리터럴로 적는다 — 그 함수가 틀려도 함께 초록이 되지 않게.
 * API 경계: 해당 없음(네트워크 없음).
 * 셀렉터: 1 getAllByRole('link', { name: 상세 보기 }) — 카드마다 같은 이름이라 데이터 순서와 짝지어 본다.
 *   4 getByText — 기술 배지는 role 없는 표시 텍스트다(1~3 불가).
 */
const renderCard = (locale: 'ko' | 'en') =>
  render(
    <I18nProvider locale={locale}>
      <CareerResponseCard />
    </I18nProvider>
  );

describe('CareerResponseCard', () => {
  it('[AC-29.1] 회사마다 카드가 데이터 순서대로 있고 상세 링크는 화면 로케일의 경력 페이지다', { tags: ['regression', 'nightly'] }, () => {
    for (const locale of ['ko', 'en'] as const) {
      const view = renderCard(locale);
      const links = screen.getAllByRole('link', { name: t(locale, 'career.details') });

      expect(links.map((link) => link.getAttribute('href'))).toEqual(
        careers.map((career) => (locale === 'ko' ? `/career/${career.slug}` : `/en/career/${career.slug}`))
      );
      for (const career of careers) {
        expect(screen.getByText(t(locale, `career.companies.${career.slug}.title`))).toBeInTheDocument();
      }
      view.unmount();
    }
  });

  it('[AC-29.2] 기술 배지는 회사당 앞에서부터 최대 6개만 보인다', { tags: ['regression', 'nightly'] }, () => {
    const crowded = careers.find((career) => career.techStack.length > 6)!;
    // 빈 탐색 방지 — 6개를 넘는 회사가 없으면 상한을 검증할 수 없다
    expect(crowded).toBeDefined();

    renderCard('ko');
    const card = screen
      .getByText(t('ko', `career.companies.${crowded.slug}.title`))
      .closest('.apple-surface') as HTMLElement; // 9 locator 사유: 카드 컨테이너에 role·이름이 없다(1~8 불가). 결합 비용: 레이아웃 클래스명.

    for (const tech of crowded.techStack.slice(0, 6)) expect(within(card).getByText(tech)).toBeInTheDocument();
    for (const tech of crowded.techStack.slice(6)) expect(within(card).queryByText(tech)).not.toBeInTheDocument();
  });
});
