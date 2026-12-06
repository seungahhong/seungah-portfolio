import { describe, it, expect, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import KoRootLayout, { metadata } from '../layout';

/**
 * 루트 레이아웃(ko) — <html lang>은 루트 레이아웃에서만 지정할 수 있어 로케일마다 루트가 따로 있다(ADR 0001).
 * 이 파일이 'en'을 넘기거나 RootShell을 거치지 않아도 빌드는 통과하고, 한국어 페이지 전체의 lang·canonical이 틀어진다.
 *
 * API 경계: ② 모듈 double — next/font/google(Next 컴파일러가 빌드 때 치환하는 모듈이라 테스트 런타임에서 호출 불가),
 *   next/navigation(앱 라우터 밖), 전역 CSS(Tailwind PostCSS 플러그인이 vite 테스트 런타임에서 로드되지 않음).
 *   폰트 로딩·실제 경로 판정·스타일은 검증 범위 밖이다.
 * 셀렉터: 해당 없음 — 서버 렌더 마크업 문자열을 본다(<html>은 testing-library 컨테이너에 그릴 수 없다).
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

const MARKER = 'root-layout-child';

describe('루트 레이아웃 (ko)', () => {
  it('[AC-3.9] 한국어 루트는 html lang을 ko로 두고 본문을 #main-content 안에 그리며 canonical은 홈이다', { tags: ['smoke', 'regression', 'nightly'] }, () => {
    const html = renderToStaticMarkup(createElement(KoRootLayout, null, createElement('p', null, MARKER)));

    // verify-runtime V2와 같은 기준 — 지역 코드(ko-KR 등)는 고정하지 않는다
    expect(html.match(/<html[^>]*\slang="([^"]+)"/)?.[1]).toMatch(/^ko/);
    expect(html).toMatch(new RegExp(`<main[^>]*id="main-content"[^>]*>[\\s\\S]*${MARKER}[\\s\\S]*</main>`));
    expect(metadata.alternates?.canonical).toBe('/');
  });
});
