import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import { setupServer } from 'msw/node';
import { NextRequest } from 'next/server';
import { POST } from '../route';
import { groqStreamOk } from '@/lib/chat/__test__/fixtures/groq';
import { seeded } from '@/lib/__test__/fuzz';

/**
 * nightly — 인수조건 밖 테스트(AC-ID 없음). 사유: [AC-5.40]의 무효 입력 공간을 무작위로 탐색해 매 실행 입력이 바뀐다.
 * 오라클은 [AC-5.40]의 기대 그대로다 — 무효 본문은 400이고 상류(Groq)를 부르지 않는다.
 * 범위: JSON으로 파싱되는 본문만. JSON이 아닌 본문의 기대는 인수조건에 없다(현재 500 — 확인 필요로 보고).
 *
 * API 경계: ① MSW — Groq를 가로채 호출 수를 센다(무효 입력이 새면 200이 나고 호출 수가 0이 아니게 돼 실패한다).
 *   fixture: ③ 스키마 유도 [실측 캡처 아님] — src/lib/chat/__test__/fixtures/README.md.
 * 셀렉터: 해당 없음(비-DOM). 레이트리밋(ADR 0004)에 걸리지 않게 요청마다 IP를 바꾼다.
 */
const server = setupServer();
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => {
  server.resetHandlers();
  vi.unstubAllEnvs();
});
afterAll(() => server.close());

const ITERATIONS = 300;
/** String.prototype.trim이 지우는 공백·줄끝 문자 — 이것만으로 된 메시지는 "공백 메시지"다 */
const TRIMMED = [' ', '\t', '\n', '\r', '\v', '\f', ' ', ' ', ' ', ' ', '　', '﻿'];

function post(body: unknown, ip: string) {
  return POST(
    new NextRequest('http://localhost/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
      body: JSON.stringify(body),
    })
  );
}

describe('POST /api/chat 무효 입력 (fuzz)', () => {
  it('fuzz — 무효 message나 20개를 넘는 history는 항상 400이고 상류를 부르지 않는다', { tags: ['nightly'] }, async () => {
    // 503(미구성) 분기를 지나 검증 분기에 닿게 한다
    vi.stubEnv('GROQ_API_KEY', 'test-key');
    let upstream = 0;
    server.use(groqStreamOk(() => upstream++));
    const rng = seeded('chat-route-invalid');

    const badMessage = () =>
      rng.pick<() => unknown>([
        () => undefined,
        () => null,
        () => rng.int(1000),
        () => rng.next() < 0.5,
        () => ({}),
        () => ['안녕'],
        // 빈 문자열·유니코드 공백만
        () => rng.string(TRIMMED, 0, 12),
      ])();
    const turn = () => ({
      role: rng.pick(['user', 'assistant', 'system']),
      content: rng.string(['a', '가', ' '], 0, 20),
    });
    const validMessage = () => rng.string(['안', '녕', 'a', ' '], 1, 30).replace(/^\s*$/, '안녕');

    for (let i = 0; i < ITERATIONS; i++) {
      // 무효 message(history 길이 무관) 또는 유효 message + 21~50개 history
      const body: Record<string, unknown> =
        rng.next() < 0.6
          ? { message: badMessage(), history: Array.from({ length: rng.int(40) }, turn) }
          : { message: validMessage(), history: Array.from({ length: 21 + rng.int(30) }, turn) };
      if (rng.next() < 0.5) body.locale = rng.pick<unknown>(['ko', 'en', 'fr', 42]);
      const detail = `body=${JSON.stringify(body).slice(0, 300)}`;

      const response = await post(body, `10.1.${i >> 8}.${i & 255}`);
      expect(response.status, rng.note(detail)).toBe(400);
    }

    expect(upstream).toBe(0);
  });
});
