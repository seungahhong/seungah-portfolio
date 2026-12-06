import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { within } from '@testing-library/react';
import GlobalNotFound, { metadata } from '../global-not-found';
import { t } from '@/lib/i18n/t';
import { SITE_URL } from '@/lib/seo/config';

/**
 * 전역 404 — 루트 레이아웃이 (ko)·(en) 둘이라 매칭 실패 URL을 감쌀 레이아웃이 없다(references/seo-geo.md "404").
 * 이 파일이 없거나 metadataBase가 빠지면 og:image가 localhost를 가리키는 lang 없는 기본 404가 나간다.
 * 산출물 단의 같은 기준은 verify:runtime V7이 본다 — 여기서는 컴포넌트·메타데이터 계약을 빠르게 본다.
 *
 * API 경계: ② 모듈 double — 전역 CSS(Tailwind PostCSS가 테스트 런타임에서 로드되지 않음). 스타일은 검증 범위 밖.
 * 셀렉터: 1 getByRole('link', { name }) — <html>은 testing-library 컨테이너에 그릴 수 없어
 *   서버 렌더 마크업을 DOMParser로 문서로 만들어 lang을 읽고, 그 body 내용을 jsdom 문서의 컨테이너에 붙여 조회한다
 *   (DOMParser 문서에는 window가 없어 접근성 이름을 계산하지 못한다).
 */
vi.mock('../globals.css', () => ({}));

function renderDocument() {
  const doc = new DOMParser().parseFromString(renderToStaticMarkup(<GlobalNotFound />), 'text/html');
  const container = document.body.appendChild(document.createElement('div'));
  container.innerHTML = doc.body.innerHTML;
  return { lang: doc.documentElement.getAttribute('lang'), body: within(container) };
}

describe('전역 404', () => {
  it('[AC-27.1] 404 제목은 두 언어를 함께 싣고 메타 기준 주소는 사이트 주소다', { tags: ['regression', 'nightly'] }, () => {
    expect(metadata.title).toEqual(expect.stringContaining(t('ko', 'notFound.title')));
    expect(metadata.title).toEqual(expect.stringContaining(t('en', 'notFound.title')));

    // metadataBase는 string | URL 타입이다 — 어느 쪽이든 URL로 읽는다
    const base = new URL(String(metadata.metadataBase));
    expect(base.origin).toBe(new URL(SITE_URL).origin);
    expect(base.hostname).not.toBe('localhost');
  });

  it('[AC-27.2] 404 문서는 한국어 lang을 갖고 두 언어 홈으로 가는 링크를 둔다', { tags: ['regression', 'nightly'] }, () => {
    const { lang, body } = renderDocument();

    expect(lang).toMatch(/^ko/);
    expect(body.getByRole('heading', { level: 1, name: t('ko', 'notFound.title') })).toBeTruthy();
    expect(body.getByRole('link', { name: t('ko', 'notFound.home') }).getAttribute('href')).toBe('/');

    const english = body.getByRole('link', { name: t('en', 'notFound.home') });
    expect(english.getAttribute('href')).toBe('/en');
    expect(english.getAttribute('hreflang')).toBe('en');
  });
});
