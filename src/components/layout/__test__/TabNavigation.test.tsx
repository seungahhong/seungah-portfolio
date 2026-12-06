import { describe, it, expect, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TabNavigation } from '../TabNavigation';
import { TabProvider } from '@/components/providers/TabContext';
import { I18nProvider } from '@/lib/i18n/provider';
import { t } from '@/lib/i18n/t';

/**
 * API 경계: ② 모듈 double — next/navigation의 useRouter(프레임워크 경계, 네트워크 아님).
 * URL 동기화 계약은 TabContext.test.tsx가 본다. 실제 브라우저 키보드 이동은 E2E [AC-1.11].
 * 셀렉터: 1 getByRole('tab' | 'tablist').
 */
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn(), prefetch: vi.fn() }) }));

function renderTabs() {
  window.history.replaceState(null, '', '/');
  render(
    <I18nProvider locale="ko">
      <TabProvider>
        <TabNavigation />
      </TabProvider>
    </I18nProvider>
  );
  return {
    portfolio: screen.getByRole('tab', { name: t('ko', 'nav.tab.portfolio') }),
    chat: screen.getByRole('tab', { name: t('ko', 'nav.tab.chat') }),
  };
}

const expectActive = (active: HTMLElement, inactive: HTMLElement) => {
  expect(active).toHaveAttribute('aria-selected', 'true');
  expect(active).toHaveAttribute('tabindex', '0');
  expect(inactive).toHaveAttribute('aria-selected', 'false');
  expect(inactive).toHaveAttribute('tabindex', '-1');
};

describe('TabNavigation', () => {
  it('[AC-1.1] 탭은 포트폴리오→AI 채팅 순이고 활성 탭만 선택·포커스 가능하다', { tags: ['regression', 'nightly'] }, () => {
    const { portfolio, chat } = renderTabs();

    expect(screen.getByRole('tablist', { name: t('ko', 'nav.tablist') })).toBeInTheDocument();
    // 포트폴리오가 첫 번째이자 기본값 — 크롤러가 첫 화면에서 본문을 읽게 한다(ADR 0003)
    expect(screen.getAllByRole('tab')).toEqual([portfolio, chat]);
    expectActive(portfolio, chat);
    expect(portfolio).toHaveAttribute('aria-controls', 'tabpanel-portfolio');
    expect(chat).toHaveAttribute('aria-controls', 'tabpanel-chat');
  });

  it('[AC-1.2] 탭을 누르면 그 탭이 활성화된다', { tags: ['smoke', 'regression', 'nightly'] }, async () => {
    const user = userEvent.setup();
    const { portfolio, chat } = renderTabs();

    await user.click(chat);
    expectActive(chat, portfolio);
    await user.click(portfolio);
    expectActive(portfolio, chat);
  });

  it('[AC-1.3] 방향키는 다음·이전 탭으로 순환 이동하고 포커스도 옮긴다', { tags: ['regression', 'nightly'] }, async () => {
    const user = userEvent.setup();
    const { portfolio, chat } = renderTabs();
    portfolio.focus();

    await user.keyboard('{ArrowRight}');
    expectActive(chat, portfolio);
    expect(chat).toHaveFocus();

    // 마지막에서 다음은 처음으로
    await user.keyboard('{ArrowDown}');
    expectActive(portfolio, chat);
    expect(portfolio).toHaveFocus();

    // 처음에서 이전은 마지막으로
    await user.keyboard('{ArrowLeft}');
    expectActive(chat, portfolio);
    expect(chat).toHaveFocus();

    await user.keyboard('{ArrowUp}');
    expectActive(portfolio, chat);
  });

  it('[AC-1.12] 탭은 크롤러가 따라갈 수 있는 링크(a[href])이고 로케일 홈·?tab=chat을 가리킨다', { tags: ['smoke', 'regression', 'nightly'] }, () => {
    const { portfolio, chat } = renderTabs();

    // <button>은 Googlebot이 링크로 따라가지 않는다 — 챗 진입점이 정적 HTML에서 사라진다
    expect(portfolio.tagName).toBe('A');
    expect(chat.tagName).toBe('A');
    expect(portfolio).toHaveAttribute('href', '/');
    expect(chat).toHaveAttribute('href', '/?tab=chat');
  });

  it('[AC-1.13] 탭 클릭은 페이지를 이동하지 않고, 수정자 키 클릭은 브라우저 기본 동작(새 탭)에 맡긴다', { tags: ['regression', 'nightly'] }, () => {
    const { portfolio, chat } = renderTabs();

    const plain = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
    act(() => {
      chat.dispatchEvent(plain);
    });
    expect(plain.defaultPrevented).toBe(true);
    expectActive(chat, portfolio);

    const withMeta = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, metaKey: true });
    act(() => {
      portfolio.dispatchEvent(withMeta);
    });
    expect(withMeta.defaultPrevented).toBe(false);
  });

  it('[AC-1.4] Home·End는 첫·마지막 탭으로 이동한다', { tags: ['regression', 'nightly'] }, async () => {
    const user = userEvent.setup();
    const { portfolio, chat } = renderTabs();
    portfolio.focus();

    await user.keyboard('{End}');
    expectActive(chat, portfolio);
    expect(chat).toHaveFocus();

    await user.keyboard('{Home}');
    expectActive(portfolio, chat);
    expect(portfolio).toHaveFocus();
  });
});
