import { test, expect } from '@playwright/test';
import { routeApi, isLiveMode, CHAT_REPLY } from './fixtures/api';
import { t } from '../src/lib/i18n/t';

test.beforeEach(async ({ page }) => routeApi(page));

/**
 * 스펙은 한 벌이고 모드 태그가 분기한다.
 * - `@e2e-mock`  : fixture 응답으로 결정론 실행 (CI 기본)
 * - `@e2e-live`  : 실제 Groq 연동 확인 — `pnpm test:e2e:regression:live`로만, 수동 on-demand
 *
 * ⚠️ mock 통과는 연동 검증이 아니다. fixture는 캡처 시점 스냅샷이다.
 */
/**
 * live 분기 오라클 — 실제 응답 내용은 예측할 수 없으므로 정확 출력 대신 **계약 형태 + 화면 도달**을 본다:
 * POST /api/chat가 200이고 본문이 비어 있지 않으며, 그 응답의 첫 구절이 화면에 렌더된다.
 * (예전 오라클 `getByText(/\S/).last()`는 페이지의 아무 텍스트에나 걸려 키 없이도 초록이 됐다 — 거짓 통과.)
 * 서버에 GROQ_API_KEY가 없으면 연동을 검증할 수 없으므로 초록 대신 환경 사유로 skip한다(UNVERIFIED).
 * 셀렉터: 어시스턴트 말풍선에는 role·이름이 없고 응답 문구도 예측 불가라, 응답 본문에서 뽑은 구절로 getByText(4)를 쓴다.
 */
test('[AC-5.9] 챗 탭에서 메시지를 보내면 응답이 화면에 나타난다', { tag: ['@regression', '@nightly', '@e2e-mock', '@e2e-live'] }, async ({ page }) => {
  if (isLiveMode) {
    const { available } = (await (await page.request.get('/api/chat')).json()) as { available?: boolean };
    test.skip(available !== true, '환경: 서버에 GROQ_API_KEY가 없어 실제 Groq 연동을 검증할 수 없다(UNVERIFIED) — 키를 넣고 다시 실행');
  }

  await page.goto('/?tab=chat');

  const input = page.getByRole('textbox').first();
  await input.fill('안녕하세요');
  const reply = page.waitForResponse((res) => res.url().endsWith('/api/chat') && res.request().method() === 'POST');
  await input.press('Enter');

  if (isLiveMode) {
    const response = await reply;
    expect(response.status()).toBe(200);
    const body = (await response.text()).trim();
    expect(body).not.toBe('');
    // 마크다운 기호를 걷어낸 첫 비어 있지 않은 줄의 앞부분 — 렌더 후에도 텍스트로 남는 구절.
    // 빈 구절이면 다시 아무 텍스트에나 걸리므로 먼저 막는다.
    const snippet = (body.split('\n').map((line) => line.replace(/[*_#>`[\]()|-]/g, '').trim()).find(Boolean) ?? '').slice(0, 12);
    expect(snippet).not.toBe('');
    await expect(page.getByText(snippet, { exact: false }).last()).toBeVisible({ timeout: 30_000 });
  } else {
    await reply;
    await expect(page.getByText(CHAT_REPLY)).toBeVisible();
  }
});

test('[AC-5.10] 보낸 메시지가 대화에 남는다', { tag: ['@regression', '@nightly', '@e2e-mock'] }, async ({ page }) => {
  await page.goto('/?tab=chat');
  const input = page.getByRole('textbox').first();
  await input.fill('경력이 궁금합니다');
  await input.press('Enter');
  await expect(page.getByText('경력이 궁금합니다')).toBeVisible();
});

// ADR 0005 — 자격증명이 없으면 죽는 대신 축소한다.
test('[AC-5.11] 자격증명이 없으면 챗이 비활성 안내를 띄운다', { tag: ['@regression', '@nightly', '@e2e-mock'] }, async ({ page }) => {
  // 이 시나리오만 available:false로 되돌린다 (webServer는 이미 빈 자격증명으로 떠 있다).
  await page.route('**/api/chat', (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ json: { available: false } })
      : route.fulfill({ status: 503, json: { available: false } })
  );
  await page.goto('/?tab=chat');
  await expect(page.getByText(t('ko', 'chat.unavailable'))).toBeVisible();
});
