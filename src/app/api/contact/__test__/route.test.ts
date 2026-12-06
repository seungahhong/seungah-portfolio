import { describe, it, expect, afterEach, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { POST } from '../route';
import { seeded } from '@/lib/__test__/fuzz';

/**
 * API 경계: ② 모듈 double — nodemailer. 메일은 HTTP가 아니라 SMTP라 네트워크 인터셉터(MSW)로 가로챌 수 없다.
 * 검증 범위 밖: 실제 SMTP 전송·Gmail 인증·전송 지연. 실제 발송 확인은 E2E `@e2e-live`([AC-7.9]) 수동 실행뿐이다.
 * 셀렉터: 해당 없음(비-DOM). 메일 주소는 예약 도메인(example.test) 기대값이며 어디로도 나가지 않는다.
 */
const { sendMail, createTransport } = vi.hoisted(() => {
  const sendMail = vi.fn();
  return { sendMail, createTransport: vi.fn(() => ({ sendMail })) };
});
vi.mock('nodemailer', () => ({ default: { createTransport } }));

let ipSeq = 0;
const nextIp = () => `10.1.0.${++ipSeq}`;

function post(body: unknown, ip = nextIp()) {
  return POST(
    new NextRequest('http://localhost/api/contact', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
      body: JSON.stringify(body),
    })
  );
}

const valid = { name: '홍길동', email: 'visitor@example.test', message: '포트폴리오 잘 봤습니다. 연락 부탁드려요.' };
const withMailer = () => {
  vi.stubEnv('GMAIL_USER', 'owner@example.test');
  vi.stubEnv('GMAIL_PASS', 'app-password');
};
const withoutMailer = () => {
  vi.stubEnv('GMAIL_USER', '');
  vi.stubEnv('GMAIL_PASS', '');
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe('POST /api/contact — 검증', () => {
  it('[AC-7.7] 이름·이메일·메시지가 유효하지 않으면 400이고 메일을 보내지 않는다', { tags: ['regression', 'nightly'] }, async () => {
    withMailer();
    const longEmail = `${'a'.repeat(250)}@example.test`; // 형식은 맞지만 254자 초과

    for (const body of [
      { ...valid, name: '' },
      { ...valid, name: '   ' },
      { ...valid, email: 'not-an-email' },
      { ...valid, email: longEmail },
      { ...valid, message: '  짧은 메시지  ' }, // trim 후 6자
      { ...valid, message: '123456789' + ' '.repeat(5) }, // trim 후 9자
    ]) {
      const res = await post(body);
      expect(res.status, JSON.stringify(body).slice(0, 60)).toBe(400);
      expect(await res.json()).toMatchObject({ ok: false });
    }
    expect(sendMail).not.toHaveBeenCalled();

    // 경계: trim 후 정확히 10자는 받는다
    expect((await post({ ...valid, message: ' 1234567890 ' })).status).toBe(200);
  });

  it('[AC-7.8] 입력이 유효해도 메일 자격증명이 없으면 503(fallback)이고 보내지 않는다', { tags: ['regression', 'nightly'] }, async () => {
    withoutMailer();
    const res = await post(valid);
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ ok: false, fallback: true });
    expect(sendMail).not.toHaveBeenCalled();

    // 검증이 먼저다 — 잘못된 입력은 자격증명이 없어도 400
    expect((await post({ ...valid, email: 'x' })).status).toBe(400);
  });
});

describe('POST /api/contact — 발송', () => {
  it('[AC-7.11] 개행을 없애고 100자로 자른 이름, 다듬은 본문, 보낸 사람 이메일로 발송한다', { tags: ['smoke', 'regression', 'nightly'] }, async () => {
    withMailer();
    const injected = await post({ ...valid, name: '홍길동\r\nBcc: attacker@example.test', message: '  안녕하세요, 연락드립니다.  ' });
    expect(injected.status).toBe(200);
    expect(await injected.json()).toEqual({ ok: true });

    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({ auth: { user: 'owner@example.test', pass: 'app-password' } })
    );
    const mail = sendMail.mock.calls[0][0] as { from: string; to: string; subject: string; text: string };
    // 헤더 주입 방지: 이름이 들어가는 from·subject에 CR/LF가 없어야 Bcc 헤더가 생기지 않는다
    expect(mail.from).not.toMatch(/[\r\n]/);
    expect(mail.subject).not.toMatch(/[\r\n]/);
    expect(mail.from).toContain('홍길동');
    expect(mail.from).toContain('<owner@example.test>');
    expect(mail.to).toBe('owner@example.test');
    expect(mail.subject).toContain('홍길동');
    expect(mail.text.startsWith('안녕하세요, 연락드립니다.')).toBe(true);
    expect(mail.text).toContain('visitor@example.test');

    await post({ ...valid, name: '가'.repeat(150) });
    const longName = (sendMail.mock.calls[1][0] as { from: string }).from;
    expect(longName).toContain('가'.repeat(100));
    expect(longName).not.toContain('가'.repeat(101));
  });

  it('[AC-7.12] 발송이 실패하면 500을 돌려준다', { tags: ['regression', 'nightly'] }, async () => {
    withMailer();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    sendMail.mockRejectedValueOnce(new Error('smtp down'));

    const res = await post(valid);
    expect(res.status).toBe(500);
    expect(await res.json()).toMatchObject({ ok: false });
  });

  it('[AC-7.13] 같은 IP는 1분에 3회까지 받고 4번째는 429다', { tags: ['regression', 'nightly'] }, async () => {
    withoutMailer();
    const ip = nextIp();
    // 레이트리밋 판정이 검증·구성 판정보다 먼저다 — 잘못된 입력도 횟수에 들어간다
    for (let i = 0; i < 3; i++) expect((await post({}, ip)).status, `#${i + 1}`).toBe(400);
    expect((await post(valid, ip)).status).toBe(429);
    expect((await post(valid, nextIp())).status).toBe(503);
  });
});

/**
 * nightly 전용 — 인수조건 밖 테스트(AC-ID 없음). 사유: 무작위 이름(제어문자·유니코드) 탐색이라 매 실행 입력이 바뀐다.
 * API 경계: ② 모듈 double — 위 nodemailer double을 공유한다. 실제 발송·SMTP 헤더 직렬화는 검증 범위 밖.
 * 셀렉터: 해당 없음(비-DOM). 고정 사례는 위 [AC-7.11]이 본다.
 * 레이트리밋(IP당 1분 3회)에 걸리지 않게 요청마다 IP를 바꾼다 — 고정 사례(10.1.0.x)와 대역을 나눈다.
 */
describe('연락 메일 헤더 (fuzz)', () => {
  const ALPHABET = ['a', 'Z', ' ', '\r', '\n', '\t', '가', '"', '<', '>', ':', '😀', 'B', 'c', 'c'];
  const ITERATIONS = 300;

  it('fuzz — 무작위 이름(CR/LF·유니코드)에서도 메일 헤더에 줄바꿈이 들어가지 않고 이름은 100자 이하다', { tags: ['nightly'] }, async () => {
    withMailer();
    const rng = seeded('contact-header');

    for (let i = 0; i < ITERATIONS; i++) {
      const name = rng.string(ALPHABET, 1, 200);
      const detail = `name=${JSON.stringify(name)}`;
      const res = await post({ name, email: 'visitor@example.test', message: '퍼즈 테스트 메시지입니다.' }, `10.9.${i >> 8}.${i & 255}`);

      if (!name.trim()) {
        expect(res.status, rng.note(detail)).toBe(400);
        continue;
      }
      expect(res.status, rng.note(detail)).toBe(200);

      const mail = sendMail.mock.calls.at(-1)![0] as { from: string; subject: string };
      expect(mail.from, rng.note(detail)).not.toMatch(/[\r\n]/);
      expect(mail.subject, rng.note(detail)).not.toMatch(/[\r\n]/);
      const displayName = mail.from.slice(1, mail.from.lastIndexOf('" <'));
      expect(displayName.length, rng.note(detail)).toBeLessThanOrEqual(100);
    }
  });
});
