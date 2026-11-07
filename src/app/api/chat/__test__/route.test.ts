import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import { setupServer } from 'msw/node';
import { NextRequest } from 'next/server';
import { streamOk, upstreamError, type SentCompletion } from '@/lib/chat/__test__/fixtures/groq';
import rateLimited429 from '@/lib/chat/__test__/fixtures/groq.chat-completions.post.429.json';
import failed500 from '@/lib/chat/__test__/fixtures/groq.chat-completions.post.500.json';

/**
 * API 경계: ① 네트워크 인터셉터(MSW) — Groq HTTP를 가로챈다. 라우트 → groq.ts → groq-sdk → fetch는 실제로 탄다.
 * fixture는 ③ 스키마 유도 [실측 캡처 아님] — src/lib/chat/__test__/fixtures/README.md.
 * 검증 범위 밖: Groq 응답 형식 drift, 실제 레이트리밋·쿼터, SDK 재시도 정책(x-should-retry:false로 끈다).
 *
 * 레이트리밋 카운터가 모듈 전역이라 테스트마다 모듈을 새로 불러온다.
 */
const server = setupServer();
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterAll(() => server.close());

let POST: typeof import('../route').POST;

beforeEach(async () => {
  vi.resetModules();
  ({ POST } = await import('../route'));
  vi.stubEnv('GROQ_API_KEY', 'test-groq-key');
});

afterEach(() => {
  server.resetHandlers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

function chat(body: unknown, ip = '203.0.113.1') {
  return POST(
    new NextRequest('http://localhost/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
      body: JSON.stringify(body),
    })
  );
}

describe('/api/chat — 레이트리밋 (인스턴스 메모리, ADR 0004)', () => {
  it('[AC-35.1] 같은 IP의 1분 내 11번째 요청은 429이고 상류를 부르지 않는다', async () => {
    let upstreamCalls = 0;
    server.use(streamOk(() => upstreamCalls++));

    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) {
      const res = await chat({ message: '안녕하세요' });
      statuses.push(res.status);
      await res.text(); // 스트림을 끝까지 비워 다음 요청과 섞이지 않게 한다
    }

    expect(statuses).toEqual([...Array(10).fill(200), 429]);
    expect(upstreamCalls).toBe(10);
  });
});

describe('/api/chat — 정상 스트림', () => {
  it('[AC-35.4] 정상 응답은 text/plain 스트림이고 no-cache·nosniff를 가지며 본문은 상류 청크를 이어 붙인 것이다', { tags: ['smoke'] }, async () => {
    server.use(streamOk());

    const res = await chat({ message: '안녕하세요' });

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/plain; charset=utf-8');
    expect(res.headers.get('cache-control')).toBe('no-cache');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    // 기대 본문은 "텍스트 delta만 순서대로 잇는다"는 규칙을 손으로 적용한 값이다(role·빈 delta·종료 청크는 기여 0)
    expect(await res.text()).toBe('안녕하세요. 포트폴리오 도우미입니다.');
  });
});

describe('/api/chat — 상류 오류 매핑', () => {
  it('[AC-35.2] 상류(Groq)가 429를 주면 응답도 429다', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    server.use(upstreamError(429, rateLimited429));

    expect((await chat({ message: '안녕하세요' })).status).toBe(429);
  });

  it('[AC-35.3] 상류의 그 밖의 오류는 500이다', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    server.use(upstreamError(500, failed500));

    expect((await chat({ message: '안녕하세요' })).status).toBe(500);
  });
});

describe('/api/chat — 입력 정규화', () => {
  it('[AC-35.5] locale이 문자열이 아니면 한국어로, history가 배열이 아니면 빈 히스토리로 처리한다', async () => {
    const sent: SentCompletion[] = [];
    server.use(streamOk((body) => sent.push(body)));

    await (await chat({ message: '경력 알려줘', locale: 123, history: 'not-an-array' })).text();
    await (await chat({ message: '경력 알려줘', locale: 'ko' })).text();
    await (await chat({ message: '경력 알려줘', locale: 'en' })).text();
    const [invalid, ko, en] = sent.map((body) => body.messages);

    // 메타모픽: 잘못된 locale은 명시적 'ko'와 같은 프롬프트를, 'en'과는 다른 프롬프트를 낳는다
    expect(invalid[0].content).toBe(ko[0].content);
    expect(invalid[0].content).not.toBe(en[0].content);
    // 히스토리가 배열이 아니면 시스템 + 이번 질문만 간다
    expect(invalid.map((m) => m.role)).toEqual(['system', 'user']);
    expect(invalid[1].content).toBe('경력 알려줘');
  });
});
