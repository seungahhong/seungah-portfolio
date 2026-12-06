import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { TabContentWrapper } from '../TabContentWrapper';
import { TabNavigation } from '../TabNavigation';
import { TabProvider } from '@/components/providers/TabContext';
import { I18nProvider } from '@/lib/i18n/provider';
import { t } from '@/lib/i18n/t';
import type { Locale } from '@/lib/i18n/constants';
import available from '@/components/chat/__test__/fixtures/chat.get.200.available-true.json';

/**
 * API 경계: ① MSW — 이 저장소의 /api/chat(GET 가용성·POST 스트림). fixture는 내부 라우트 코드 유도 [실측 캡처 아님].
 *          ② next/navigation useRouter double.
 * 셀렉터: 1 getByRole('tab' | 'tabpanel' | 'textbox' | 'heading'), 4 getByText(대화 내용).
 * jsdom에는 CSS가 없어 Tailwind `hidden`이 실제로 숨기지 않는다 — 숨김 메커니즘(클래스)을 직접 단언한다.
 */
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn(), prefetch: vi.fn() }) }));

const CHAT = new URL('/api/chat', window.location.origin).toString();
const server = setupServer(
  http.get(CHAT, () => HttpResponse.json(available)),
  http.post(CHAT, () => new HttpResponse('포트폴리오 도우미 응답입니다', { headers: { 'content-type': 'text/plain' } }))
);
beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function renderShell({ context = 'ko', server: serverLocale = 'ko' }: { context?: Locale; server?: Locale } = {}) {
  window.history.replaceState(null, '', '/');
  render(
    <I18nProvider locale={context}>
      <TabProvider>
        <TabNavigation />
        <TabContentWrapper locale={serverLocale}>
          <p>포트폴리오 본문</p>
        </TabContentWrapper>
      </TabProvider>
    </I18nProvider>
  );
  return {
    portfolioTab: screen.getByRole('tab', { name: t(context, 'nav.tab.portfolio') }),
    chatTab: screen.getByRole('tab', { name: t(context, 'nav.tab.chat') }),
    portfolioPanel: screen.getByRole('tabpanel', { name: t(context, 'nav.tab.portfolio') }),
    chatPanel: screen.getByRole('tabpanel', { name: t(context, 'nav.tab.chat') }),
  };
}

describe('TabContentWrapper', () => {
  it('[AC-1.5] 두 패널은 항상 DOM에 있고 비활성 패널만 hidden으로 감춘다', { tags: ['regression', 'nightly'] }, async () => {
    const user = userEvent.setup();
    const { chatTab, portfolioPanel, chatPanel } = renderShell();

    expect(portfolioPanel).not.toHaveClass('hidden');
    expect(chatPanel).toHaveClass('hidden');

    await user.click(chatTab);
    expect(chatPanel).not.toHaveClass('hidden');
    expect(portfolioPanel).toHaveClass('hidden');
    // 숨겨져도 본문은 DOM에 남는다 — 크롤러가 항상 읽을 수 있어야 한다
    expect(screen.getByText('포트폴리오 본문')).toBeInTheDocument();
  });

  it('[AC-1.6] 탭을 오가도 챗 대화가 보존된다', { tags: ['regression', 'nightly'] }, async () => {
    const user = userEvent.setup();
    const { chatTab, portfolioTab } = renderShell();

    await user.click(chatTab);
    await user.type(screen.getByRole('textbox'), '와디즈 경력 알려줘{Enter}');
    expect(await screen.findByText('포트폴리오 도우미 응답입니다')).toBeInTheDocument();

    await user.click(portfolioTab);
    await user.click(chatTab);
    expect(screen.getByText('와디즈 경력 알려줘')).toBeInTheDocument();
    expect(screen.getByText('포트폴리오 도우미 응답입니다')).toBeInTheDocument();
  });

  it('[AC-1.7] 챗 탭은 컨텍스트가 아니라 서버가 정한 로케일로 그려진다', { tags: ['regression', 'nightly'] }, () => {
    renderShell({ context: 'ko', server: 'en' });
    expect(screen.getByRole('heading', { name: t('en', 'chat.tab.welcomeTitle') })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: t('ko', 'chat.tab.welcomeTitle') })).not.toBeInTheDocument();
  });
});
