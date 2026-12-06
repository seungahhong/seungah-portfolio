import { test, expect } from '@playwright/test';
import { routeApi } from './fixtures/api';
import { SECTIONS } from '../src/lib/sections';
import { t } from '../src/lib/i18n/t';

test.beforeEach(async ({ page }) => routeApi(page));

/**
 * 스크롤·IntersectionObserver 타이밍에 의존한다. 다른 E2E와 같이 regression mock 패스(merge)와 nightly mock 패스에서 돈다
 * (nightly ⊇ regression — nightly 전용으로 빼지 않는다). 타이밍 때문에 flaky가 보이면 크리티컬 subset에서 뺄지 다시 판단한다.
 * (jsdom에는 IntersectionObserver가 없어 Integration으로는 원리적으로 검증할 수 없다.)
 */
test('[AC-6.1] 섹션으로 스크롤하면 목차의 활성 항목이 따라온다', { tag: ['@regression', '@nightly', '@e2e-mock'] }, async ({ page }) => {
  await page.goto('/');

  for (const section of ['career', 'faq'] as const) {
    await page.locator(`#${section}`).scrollIntoViewIfNeeded();
    const label = t('ko', SECTIONS.find((s) => s.id === section)!.labelKey);
    // exact: true 필수 — 부분 일치면 FAQ 앵커(aria-label="총 경력과…")까지 함께 잡힌다.
    await expect(page.getByRole('link', { name: label, exact: true })).toHaveAttribute(
      'aria-current',
      'true',
      { timeout: 10_000 }
    );
  }
});

test('[AC-6.2] 모든 섹션 앵커가 실제로 문서에 존재한다', { tag: ['@regression', '@nightly', '@e2e-mock'] }, async ({ page }) => {
  await page.goto('/');
  for (const section of SECTIONS) {
    await expect(page.locator(`#${section.id}`)).toHaveCount(1);
  }
});
