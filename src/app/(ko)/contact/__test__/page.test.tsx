import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import Contact from '../page';
import sent200 from '@/components/portfolio/__test__/fixtures/contact.post.200.json';
import failed500 from '@/components/portfolio/__test__/fixtures/contact.post.500.json';
import notConfigured503 from '@/components/portfolio/__test__/fixtures/contact.post.503.json';

/**
 * 레거시 /contact 단독 폼(noindex). 홈 ContactSection과 로직이 중복이고 문구가 한국어 하드코딩이다(src/CLAUDE.md).
 * 기대는 ContactSection·서버와 같은 판정으로 둔다 — 어긋나는 지점은 it.fails로 기록한다.
 * 문구가 하드코딩이라 전체 문장 대신 항목을 가리키는 낱말만 본다(문구 자체는 이 테스트의 대상이 아니다).
 *
 * API 경계: ① MSW — 이 저장소의 /api/contact. fixture: ① 재사용(portfolio/__test__/fixtures — 원 출처는 ③ 내부 라우트 유도,
 *   [실측 캡처 아님]). 실제 메일 발송은 검증하지 않는다.
 * 셀렉터: 1 getByRole('textbox' | 'button' | 'list' | 'listitem'), 4 getByText(결과 안내 — role 없는 div).
 */
const CONTACT = new URL('/api/contact', window.location.origin).toString();
const server = setupServer();
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

/** 요청 수와 본문을 세는 핸들러 */
function respondWith(response: () => Response | Promise<Response>) {
  const bodies: unknown[] = [];
  server.use(
    http.post(CONTACT, async ({ request }) => {
      bodies.push(await request.json());
      return response();
    })
  );
  return bodies;
}

interface FormValues {
  name: string;
  email: string;
  message: string;
}

function renderPage() {
  const user = userEvent.setup();
  const view = render(<Contact />);
  const name = screen.getByRole('textbox', { name: '보내는 사람 이름' });
  const email = screen.getByRole('textbox', { name: '보내는 사람 이메일' });
  const message = screen.getByRole('textbox', { name: '메시지' });
  return {
    user,
    unmount: view.unmount,
    name,
    email,
    message,
    fill: async (values: FormValues) => {
      await user.type(name, values.name);
      await user.type(email, values.email);
      await user.type(message, values.message);
    },
    submit: () => user.click(screen.getByRole('button', { name: /보내기|전송 중/ })),
    errors: () => within(screen.getByRole('list')).getAllByRole('listitem').map((li) => li.textContent ?? ''),
  };
}

const VALID: FormValues = { name: '홍길동', email: 'visitor@example.test', message: '포트폴리오 잘 봤습니다. 연락 부탁드려요.' };

describe('/contact 폼 — 클라이언트 검증', () => {
  it('[AC-7.14] 필수값이 비면 제출이 막히고 서버에 보내지 않는다', { tags: ['regression', 'nightly'] }, async () => {
    const bodies = respondWith(() => HttpResponse.json(sent200));
    const page = renderPage();

    await page.submit();

    // 이 폼은 noValidate가 없어 브라우저 기본 검증이 먼저 막는다 — 어느 쪽이 막든 세 필드는 무효이고 요청은 0건이어야 한다
    for (const field of [page.name, page.email, page.message]) {
      expect(field).toBeInvalid();
    }
    expect(bodies).toHaveLength(0);
  });

  it('[AC-7.15] 점 없는 이메일 도메인과 10자 미만 메시지는 해당 오류를 알리고 보내지 않는다', { tags: ['regression', 'nightly'] }, async () => {
    const bodies = respondWith(() => HttpResponse.json(sent200));
    const page = renderPage();

    // 'visitor@example'은 type=email 기본 검증은 통과하지만 앱 규칙(도메인에 점)은 통과하지 못한다
    await page.fill({ ...VALID, email: 'visitor@example', message: '짧은 글' });
    await page.submit();

    const errors = page.errors();
    expect(errors).toHaveLength(2);
    expect(errors[0]).toMatch(/이메일/);
    expect(errors[1]).toMatch(/10자/);
    expect(bodies).toHaveLength(0);
  });

  /**
   * ⚠️ 결함 의심 — 페이지는 `form.message.length`(공백 포함)로, 서버는 `message.trim().length`로 10자를 센다.
   * 공백으로 길이만 채운 메시지는 클라이언트를 통과해 서버에서 400이 나고, 사용자는 원인 없는 실패 안내만 본다.
   * 홈 ContactSection [AC-7.6]과 같은 결함이다.
   *
   * KNOWN DEFECT — `it.fails`: 기대(서버와 같은 판정)는 그대로 두고 "현재 실패함"을 기록한다.
   * 페이지가 trim 기준으로 고쳐지면 이 테스트가 빨갛게 바뀐다 → 그때 `.fails`를 지운다.
   */
  it.fails('[AC-7.18] 공백으로 길이만 채운 메시지는 클라이언트에서 막는다', { tags: ['regression', 'nightly'] }, async () => {
    const bodies = respondWith(() =>
      HttpResponse.json({ ok: false, error: 'Message must be at least 10 characters' }, { status: 400 })
    );
    const page = renderPage();

    await page.fill({ ...VALID, message: 'a' + ' '.repeat(9) });
    await page.submit();

    const errors = page.errors();
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/10자/);
    expect(bodies).toHaveLength(0);
  });
});

describe('/contact 폼 — 전송 결과', () => {
  it('[AC-7.16] 성공하면 전송 중 표시 뒤 성공 안내를 보이고 입력한 값을 보낸 뒤 폼을 비운다', { tags: ['regression', 'nightly'] }, async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    const bodies = respondWith(async () => {
      await gate;
      return HttpResponse.json(sent200);
    });
    const page = renderPage();

    await page.fill(VALID);
    await page.submit();

    expect(await screen.findByRole('button', { name: /전송 중/ })).toBeDisabled();
    release();

    expect(await screen.findByText(/성공/)).toBeInTheDocument();
    expect(bodies).toEqual([VALID]);
    expect(page.name).toHaveValue('');
    expect(page.email).toHaveValue('');
    expect(page.message).toHaveValue('');
  });

  it('[AC-7.17] 서버 실패(500·503)는 실패 안내, 네트워크 오류는 오류 안내를 보이고 입력은 유지한다', { tags: ['regression', 'nightly'] }, async () => {
    const cases = [
      { label: '500', response: () => HttpResponse.json(failed500, { status: 500 }), notice: /실패/ },
      { label: '503', response: () => HttpResponse.json(notConfigured503, { status: 503 }), notice: /실패/ },
      { label: 'network', response: () => HttpResponse.error(), notice: /오류/ },
    ];

    for (const { label, response, notice } of cases) {
      server.resetHandlers();
      respondWith(response);
      const page = renderPage();

      await page.fill(VALID);
      await page.submit();

      expect(await screen.findByText(notice), label).toBeInTheDocument();
      expect(page.name, label).toHaveValue(VALID.name);
      expect(page.email, label).toHaveValue(VALID.email);
      expect(page.message, label).toHaveValue(VALID.message);
      page.unmount();
    }
  });
});
