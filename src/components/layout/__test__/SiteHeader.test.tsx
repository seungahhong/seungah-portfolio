import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SiteHeader } from '../SiteHeader';
import { TabProvider } from '@/components/providers/TabContext';
import { I18nProvider } from '@/lib/i18n/provider';
import { t } from '@/lib/i18n/t';
import type { Locale } from '@/lib/i18n/constants';

/**
 * API 경계: ② 모듈 double — next/navigation(usePathname·useRouter). next-themes는 Provider 없이 기본 컨텍스트로 돈다.
 * jsdom에 없는 IntersectionObserver·matchMedia는 SectionNav가 마운트될 때만 필요해 빈 대역을 둔다.
 * 셀렉터: 1 getByRole('tablist' | 'navigation' | 'link' | 'tab').
 */
const { path } = vi.hoisted(() => ({ path: { current: '/' } }));
vi.mock('next/navigation', () => ({
  usePathname: () => path.current,
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), prefetch: vi.fn() }),
}));

beforeEach(() => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    }
  );
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
});
afterEach(() => vi.unstubAllGlobals());

function renderHeader(locale: Locale, pathname: string) {
  path.current = pathname;
  window.history.replaceState(null, '', pathname);
  return render(
    <I18nProvider locale={locale}>
      <TabProvider>
        <SiteHeader />
      </TabProvider>
    </I18nProvider>
  );
}

describe('SiteHeader', () => {
  it('[AC-22.1] 홈에서는 탭 목록을, 상세 페이지에서는 로케일 홈으로 가는 돌아가기 링크를 보인다', { tags: ['regression', 'nightly'] }, () => {
    for (const [locale, home] of [['ko', '/'], ['en', '/en']] as const) {
      const homeView = renderHeader(locale, home);
      expect(screen.getByRole('tablist')).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: t(locale, 'nav.backToPortfolio') })).not.toBeInTheDocument();
      homeView.unmount();

      const detail = renderHeader(locale, locale === 'ko' ? '/career/wadiz' : '/en/career/wadiz');
      expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
      expect(screen.getByRole('link', { name: t(locale, 'nav.backToPortfolio') })).toHaveAttribute('href', home);
      detail.unmount();
    }
  });

  it('[AC-22.2] 섹션 목차는 홈의 포트폴리오 탭에서만 보이고 챗 탭으로 바꾸면 사라진다', { tags: ['regression', 'nightly'] }, async () => {
    const user = userEvent.setup();
    const sections = { name: t('ko', 'nav.sections') };

    const home = renderHeader('ko', '/');
    expect(screen.getByRole('navigation', sections)).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: t('ko', 'nav.tab.chat') }));
    expect(screen.queryByRole('navigation', sections)).not.toBeInTheDocument();
    home.unmount();

    renderHeader('ko', '/career/hancom');
    expect(screen.queryByRole('navigation', sections)).not.toBeInTheDocument();
  });

  it('[AC-22.3] 첫 링크는 본문(#main-content)으로 건너뛰는 스킵 링크다', { tags: ['regression', 'nightly'] }, () => {
    renderHeader('en', '/en');
    const [first] = screen.getAllByRole('link');
    expect(first).toHaveAccessibleName(t('en', 'nav.skipToContent'));
    expect(first).toHaveAttribute('href', '#main-content');
  });
});
