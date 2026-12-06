'use client';
// 이 파일은 클라이언트 훅(useT)을 직접 호출한다. 지시어가 없으면 arch-guard R2가
// "서버 모듈이 클라이언트 값을 import했다"로 판정한다(가드는 파일 단위). vitest에서 이 지시어는 무해하다.
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { RootShell } from '../RootShell';
import { useT } from '@/lib/i18n/useT';
import ko from '@/lib/i18n/ko.json';
import en from '@/lib/i18n/en.json';

/**
 * RootShell — 두 루트 레이아웃((ko)·(en))이 공유하는 html·폰트·프로바이더·헤더 껍데기(ADR 0001).
 * 루트 레이아웃 테스트([AC-3.9] 등)는 레이아웃이 넘긴 로케일이 `<html lang>`에 닿는지만 본다.
 * 여기서는 **같은 로케일이 클라이언트 컨텍스트(useT)까지 내려가는지**를 본다 — 둘이 어긋나면
 * 서버 첫 렌더부터 lang과 문구 언어가 섞인다(references/i18n.md "로케일 결정").
 *
 * API 경계: ② 모듈 double — next/font/google(빌드 때 치환되는 모듈), next/navigation(앱 라우터 밖),
 *   전역 CSS(테스트 런타임에서 PostCSS 미로드). 폰트·스타일·실제 경로 판정은 검증 범위 밖.
 *   window.matchMedia — jsdom에 없어 테마 프로바이더(next-themes)용으로 '라이트' 고정 대역을 둔다(테마 판정은 범위 밖).
 * 셀렉터: 해당 없음 — <html>은 testing-library 컨테이너에 그릴 수 없어 서버 렌더 마크업 문자열을 본다.
 */
vi.mock('@/app/globals.css', () => ({}));
vi.mock('next/font/google', () => ({
  Geist: () => ({ variable: 'font-sans' }),
  Geist_Mono: () => ({ variable: 'font-mono' }),
}));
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

function LocaleProbe() {
  const { locale, t } = useT();
  return (
    <p data-probe>
      {locale}|{t('notFound.home')}
    </p>
  );
}

describe('RootShell', () => {
  it('[AC-30.1] 받은 로케일을 html lang과 클라이언트 번역 컨텍스트에 같은 값으로 내려준다', { tags: ['regression', 'nightly'] }, () => {
    const expectedHome = { ko: ko.notFound.home, en: en.notFound.home };

    for (const locale of ['ko', 'en'] as const) {
      const html = renderToStaticMarkup(
        <RootShell locale={locale}>
          <LocaleProbe />
        </RootShell>
      );

      const doc = new DOMParser().parseFromString(html, 'text/html');

      expect(doc.documentElement.getAttribute('lang'), locale).toMatch(new RegExp(`^${locale}`));
      // 프로브는 테스트가 만든 요소라 셀렉터 사다리 대상이 아니다
      const probe = doc.querySelector('[data-probe]');
      expect(probe?.textContent, locale).toBe(`${locale}|${expectedHome[locale]}`);
      // 본문은 스킵 링크 대상(#main-content) 안에 그린다
      expect(probe?.closest('main')?.id, locale).toBe('main-content');
    }
  });
});
