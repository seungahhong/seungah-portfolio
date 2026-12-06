'use client';
// 이 파일은 클라이언트 훅(useChat)을 직접 호출한다. 지시어가 없으면 arch-guard R2가
// "서버 모듈이 클라이언트 값을 import했다"로 판정한다(가드는 파일 단위). vitest에서 이 지시어는 무해하다.

import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import type { ReactNode } from 'react';
import { useChat } from '../useChat';
import { I18nProvider } from '@/lib/i18n/provider';
import { t } from '@/lib/i18n/t';
import type { Locale } from '@/lib/i18n/constants';
import rateLimited from './fixtures/chat.post.429.json';
import unavailable from './fixtures/chat.post.503.json';

/**
 * API 경계: ① 네트워크 인터셉터(MSW) — 이 저장소의 /api/chat. 실제 Groq로 나가지 않는다.
 * fixture: ③ 내부 라우트 코드 유도 [실측 캡처 아님] — ./fixtures/README.md. 셀렉터: 해당 없음(비-DOM, renderHook).
 */
const CHAT = new URL('/api/chat', window.location.origin).toString();
const server = setupServer();
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => {
  server.resetHandlers();
  vi.restoreAllMocks();
});
afterAll(() => server.close());

interface SentBody {
  message: string;
  history: Array<{ role: string; content: string }>;
  locale: string;
}

/** 청크를 순서대로 흘려보내는 text/plain 스트림 — 라우트의 성공 응답 형태 */
function streamOf(chunks: string[]) {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
}

function renderChat(locale: Locale = 'ko') {
  const wrapper = ({ children }: { children: ReactNode }) => <I18nProvider locale={locale}>{children}</I18nProvider>;
  return renderHook(() => useChat(), { wrapper });
}

const send = async (result: { current: ReturnType<typeof useChat> }, text: string) => {
  await act(async () => {
    await result.current.sendMessage(text);
  });
};

describe('useChat — 성공', () => {
  it('[AC-5.7] 스트림 청크를 이어 붙여 응답 하나를 완성하고, message·이전 대화·locale을 보낸다', { tags: ['smoke', 'regression', 'nightly'] }, async () => {
    const sent: SentBody[] = [];
    server.use(
      http.post(CHAT, async ({ request }) => {
        sent.push((await request.json()) as SentBody);
        return new HttpResponse(streamOf(['와디즈에서 ', '프론트엔드를 ', '맡았습니다.']), {
          headers: { 'content-type': 'text/plain; charset=utf-8' },
        });
      })
    );
    const { result } = renderChat('en');

    await send(result, '첫 질문');
    expect(result.current.messages.map(({ role, content }) => ({ role, content }))).toEqual([
      { role: 'user', content: '첫 질문' },
      { role: 'assistant', content: '와디즈에서 프론트엔드를 맡았습니다.' },
    ]);
    expect(result.current.isStreaming).toBe(false);
    expect(result.current.error).toBeNull();
    expect(sent[0]).toEqual({ message: '첫 질문', history: [], locale: 'en' });

    // 두 번째 요청의 history는 앞선 대화 두 턴이다(이번 메시지는 message로 따로 간다)
    await send(result, '더 자세히');
    expect(sent[1]).toEqual({
      message: '더 자세히',
      history: [
        { role: 'user', content: '첫 질문' },
        { role: 'assistant', content: '와디즈에서 프론트엔드를 맡았습니다.' },
      ],
      locale: 'en',
    });
  });
});

describe('useChat — 실패', () => {
  it('[AC-5.8] 429·503·그 밖의 실패를 각각 안내하고 빈 응답 자리만 지운다', { tags: ['regression', 'nightly'] }, async () => {
    const cases: Array<{ name: string; response: () => Response; expected: string }> = [
      { name: '429', response: () => HttpResponse.json(rateLimited, { status: 429 }), expected: t('ko', 'chat.rateLimit') },
      { name: '503', response: () => HttpResponse.json(unavailable, { status: 503 }), expected: t('ko', 'chat.unavailable') },
      // 그 밖의 실패는 서버가 준 error 문구를 그대로 전달한다
      { name: '500+error', response: () => HttpResponse.json({ error: '서버가 보낸 오류' }, { status: 500 }), expected: '서버가 보낸 오류' },
      // 본문이 JSON이 아니면 기본 오류 안내
      { name: '502 html', response: () => new HttpResponse('<html>Bad Gateway</html>', { status: 502 }), expected: t('ko', 'chat.error') },
    ];

    for (const { name, response, expected } of cases) {
      server.use(http.post(CHAT, response));
      const { result, unmount } = renderChat('ko');

      await send(result, `질문 ${name}`);
      await waitFor(() => expect(result.current.error, name).toBe(expected));
      // 사용자 메시지는 남기고, 비어 있던 어시스턴트 자리만 지운다
      expect(result.current.messages.map((m) => m.role), name).toEqual(['user']);
      expect(result.current.isStreaming, name).toBe(false);
      unmount();
    }
  });

  it('[AC-5.12] 네트워크 실패는 기본 오류 안내와 함께 응답 자리를 지운다', { tags: ['regression', 'nightly'] }, async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    server.use(http.post(CHAT, () => HttpResponse.error()));
    const { result } = renderChat('en');

    await send(result, 'hello');
    await waitFor(() => expect(result.current.error).toBe(t('en', 'chat.error')));
    expect(result.current.messages.map((m) => m.role)).toEqual(['user']);
    expect(result.current.isStreaming).toBe(false);
  });

  it('[AC-5.13] 공백 메시지와 스트리밍 중 재전송은 요청을 보내지 않는다', { tags: ['regression', 'nightly'] }, async () => {
    let requests = 0;
    let release: () => void = () => {};
    server.use(
      http.post(CHAT, () => {
        requests++;
        const stream = new ReadableStream({
          start(controller) {
            controller.enqueue(new TextEncoder().encode('부분 응답'));
            release = () => controller.close();
          },
        });
        return new HttpResponse(stream, { headers: { 'content-type': 'text/plain' } });
      })
    );
    const { result } = renderChat('ko');

    await send(result, '   ');
    expect(requests).toBe(0);
    expect(result.current.messages).toHaveLength(0);

    let first!: Promise<void>;
    act(() => {
      first = result.current.sendMessage('첫 질문');
    });
    await waitFor(() => expect(result.current.isStreaming).toBe(true));

    await send(result, '끼어든 질문');
    expect(requests).toBe(1);

    await act(async () => {
      release();
      await first;
    });
    expect(result.current.isStreaming).toBe(false);
    expect(result.current.messages.map((m) => m.content)).toEqual(['첫 질문', '부분 응답']);
  });
});
