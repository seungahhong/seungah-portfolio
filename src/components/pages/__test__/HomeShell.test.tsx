import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { HomeShell } from '../HomeShell';
import { I18nProvider } from '@/lib/i18n/provider';
import unavailable from '@/components/chat/__test__/fixtures/chat.get.200.available-false.json';

/**
 * API 경계: ① MSW — 챗 탭이 마운트되며 부르는 GET /api/chat. fixture: ③ 내부 라우트 코드 유도 [실측 캡처 아님].
 * 셀렉터: 1 getAllByRole('tabpanel'), 9 locator('script[type="application/ld+json"]') — 사유는 테스트 주석.
 */
const server = setupServer(http.get(new URL('/api/chat', window.location.origin).toString(), () => HttpResponse.json(unavailable)));
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe('HomeShell', () => {
  it('[AC-12.10] 홈 JSON-LD는 탭 패널 밖에 있어 어느 탭이 활성이든 노출된다', { tags: ['regression', 'nightly'] }, async () => {
    // 9 locator 사유: <script>는 접근성 트리에 없다(사다리 1~8 불가). 결합 비용: script 태그 출력 방식에 묶인다.
    const { container } = render(
      <I18nProvider locale="ko">
        <HomeShell locale="ko">
          <p>본문</p>
        </HomeShell>
      </I18nProvider>
    );
    await screen.findAllByRole('tabpanel');

    const script = container.querySelector('script[type="application/ld+json"]')!;
    expect(script).not.toBeNull();
    // 패널 안에 있으면 숨겨진 패널과 함께 묻힌다 — 구조화 데이터는 활성 탭과 무관해야 한다
    expect(script.closest('[role="tabpanel"]')).toBeNull();
    const panels = screen.getAllByRole('tabpanel', { hidden: true });
    expect(panels).toHaveLength(2);
    for (const panel of panels) expect(panel.contains(script)).toBe(false);

    const graph = JSON.parse(script.textContent ?? '{}') as { '@graph': Array<{ '@type': string }> };
    expect(graph['@graph'].map((node) => node['@type'])).toEqual(['WebSite', 'ProfilePage', 'Person', 'FAQPage', 'ItemList']);
  });
});
