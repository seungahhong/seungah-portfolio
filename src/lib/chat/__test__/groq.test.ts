import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import { setupServer } from 'msw/node';
import { streamChatResponse, type ChatMessage } from '../groq';
import { tList } from '@/lib/i18n/t';
import { streamOk, type SentCompletion } from './fixtures/groq';

/**
 * API 경계: ① 네트워크 인터셉터(MSW) — groq-sdk가 보내는 HTTP 요청을 가로채 **보낸 본문**을 관측한다.
 * `trimHistory`는 export하지 않는다(제품 코드 무변경) — 예산 규칙은 상류로 실제로 나간 messages로 본다.
 * fixture는 ③ 스키마 유도 [실측 캡처 아님] — ./fixtures/README.md.
 * 검증 범위 밖: Groq 응답 형식 drift, 실제 토크나이저 기준 토큰 수(여기서는 글자 수 예산만 본다, ADR 0008).
 */
const server = setupServer();
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterAll(() => server.close());
beforeEach(() => vi.stubEnv('GROQ_API_KEY', 'test-groq-key'));
afterEach(() => {
  server.resetHandlers();
  vi.unstubAllEnvs();
});

const turn = (role: 'user' | 'assistant', content: string): ChatMessage => ({ role, content });

const chunk = (choices: unknown[]) => ({
  id: 'chatcmpl-fixture',
  object: 'chat.completion.chunk',
  created: 0,
  model: 'fixture-model',
  choices,
});

/** 스트림을 끝까지 읽고, 상류로 나간 요청 본문(과 그중 히스토리 부분)을 함께 돌려준다 */
async function send(message: string, history: ChatMessage[], events?: unknown[]) {
  let sent: SentCompletion | undefined;
  server.use(streamOk((body) => (sent = body), events));
  const text = await new Response(await streamChatResponse(message, history, 'ko')).text();
  return { text, sent: sent!, history: sent!.messages.slice(1, -1) };
}

describe('streamChatResponse — 히스토리 예산 (ADR 0008, 무료 티어 8,000 TPM)', () => {
  it('[AC-36.1] 히스토리가 6턴을 넘으면 상류에는 최근 6턴만 보낸다', async () => {
    const history = Array.from({ length: 8 }, (_, i) => turn(i % 2 ? 'assistant' : 'user', `턴${i + 1}`));

    const { history: sentHistory } = await send('이번 질문', history);

    expect(sentHistory.map((m) => m.content)).toEqual(['턴3', '턴4', '턴5', '턴6', '턴7', '턴8']);
  });

  it('[AC-36.2] 히스토리 총량은 2,000자 이하이고, 오래된 턴부터 버리며 시간 순서는 유지한다', async () => {
    const oldest = turn('user', '가'.repeat(900));
    const middle = turn('assistant', '나'.repeat(900));
    const newest = turn('user', '다'.repeat(900));

    const { history: sentHistory } = await send('이번 질문', [oldest, middle, newest]);

    expect(sentHistory.reduce((sum, m) => sum + m.content.length, 0)).toBeLessThanOrEqual(2000);
    // 최근 두 턴은 온전히, 시간 순서대로 남는다
    expect(sentHistory.slice(-2)).toEqual([middle, newest]);
    // 줄어든(또는 빠진) 것은 가장 오래된 턴이다 — 어떻게 줄이는지는 AC 밖이라 단언하지 않는다
    expect(sentHistory.slice(0, -2).every((m) => m.content.length < oldest.content.length)).toBe(true);
  });

  it('[AC-36.3] 이전 사용자 발화에만 있는 대상도 프롬프트 상세 본문 선택에 반영된다', async () => {
    // 상세 본문에만 실리는 표지 — MSW 항목의 첫 불릿(색인에는 제목·앵커만 있다, AC-41.5)
    const mswDetail = tList('ko', 'career.companies.wadiz.items.msw.points')[0];
    const followUp = '그거 더 자세히 알려줘';

    const alone = await send(followUp, []);
    const afterMention = await send(followUp, [turn('user', 'MSW 도입 이야기'), turn('assistant', '네, 설명드릴게요.')]);

    // 메타모픽: 앞 턴의 언급만 더했을 때 그 대상의 상세 본문이 새로 실린다
    expect(alone.sent.messages[0].content).not.toContain(mswDetail);
    expect(afterMention.sent.messages[0].content).toContain(mswDetail);
  });
});

describe('streamChatResponse — 스트림 변환', () => {
  it('[AC-36.4] 텍스트가 없는 청크(role·빈 delta·choices 없음·종료)는 아무것도 내보내지 않는다', async () => {
    const { text } = await send('안녕하세요', [], [
      chunk([{ index: 0, delta: { role: 'assistant', content: '' }, finish_reason: null }]),
      chunk([{ index: 0, delta: {}, finish_reason: null }]),
      chunk([]),
      chunk([{ index: 0, delta: {}, finish_reason: 'stop' }]),
    ]);

    expect(text).toBe('');
  });

  it('[AC-36.5] 상류 스트림이 중간에 실패하면 반환 스트림도 오류로 끝난다', async () => {
    server.use(
      streamOk(undefined, [
        chunk([{ index: 0, delta: { content: '앞부분' }, finish_reason: null }]),
        { error: { message: 'stream interrupted', type: 'server_error' } },
      ])
    );

    const stream = await streamChatResponse('안녕하세요', [], 'ko');

    await expect(new Response(stream).text()).rejects.toThrow();
  });
});
