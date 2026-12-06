import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { A2UICards } from '../A2UICards';
import { I18nProvider } from '@/lib/i18n/provider';
import { t } from '@/lib/i18n/t';
import { careers, profileData } from '@/helpers';

/**
 * API 경계: 해당 없음(키워드 판정은 순수 함수). [AC-5.18]만 ② 모듈 double(@/helpers — 회사 수를 늘린 데이터).
 * 셀렉터: 1 getAllByRole('link'), 6 getByAltText(로고), 4 getByText(배지·이름),
 * 9 locator('[class*="stagger-"]') — [AC-5.18] 사유는 해당 테스트 주석.
 */
afterEach(() => {
  vi.doUnmock('@/helpers');
  vi.resetModules();
});

describe('A2UICards', () => {
  it('[AC-5.17] 경력 질문엔 회사 카드, 프로필 질문엔 프로필 카드를 붙이고 무관하면 아무것도 붙이지 않는다', { tags: ['regression', 'nightly'] }, () => {
    const career = render(
      <I18nProvider locale="en">
        <A2UICards userMessage="Tell me about your Wadiz career" />
      </I18nProvider>
    );
    expect(screen.getAllByRole('link', { name: t('en', 'career.details') }).map((a) => a.getAttribute('href'))).toEqual(
      careers.map((c) => `/en/career/${c.slug}`)
    );
    for (const company of careers) {
      expect(screen.getByAltText(t('en', `career.companies.${company.slug}.logoAlt`))).toBeInTheDocument();
    }
    // 카드의 기술 배지는 회사당 앞에서 6개까지
    const wadiz = careers[0].techStack;
    expect(screen.getByText(wadiz[5])).toBeInTheDocument();
    expect(screen.queryByText(wadiz[6])).not.toBeInTheDocument();
    career.unmount();

    const profile = render(
      <I18nProvider locale="ko">
        <A2UICards userMessage="자기소개 해주세요" />
      </I18nProvider>
    );
    expect(screen.getByText(t('ko', 'profile.name'))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: profileData.email })).toHaveAttribute('href', `mailto:${profileData.email}`);
    expect(screen.getByRole('link', { name: 'GitHub' })).toHaveAttribute('href', profileData.github);
    for (const key of profileData.skillGroupKeys) {
      expect(screen.getByText(t('ko', `about.skillGroups.${key}.label`))).toBeInTheDocument();
    }
    profile.unmount();

    const none = render(<A2UICards userMessage="오늘 날씨 어때요?" />);
    expect(none.container).toBeEmptyDOMElement();
  });

  /**
   * ⚠️ 결함 의심 #3 — `.stagger-1`~`.stagger-6`만 존재한다(CLAUDE.md). CareerResponseCard는 `stagger-${i + 1}`를
   * clamp하지 않아 회사가 7개가 되면 존재하지 않는 `stagger-7`이 붙고 등장 애니메이션 지연이 사라진다.
   *
   * KNOWN DEFECT — `it.fails`: 기대는 그대로 두고 "현재 실패함"을 기록한다(실측: max 7).
   * CareerResponseCard가 `Math.min(i + 1, 6)`으로 고쳐지면 이 테스트가 빨갛게 바뀐다 → 그때 `.fails`를 지운다.
   */
  it.fails('[AC-5.18] 경력 카드의 stagger 클래스는 회사가 늘어도 1~6 안이다', { tags: ['regression', 'nightly'] }, async () => {
    // 9 locator 사유: 애니메이션 지연 클래스에는 role·이름·텍스트가 없다(사다리 1~8 불가).
    // 결합 비용: 클래스명(구현 세부)에 묶이지만, 지키려는 규칙 자체가 "존재하는 클래스명만 쓴다"이다.
    vi.resetModules();
    vi.doMock('@/helpers', async (importOriginal) => {
      const actual = await importOriginal<typeof import('@/helpers')>();
      const seven = Array.from({ length: 7 }, (_, i) => ({ ...actual.careers[i % actual.careers.length], slug: `company-${i}` }));
      return { ...actual, careers: seven };
    });
    const { A2UICards: Cards } = await import('../A2UICards');

    const { container } = render(<Cards userMessage="경력 알려줘" />);
    const indexes = [...container.querySelectorAll('[class*="stagger-"]')].map((el) =>
      Number(/stagger-(\d+)/.exec(el.getAttribute('class') ?? '')?.[1])
    );
    expect(indexes).toHaveLength(7);
    expect(Math.max(...indexes)).toBeLessThanOrEqual(6);
  });
});
