import { describe, it, expect, afterEach, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { POST } from '../route';
import { seeded } from '@/lib/__test__/fuzz';

/**
 * nightly — 인수조건 밖 테스트(AC-ID 없음). 사유: 무작위 이름(제어문자·유니코드) 탐색이라 매 실행 입력이 바뀐다.
 * API 경계: ② 모듈 double — nodemailer(SMTP는 MSW로 가로챌 수 없다). 실제 발송·SMTP 헤더 직렬화는 검증 범위 밖.
 * 셀렉터: 해당 없음(비-DOM). 고정 사례는 route.test.ts의 [AC-7.11]이 본다.
 */
const { sendMail } = vi.hoisted(() => ({ sendMail: vi.fn() }));
vi.mock('nodemailer', () => ({ default: { createTransport: () => ({ sendMail }) } }));

const ALPHABET = ['a', 'Z', ' ', '\r', '\n', '\t', '가', '"', '<', '>', ':', '😀', 'B', 'c', 'c'];
const ITERATIONS = 300;

afterEach(() => {
  vi.unstubAllEnvs();
  sendMail.mockClear();
});

describe('연락 메일 헤더 (fuzz)', () => {
  it('fuzz — 무작위 이름(CR/LF·유니코드)에서도 메일 헤더에 줄바꿈이 들어가지 않고 이름은 100자 이하다', { tags: ['nightly'] }, async () => {
    vi.stubEnv('GMAIL_USER', 'owner@example.test');
    vi.stubEnv('GMAIL_PASS', 'app-password');
    const rng = seeded('contact-header');

    for (let i = 0; i < ITERATIONS; i++) {
      const name = rng.string(ALPHABET, 1, 200);
      const detail = `name=${JSON.stringify(name)}`;
      const res = await POST(
        new NextRequest('http://localhost/api/contact', {
          method: 'POST',
          // 레이트리밋(IP당 1분 3회)에 걸리지 않게 요청마다 다른 IP
          headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.9.${i >> 8}.${i & 255}` },
          body: JSON.stringify({ name, email: 'visitor@example.test', message: '퍼즈 테스트 메시지입니다.' }),
        })
      );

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
