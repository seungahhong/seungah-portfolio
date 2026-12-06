import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { LanguageToggle } from '../LanguageToggle';
import { I18nProvider } from '@/lib/i18n/provider';
import { t } from '@/lib/i18n/t';
import type { Locale } from '@/lib/i18n/constants';

/**
 * API 경계: ② 모듈 double — next/navigation usePathname. 실제 이동은 E2E [AC-3.1]~[AC-3.3].
 * 셀렉터: 1 getByRole('link', { name }).
 */
const { path } = vi.hoisted(() => ({ path: { current: '/' } }));
vi.mock('next/navigation', () => ({ usePathname: () => path.current }));

function toggleAt(locale: Locale, pathname: string) {
  path.current = pathname;
  const view = render(
    <I18nProvider locale={locale}>
      <LanguageToggle />
    </I18nProvider>
  );
  const link = screen.getByRole('link', { name: t(locale, 'lang.switchTo') });
  return { link, unmount: view.unmount };
}

describe('LanguageToggle', () => {
  it('[AC-3.7] 같은 문서의 영어 URL로 가는 링크이고 hrefLang·lang이 en이다', { tags: ['regression', 'nightly'] }, () => {
    const { link } = toggleAt('ko', '/career/wadiz');
    expect(link).toHaveAttribute('href', '/en/career/wadiz');
    // 상태 토글이 아니라 링크여야 크롤러가 언어 쌍을 따라간다(references/i18n.md)
    expect(link).toHaveAttribute('hreflang', 'en');
    expect(link).toHaveAttribute('lang', 'en');
    expect(link).toHaveTextContent(t('ko', 'lang.toggle'));
  });

  it('[AC-3.8] 영어 페이지에서는 같은 문서의 한국어 URL로 간다', { tags: ['regression', 'nightly'] }, () => {
    const home = toggleAt('en', '/en');
    expect(home.link).toHaveAttribute('href', '/');
    expect(home.link).toHaveAttribute('hreflang', 'ko');
    home.unmount();

    const detail = toggleAt('en', '/en/career/hancom');
    expect(detail.link).toHaveAttribute('href', '/career/hancom');
  });
});
