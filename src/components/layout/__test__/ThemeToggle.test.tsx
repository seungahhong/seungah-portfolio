import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderToString } from 'react-dom/server';
import { ThemeToggle } from '../ThemeToggle';
import { I18nProvider } from '@/lib/i18n/provider';
import { t } from '@/lib/i18n/t';

/**
 * API 경계: ② 모듈 double — next-themes useTheme. 이 컴포넌트가 setTheme을 어떻게 부르는지(계약)만 본다.
 * 실제 문서 클래스 전환·새로고침 유지는 E2E [AC-4.1]·[AC-4.2]. 셀렉터: 1 getByRole('button', { name }).
 */
const theme = vi.hoisted(() => ({ resolved: 'light' as string | undefined, setTheme: vi.fn() }));
vi.mock('next-themes', () => ({ useTheme: () => ({ resolvedTheme: theme.resolved, setTheme: theme.setTheme }) }));

const ui = (
  <I18nProvider locale="ko">
    <ThemeToggle />
  </I18nProvider>
);

afterEach(() => theme.setTheme.mockClear());

describe('ThemeToggle', () => {
  it('[AC-4.3] 현재 테마의 반대로 setTheme을 부른다', { tags: ['regression', 'nightly'] }, async () => {
    const user = userEvent.setup();

    theme.resolved = 'dark';
    const dark = render(ui);
    await user.click(screen.getByRole('button', { name: t('ko', 'theme.toggle') }));
    expect(theme.setTheme).toHaveBeenLastCalledWith('light');
    dark.unmount();

    theme.resolved = 'light';
    render(ui);
    await user.click(screen.getByRole('button', { name: t('ko', 'theme.toggle') }));
    expect(theme.setTheme).toHaveBeenLastCalledWith('dark');
  });

  it('[AC-4.4] 서버 렌더에서는 아이콘 없는 자리표시 버튼만 그린다', { tags: ['regression', 'nightly'] }, () => {
    // 서버는 resolvedTheme을 알 수 없다 — 아이콘을 그리면 하이드레이션 마크업이 어긋난다(ThemeToggle 주석)
    theme.resolved = 'dark';
    const html = renderToString(ui);
    expect(html).toContain(`aria-label="${t('ko', 'theme.toggle')}"`);
    expect(html).not.toContain('<svg');
  });
});
