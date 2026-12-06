import { test, expect } from '@playwright/test';
import { routeApi } from './fixtures/api';
import { t } from '../src/lib/i18n/t';

const PORTFOLIO = t('ko', 'nav.tab.portfolio');
const CHAT = t('ko', 'nav.tab.chat');

/**
 * showstopper만 본다 — 홈이 뜨고 두 탭이 전환되는가. 얕은 reachability다.
 * smoke는 live 모드 전용이다(@e2e-mock·mock 주입 없음) — `test:e2e:smoke:live`로 돈다. /api/*를 부르지 않으므로
 * main PR 게이트(test-pr.yml)에서 자격증명 없이 돌아도 외부 호출이 생기지 않는다.
 * smoke ⊆ regression이라 붙는 @regression의 오라클도 이 수준으로 얕다 — 깊은 회귀는 TabNavigation.test.tsx가 맡는다.
 */
test('[AC-1.10] 홈에서 두 탭이 보이고 챗 탭으로 전환된다', { tag: ['@smoke', '@regression', '@nightly', '@e2e-live'] }, async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('tab', { name: PORTFOLIO })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('tab', { name: CHAT }).click();
  await expect(page.getByRole('tab', { name: CHAT })).toHaveAttribute('aria-selected', 'true');
});

test.describe('외부 API를 fixture로 가로챈다', () => {
  test.beforeEach(async ({ page }) => routeApi(page));

  test('[AC-1.11] 실제 브라우저에서 화살표 키로 탭이 이동한다', { tag: ['@regression', '@nightly', '@e2e-mock'] }, async ({ page }) => {
    await page.goto('/');
    await page.getByRole('tab', { name: PORTFOLIO }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('tab', { name: CHAT })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('tab', { name: CHAT })).toBeFocused();
  });
});
