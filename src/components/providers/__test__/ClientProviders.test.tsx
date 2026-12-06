'use client';
// 이 파일은 클라이언트 훅(useT·useTab)을 직접 호출한다. 지시어가 없으면 arch-guard R2가
// "서버 모듈이 클라이언트 값을 import했다"로 판정한다(가드는 파일 단위). vitest에서 이 지시어는 무해하다.
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ClientProviders } from '../ClientProviders';
import { useT } from '@/lib/i18n/useT';
import { useTab } from '@/components/providers/TabContext';
import ko from '@/lib/i18n/ko.json';
import en from '@/lib/i18n/en.json';

/**
 * ClientProviders — 테마·번역·탭 프로바이더를 한 번에 감싸는 클라이언트 경계.
 * 번역 프로바이더가 로케일을 못 받으면 클라이언트 컴포넌트가 기본(ko)으로 그려져 영어 페이지에 한국어가 섞이고,
 * 탭 프로바이더가 빠지면 `useTab()`은 기본 컨텍스트(no-op setter)로 떨어져 탭 클릭이 **조용히** 무시된다.
 * 그래서 setter가 실제로 상태를 바꾸는지까지 본다. URL 동기화 계약 자체는 TabContext [AC-2.x]가 본다.
 *
 * API 경계: ② 모듈 double — next/navigation(앱 라우터 밖). 실제 주소 갱신은 범위 밖(E2E [AC-2.1]~[AC-2.4]).
 *   window.matchMedia — jsdom에 없어 next-themes용 '라이트' 고정 대역(테마 판정은 범위 밖).
 * 셀렉터: 1 getByRole('button', { name }) — 테스트가 만든 프로브 버튼. 4 getByText — 프로브 출력.
 */
vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), prefetch: vi.fn() }),
}));

beforeAll(() => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
  }));
});
afterAll(() => vi.unstubAllGlobals());

function Probe() {
  const { locale, t } = useT();
  const { activeTab, setActiveTab } = useTab();
  return (
    <>
      <p>{`${locale}|${t('notFound.home')}|${activeTab}`}</p>
      <button type="button" onClick={() => setActiveTab('chat')}>
        to-chat
      </button>
    </>
  );
}

describe('ClientProviders', () => {
  it('[AC-31.1] 하위 컴포넌트는 주입된 로케일로 번역을 읽고 탭 상태를 실제로 바꿀 수 있다', { tags: ['regression', 'nightly'] }, async () => {
    const user = userEvent.setup();

    for (const [locale, copy] of [['ko', ko], ['en', en]] as const) {
      const view = render(
        <ClientProviders locale={locale}>
          <Probe />
        </ClientProviders>
      );

      expect(screen.getByText(`${locale}|${copy.notFound.home}|portfolio`)).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'to-chat' }));
      expect(screen.getByText(`${locale}|${copy.notFound.home}|chat`)).toBeInTheDocument();
      view.unmount();
    }
  });
});
