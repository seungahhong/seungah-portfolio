import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import { setupServer } from 'msw/node';
import { isChatConfigured, streamChatResponse, type ChatMessage } from '../groq';
import { chunk, fixtures, groqError, groqStreamOk, type SentCompletion } from './fixtures/groq';

/**
 * API 경계: ① 네트워크 인터셉터(MSW). 실제 Groq로 나가지 않는다 — 처리되지 않은 요청은 에러로 만든다.
 * fixture: ③ 스키마 유도 [실측 캡처 아님] — ./fixtures/README.md. 셀렉터: 해당 없음(비-DOM).
 * mock 통과는 Groq 연동 검증이 아니다(연동 확인은 E2E @e2e-live 수동 실행뿐).
 */
const server = setupServer();
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => {
  server.resetHandlers();
  vi.unstubAllEnvs();
});
afterAll(() => server.close());

const withKey = () => vi.stubEnv('GROQ_API_KEY', 'test-key');

async function readAll(stream: ReadableStream<Uint8Array>): Promise<string> {
  return new Response(stream).text();
}

/** 요청 본문을 잡아 두는 성공 핸들러를 건다 */
function captureRequest(events?: unknown[]) {
  const sent: SentCompletion[] = [];
  server.use(groqStreamOk((body) => sent.push(body), events));
  return sent;
}

describe('Groq 스트리밍 — 구성', () => {
  it('[AC-5.32] 키가 없으면 미구성으로 보고, 상류를 부르지 않고 거부한다', { tags: ['regression', 'nightly'] }, async () => {
    vi.stubEnv('GROQ_API_KEY', '');
    const sent = captureRequest();

    expect(isChatConfigured()).toBe(false);
    await expect(streamChatResponse('안녕', [])).rejects.toThrow('GROQ_API_KEY');
    expect(sent).toHaveLength(0);

    withKey();
    expect(isChatConfigured()).toBe(true);
  });
});

describe('Groq 스트리밍 — 상류로 보내는 대화', () => {
  it('[AC-5.33] system → 최근 히스토리 → 이번 메시지 순으로 보내고, user가 아닌 역할은 assistant로 보낸다', { tags: ['regression', 'nightly'] }, async () => {
    withKey();
    const sent = captureRequest();
    const history: ChatMessage[] = [
      { role: 'user', content: '첫 질문' },
      { role: 'assistant', content: '첫 답' },
      { role: 'model', content: '이상한 역할의 답' },
    ];

    await readAll(await streamChatResponse('두 번째 질문', history, 'ko'));

    const { messages, stream } = sent[0];
    expect(stream).toBe(true);
    expect(messages[0].role).toBe('system');
    expect(messages.slice(1)).toEqual([
      { role: 'user', content: '첫 질문' },
      { role: 'assistant', content: '첫 답' },
      { role: 'assistant', content: '이상한 역할의 답' },
      { role: 'user', content: '두 번째 질문' },
    ]);
  });

  it('[AC-5.34] 히스토리는 최근 6턴·총 2,000자 안에서 최근 것부터 남기고 시간 순서를 지킨다', { tags: ['regression', 'nightly'] }, async () => {
    withKey();
    const sent = captureRequest();

    // 턴 수 상한: 8턴 중 최근 6턴만
    const eight: ChatMessage[] = Array.from({ length: 8 }, (_, i) => ({
      role: i % 2 === 0 ? 'user' : 'assistant',
      content: `턴${i}`,
    }));
    await readAll(await streamChatResponse('지금', eight));
    expect(sent[0].messages.slice(1, -1).map((m) => m.content)).toEqual(['턴2', '턴3', '턴4', '턴5', '턴6', '턴7']);

    // 글자 상한: 1,500자 세 턴 → 가장 최근 턴은 온전히, 그 앞은 남은 예산만큼, 가장 오래된 턴은 버린다
    const long: ChatMessage[] = ['A', 'B', 'C'].map((letter, i) => ({
      role: i % 2 === 0 ? 'user' : 'assistant',
      content: letter.repeat(1500),
    }));
    await readAll(await streamChatResponse('지금', long));
    const kept = sent[1].messages.slice(1, -1).map((m) => m.content);

    expect(kept.at(-1)).toBe('C'.repeat(1500));
    expect(kept.some((content) => content.includes('A'))).toBe(false);
    expect(kept.join('').length).toBeLessThanOrEqual(2000);
    // 순서: B(잘린 앞 턴)가 C보다 앞
    expect(kept[0].startsWith('B')).toBe(true);
  });

  it('[AC-5.35] 상세 본문은 이번 질문만이 아니라 앞선 사용자 발화까지 보고 고른다', { tags: ['regression', 'nightly'] }, async () => {
    withKey();
    const sent = captureRequest();

    await readAll(await streamChatResponse('그거 더 자세히 알려줘', []));
    await readAll(
      await streamChatResponse('그거 더 자세히 알려줘', [
        { role: 'user', content: 'MSW 도입 경험이 있나요?' },
        { role: 'assistant', content: '네, 있습니다.' },
      ])
    );

    const [withoutContext, withContext] = sent.map((body) => body.messages[0].content);
    expect(withoutContext).not.toContain('anchor: /career/wadiz#msw');
    expect(withContext).toContain('anchor: /career/wadiz#msw');
  });
});

describe('Groq 스트리밍 — 응답', () => {
  it('[AC-5.36] 상류 SSE의 텍스트 델타를 순서대로 이어 붙인 바이트 스트림을 돌려준다', { tags: ['regression', 'nightly'] }, async () => {
    withKey();
    // 역할만 있는 첫 청크·빈 델타·종료 청크는 텍스트가 없으므로 건너뛰어야 한다
    captureRequest([fixtures.ok200.chunks[0], chunk('첫째 '), chunk(''), chunk('둘째'), fixtures.ok200.chunks[3]]);

    const text = await readAll(await streamChatResponse('안녕', []));
    expect(text).toBe('첫째 둘째');
  });

  it('[AC-5.37] 상류 오류는 호출자에게 거부로 전파되고 메시지에 상태 코드가 남는다', { tags: ['regression', 'nightly'] }, async () => {
    withKey();

    // 라우트는 이 메시지의 '429'로 쿼터 초과를 판별한다(app/api/chat/route.ts) — 그래서 상태 코드가 남아야 한다
    server.use(groqError(429, fixtures.rateLimited429));
    await expect(streamChatResponse('안녕', [])).rejects.toThrow(/429/);

    server.use(groqError(500, fixtures.serverError500));
    await expect(streamChatResponse('안녕', [])).rejects.toThrow(/500/);
  });
});
