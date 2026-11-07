import { http, HttpResponse, type JsonBodyType } from 'msw';
import ok200 from './groq.chat-completions.post.200.json';

/**
 * Groq(OpenAI 호환) chat completions 경계의 MSW 핸들러. 출처·한계는 ./README.md — [스키마 유도, 실측 캡처 아님].
 * 호스트는 와일드카드다 — 테스트에 외부 URL 리터럴을 두지 않는다.
 */
const GROQ_COMPLETIONS = '*/openai/v1/chat/completions';

/** SDK가 재시도하지 않게 한다 — 재시도 정책은 검증 범위 밖이고, 켜 두면 백오프로 느려진다 */
const NO_RETRY = { 'x-should-retry': 'false' };

/** 상류로 실제로 나간 요청 본문 중 테스트가 보는 부분 */
export interface SentCompletion {
  messages: Array<{ role: string; content: string }>;
}

/** 이벤트 배열을 SSE 본문으로 직렬화한다(끝에 [DONE]) */
export function sse(events: unknown[]): string {
  return events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join('') + 'data: [DONE]\n\n';
}

/** 성공 스트림. capture가 있으면 상류로 나간 요청 본문을 넘긴다 */
export function streamOk(capture?: (body: SentCompletion) => void, events: unknown[] = ok200.chunks) {
  return http.post(GROQ_COMPLETIONS, async ({ request }) => {
    capture?.((await request.json()) as SentCompletion);
    return new HttpResponse(sse(events), { headers: { 'content-type': 'text/event-stream' } });
  });
}

/** 상류 오류 응답 */
export function upstreamError(status: number, body: JsonBodyType) {
  return http.post(GROQ_COMPLETIONS, () => HttpResponse.json(body, { status, headers: NO_RETRY }));
}
