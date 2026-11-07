import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';

/**
 * API 경계: ② 모듈 double — `nodemailer`를 가짜로 바꾼다. SMTP는 HTTP가 아니라 MSW로 가로챌 수 없다.
 * 검증 범위 밖: 실제 SMTP 인증·전송·Gmail 수신. 실제 발송 확인은 e2e [AC-7.9](@e2e-live) 수동 실행뿐이다.
 * fixture 불필요 — 요청 body는 테스트 입력이고 응답은 이 저장소의 라우트가 만든다.
 *
 * 레이트리밋 카운터가 모듈 전역이라 테스트마다 모듈을 새로 불러온다 — 카운트가 테스트 사이로 새지 않게.
 */
const { sendMail } = vi.hoisted(() => ({ sendMail: vi.fn() }));
vi.mock('nodemailer', () => ({
  default: { createTransport: vi.fn(() => ({ sendMail })) },
}));

const GMAIL_USER = 'portfolio-owner@example.test';
const VALID = { name: '홍길동', email: 'visitor@example.test', message: '열 자 이상의 문의 메시지입니다' };

let POST: typeof import('../route').POST;

beforeEach(async () => {
  vi.resetModules();
  ({ POST } = await import('../route'));
  sendMail.mockReset().mockResolvedValue({});
  vi.stubEnv('GMAIL_USER', GMAIL_USER);
  vi.stubEnv('GMAIL_PASS', 'test-app-password');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

function contact(body: unknown, ip = '203.0.113.1') {
  return POST(
    new NextRequest('http://localhost/api/contact', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
      body: JSON.stringify(body),
    })
  );
}

describe('/api/contact — 레이트리밋 (인스턴스 메모리, ADR 0004)', () => {
  it('[AC-34.1] 같은 IP의 1분 내 4번째 요청은 429이고 메일을 보내지 않는다', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 4; i++) statuses.push((await contact(VALID)).status);

    expect(statuses).toEqual([200, 200, 200, 429]);
    expect(sendMail).toHaveBeenCalledTimes(3);
  });

  it('[AC-34.2] IP가 다르면 서로의 한도에 영향을 주지 않는다', async () => {
    for (let i = 0; i < 3; i++) await contact(VALID, '203.0.113.10');
    expect((await contact(VALID, '203.0.113.10')).status).toBe(429);

    expect((await contact(VALID, '203.0.113.20')).status).toBe(200);
  });
});

describe('/api/contact — 입력 정화·검증', () => {
  it('[AC-34.3] 이름의 CR/LF를 지우고 100자로 자른 값이 메일 헤더에 들어간다', async () => {
    await contact({ ...VALID, name: '\r\nBcc: attacker@example.test\r\n' + 'A'.repeat(150) });

    // 기대값은 AC 규칙을 손으로 적용해 얻었다: 개행 제거 → 앞뒤 공백 제거 → 앞 100자
    const expectedName = 'Bcc: attacker@example.test' + 'A'.repeat(74);
    const mail = sendMail.mock.calls[0][0];
    expect(mail.from).toContain(`"${expectedName}"`);
    expect(mail.subject.startsWith(`${expectedName} - `)).toBe(true);
    expect(mail.from).not.toMatch(/[\r\n]/);
    expect(mail.subject).not.toMatch(/[\r\n]/);
  });

  it('[AC-34.4] 254자를 넘는 이메일은 400이고, 254자는 받아들인다', async () => {
    const domain = '@example.test';
    const over = 'a'.repeat(255 - domain.length) + domain;
    const limit = 'a'.repeat(254 - domain.length) + domain;

    expect((await contact({ ...VALID, email: over })).status).toBe(400);
    expect((await contact({ ...VALID, email: limit })).status).toBe(200);
  });
});

describe('/api/contact — 발송', () => {
  it('[AC-34.5] 자격증명이 있으면 GMAIL_USER에게 발송하고 200 {ok:true}를 준다', { tags: ['smoke'] }, async () => {
    const res = await contact(VALID);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(sendMail).toHaveBeenCalledTimes(1);
    const mail = sendMail.mock.calls[0][0];
    expect(mail.to).toBe(GMAIL_USER);
    expect(mail.text).toContain(VALID.email);
  });
});

describe('/api/contact — 발송 실패', () => {
  it('[AC-34.6] 발송에 실패하면 500 {ok:false}이다', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    sendMail.mockRejectedValueOnce(new Error('SMTP connection refused'));

    const res = await contact(VALID);

    expect(res.status).toBe(500);
    expect(await res.json()).toMatchObject({ ok: false });
  });
});
