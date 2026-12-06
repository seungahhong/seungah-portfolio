import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import { render, screen, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { ChatTab } from '../ChatTab';
import { I18nProvider } from '@/lib/i18n/provider';
import { t } from '@/lib/i18n/t';
import { careers } from '@/helpers';
import available from './fixtures/chat.get.200.available-true.json';
import unavailable from './fixtures/chat.get.200.available-false.json';

/**
 * API 경계: ① MSW — 이 저장소의 /api/chat(GET 가용성·POST 스트림). fixture: ③ 내부 라우트 코드 유도 [실측 캡처 아님].
 * 실제 브라우저에서의 챗 왕복은 E2E [AC-5.9]~[AC-5.11]. 셀렉터: 1 getByRole('textbox' | 'button' | 'link' | 'heading'), 4 getByText.
 */
const CHAT = new URL('/api/chat', window.location.origin).toString();
const server = setupServer();
beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
  // 메시지가 쌓이면 맨 아래로 스크롤한다 — jsdom에는 scrollIntoView가 없다
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const reply = (text: string) =>
  http.post(CHAT, () => new HttpResponse(text, { headers: { 'content-type': 'text/plain; charset=utf-8' } }));

function renderTab() {
  return render(
    <I18nProvider locale="ko">
      <ChatTab locale="ko" />
    </I18nProvider>
  );
}

describe('ChatTab', () => {
  it('[AC-5.14] 챗을 쓸 수 없으면 비활성 안내를 띄우고 입력을 막는다', { tags: ['regression', 'nightly'] }, async () => {
    server.use(http.get(CHAT, () => HttpResponse.json(unavailable)));
    const off = renderTab();
    expect(await screen.findByText(t('ko', 'chat.unavailable'))).toBeInTheDocument();
    expect(screen.getByRole('textbox')).toBeDisabled();
    off.unmount();

    let answered = false;
    server.use(
      http.get(CHAT, () => {
        answered = true;
        return HttpResponse.json(available);
      })
    );
    renderTab();
    // 가용성 응답을 받은 뒤에도 입력이 열려 있어야 한다 — 응답 처리(json 파싱 → setState)까지 흘려보낸다
    await waitFor(() => expect(answered).toBe(true));
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(screen.queryByText(t('ko', 'chat.unavailable'))).not.toBeInTheDocument();
    expect(screen.getByRole('textbox')).toBeEnabled();
  });

  it('[AC-5.15] 추천 질문을 누르면 대화가 시작되고 응답이 나타난다', { tags: ['regression', 'nightly'] }, async () => {
    const user = userEvent.setup();
    server.use(http.get(CHAT, () => HttpResponse.json(available)), reply('안녕하세요, 포트폴리오 도우미입니다.'));
    renderTab();

    const question = t('ko', 'chat.chips.skills');
    await user.click(screen.getByRole('button', { name: question }));

    expect(await screen.findByText('안녕하세요, 포트폴리오 도우미입니다.')).toBeInTheDocument();
    expect(screen.getByText(question)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: t('ko', 'chat.tab.welcomeTitle') })).not.toBeInTheDocument();
  });

  it('[AC-5.16] 응답이 끝나면 직전 질문의 키워드에 맞는 경력 카드를 붙인다', { tags: ['regression', 'nightly'] }, async () => {
    const user = userEvent.setup();
    server.use(http.get(CHAT, () => HttpResponse.json(available)), reply('와디즈에서는 프론트엔드를 맡았습니다.'));
    renderTab();

    // '와디즈'는 경력 키워드다(lib/chat/keyword-detector.ts)
    await user.click(screen.getByRole('button', { name: t('ko', 'chat.chips.wadiz') }));
    await screen.findByText('와디즈에서는 프론트엔드를 맡았습니다.');

    const details = await screen.findAllByRole('link', { name: t('ko', 'career.details') });
    expect(details.map((link) => link.getAttribute('href'))).toEqual(careers.map((c) => `/career/${c.slug}`));
  });
});
