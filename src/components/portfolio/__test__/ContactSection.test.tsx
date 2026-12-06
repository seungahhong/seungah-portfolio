import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import ContactSection from '../ContactSection';
import { t } from '@/lib/i18n/t';
import { profileData } from '@/helpers';
import type { Locale } from '@/lib/i18n/constants';
import sent200 from './fixtures/contact.post.200.json';
import notConfigured503 from './fixtures/contact.post.503.json';
import failed500 from './fixtures/contact.post.500.json';

/**
 * API 경계: ① MSW — 이 저장소의 /api/contact. fixture: ③ 내부 라우트 코드 유도 [실측 캡처 아님] — ./fixtures/README.md.
 * 실제 메일 발송은 E2E [AC-7.9] @e2e-live 수동 실행뿐이다.
 * 셀렉터: 1 getByRole('textbox' | 'button' | 'alert' | 'status' | 'link'). 입력은 label로 연결된 textbox 이름으로 찾는다.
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

function renderForm(locale: Locale = 'ko') {
  const user = userEvent.setup();
  const view = render(<ContactSection locale={locale} />);
  const field = (key: 'name' | 'email' | 'message') => screen.getByRole('textbox', { name: t(locale, `contact.${key}`) });
  return {
    user,
    unmount: view.unmount,
    name: field('name'),
    email: field('email'),
    message: field('message'),
    submit: () => user.click(screen.getByRole('button', { name: t(locale, 'contact.submit') })),
    errors: () => within(screen.getByRole('alert')).getAllByRole('listitem').map((li) => li.textContent?.replace(/^·\s*/, '')),
  };
}

const VALID = { name: '홍길동', email: 'visitor@example.test', message: '포트폴리오 잘 봤습니다. 연락 부탁드려요.' };

describe('ContactSection — 클라이언트 검증', () => {
  it('[AC-7.1] 필수값이 비면 서버에 보내지 않고 이름·이메일·메시지 오류를 알린다', { tags: ['regression', 'nightly'] }, async () => {
    const bodies = respondWith(() => HttpResponse.json(sent200));
    const form = renderForm('en');

    await form.submit();
    expect(form.errors()).toEqual([
      t('en', 'contact.validation.name'),
      t('en', 'contact.validation.email'),
      t('en', 'contact.validation.message'),
    ]);
    expect(bodies).toHaveLength(0);
  });

  it('[AC-7.2] 이메일 형식이 틀리거나 메시지가 10자 미만이면 해당 오류를 알린다', { tags: ['regression', 'nightly'] }, async () => {
    const bodies = respondWith(() => HttpResponse.json(sent200));
    const form = renderForm('ko');

    await form.user.type(form.name, VALID.name);
    await form.user.type(form.email, 'visitor@');
    await form.user.type(form.message, '짧아요');
    await form.submit();

    expect(form.errors()).toEqual([t('ko', 'contact.validation.emailFormat'), t('ko', 'contact.validation.messageLength')]);
    expect(bodies).toHaveLength(0);
  });

  it('[AC-7.3] 오류가 보이는 동안 입력을 고치면 즉시 다시 검증한다', { tags: ['regression', 'nightly'] }, async () => {
    respondWith(() => HttpResponse.json(sent200));
    const form = renderForm('ko');
    await form.submit();
    expect(form.errors()).toHaveLength(3);

    await form.user.type(form.name, VALID.name);
    expect(form.errors()).toEqual([t('ko', 'contact.validation.email'), t('ko', 'contact.validation.message')]);

    await form.user.type(form.email, VALID.email);
    await form.user.type(form.message, VALID.message);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  /**
   * ⚠️ 결함 의심 #2 — 클라이언트는 `form.message.length`(공백 포함)로, 서버는 `message.trim().length`로 10자를 센다.
   * 공백으로 길이만 채운 메시지는 클라이언트를 통과해 서버에서 400이 나고, 사용자는 원인 없는 실패 안내만 본다.
   *
   * KNOWN DEFECT — `it.fails`: 기대(서버와 같은 판정)는 그대로 두고 "현재 실패함"을 기록한다.
   * ContactSection이 trim 기준으로 고쳐지면 이 테스트가 빨갛게 바뀐다 → 그때 `.fails`를 지운다.
   */
  it.fails('[AC-7.6] 공백으로 길이만 채운 메시지는 클라이언트에서 막는다', { tags: ['regression', 'nightly'] }, async () => {
    const bodies = respondWith(() => HttpResponse.json({ ok: false, error: 'Message must be at least 10 characters' }, { status: 400 }));
    const form = renderForm('ko');

    await form.user.type(form.name, VALID.name);
    await form.user.type(form.email, VALID.email);
    await form.user.type(form.message, 'a' + ' '.repeat(9));
    await form.submit();

    expect(form.errors()).toEqual([t('ko', 'contact.validation.messageLength')]);
    expect(bodies).toHaveLength(0);
  });
});

describe('ContactSection — 전송 결과', () => {
  it('[AC-7.4] 성공하면 전송 중 표시 뒤 성공 안내를 보이고 폼을 비운다', { tags: ['smoke', 'regression', 'nightly'] }, async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    const bodies = respondWith(async () => {
      await gate;
      return HttpResponse.json(sent200);
    });
    const form = renderForm('ko');

    await form.user.type(form.name, VALID.name);
    await form.user.type(form.email, VALID.email);
    await form.user.type(form.message, VALID.message);
    await form.submit();

    const pending = await screen.findByRole('button', { name: t('ko', 'contact.sending') });
    expect(pending).toBeDisabled();

    release();
    expect(await screen.findByRole('status')).toHaveTextContent(t('ko', 'contact.success'));
    expect(bodies).toEqual([VALID]);
    for (const input of [form.name, form.email, form.message]) expect(input).toHaveValue('');
    expect(screen.getByRole('button', { name: t('ko', 'contact.submit') })).toBeEnabled();
  });

  it('[AC-7.5] 503은 실패 안내와 메일 대체 링크, 그 밖의 실패는 안내만, 네트워크 오류는 네트워크 안내와 대체 링크를 보인다', { tags: ['regression', 'nightly'] }, async () => {
    const cases = [
      { name: '503', response: () => HttpResponse.json(notConfigured503, { status: 503 }), text: 'contact.error', fallback: true },
      { name: '500', response: () => HttpResponse.json(failed500, { status: 500 }), text: 'contact.error', fallback: false },
      { name: 'network', response: () => HttpResponse.error(), text: 'contact.networkError', fallback: true },
    ] as const;

    for (const { name, response, text, fallback } of cases) {
      respondWith(response);
      const form = renderForm('en');
      await form.user.type(form.name, VALID.name);
      await form.user.type(form.email, VALID.email);
      await form.user.type(form.message, VALID.message);
      await form.submit();

      const status = await screen.findByRole('status');
      expect(status, name).toHaveTextContent(t('en', text));
      const mail = within(status).queryByRole('link', { name: t('en', 'contact.fallback') });
      if (fallback) expect(mail, name).toHaveAttribute('href', `mailto:${profileData.email}`);
      else expect(mail, name).not.toBeInTheDocument();
      // 실패하면 입력을 지우지 않는다 — 다시 보내거나 복사할 수 있어야 한다
      expect(form.message, name).toHaveValue(VALID.message);

      form.unmount();
    }
  });
});
