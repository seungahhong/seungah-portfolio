import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, within, fireEvent, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SectionNav } from '../SectionNav';
import { I18nProvider } from '@/lib/i18n/provider';
import { t } from '@/lib/i18n/t';
import { SECTIONS, sectionPath } from '@/lib/sections';
import type { Locale } from '@/lib/i18n/constants';

/**
 * API 경계: 해당 없음. jsdom에 없는 브라우저 API(IntersectionObserver·matchMedia·scrollIntoView)만 대역으로 둔다.
 * 실제 스크롤 위치·활성 항목 추종은 E2E [AC-6.1]. 셀렉터: 1 getByRole('navigation' | 'link').
 */
type IOCallback = (entries: Partial<IntersectionObserverEntry>[]) => void;
let observerCallback: IOCallback | null = null;
let reduceMotion = false;
const scrolled: Array<{ id: string; options: ScrollIntoViewOptions | undefined }> = [];

beforeEach(() => {
  observerCallback = null;
  reduceMotion = false;
  scrolled.length = 0;
  window.history.replaceState(null, '', '/');

  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: IOCallback) {
        observerCallback = callback;
      }
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    }
  );
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('reduce') && reduceMotion,
    media: query,
    addEventListener() {},
    removeEventListener() {},
  }));
  Element.prototype.scrollIntoView = function (this: Element, options?: boolean | ScrollIntoViewOptions) {
    scrolled.push({ id: this.id, options: typeof options === 'object' ? options : undefined });
  };
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** 목차 + 실제 섹션 요소를 함께 그린다(SectionNav는 document에서 섹션을 찾는다) */
function renderNav(locale: Locale = 'ko') {
  const view = render(
    <I18nProvider locale={locale}>
      <SectionNav />
      {SECTIONS.map((section) => (
        <section key={section.id} id={section.id} aria-label={section.id} />
      ))}
    </I18nProvider>
  );
  const nav = screen.getByRole('navigation', { name: t(locale, 'nav.sections') });
  return { nav, unmount: view.unmount, link: (id: string) => within(nav).getByRole('link', { name: t(locale, SECTIONS.find((s) => s.id === id)!.labelKey) }) };
}

describe('SectionNav — 링크', () => {
  it('[AC-6.6] 목차 링크는 SECTIONS 순서이고 href는 로케일 섹션 주소다', { tags: ['regression', 'nightly'] }, () => {
    for (const locale of ['ko', 'en'] as const) {
      const { nav, unmount } = renderNav(locale);
      const links = within(nav).getAllByRole('link');
      expect(links.map((link) => link.textContent)).toEqual(SECTIONS.map((s) => t(locale, s.labelKey)));
      expect(links.map((link) => link.getAttribute('href'))).toEqual(SECTIONS.map((s) => sectionPath(locale, s.id)));
      unmount();
    }
  });

  it('[AC-6.7] 일반 클릭은 history만 바꾸고 섹션으로 스크롤·포커스하며, 동작 줄이기 설정이면 즉시 이동한다', { tags: ['regression', 'nightly'] }, async () => {
    const user = userEvent.setup();
    const pushState = vi.spyOn(window.history, 'pushState');
    const { link } = renderNav();

    await user.click(link('career'));
    expect(pushState).toHaveBeenCalledWith(null, '', '/?tab=career');
    expect(scrolled.at(-1)).toEqual({ id: 'career', options: { behavior: 'smooth', block: 'start' } });
    // 해시 링크가 하던 포커스 이동을 대신한다 — 없으면 키보드 사용자가 목차에 갇힌다
    const section = document.getElementById('career')!;
    expect(section).toHaveFocus();
    expect(section).toHaveAttribute('tabindex', '-1');

    reduceMotion = true;
    await user.click(link('faq'));
    expect(scrolled.at(-1)).toEqual({ id: 'faq', options: { behavior: 'auto', block: 'start' } });
  });

  it('[AC-6.8] 수정키 클릭은 막지 않고 브라우저 기본 동작(새 탭 열기)에 맡긴다', { tags: ['regression', 'nightly'] }, () => {
    const pushState = vi.spyOn(window.history, 'pushState');
    const { link } = renderNav();
    // jsdom의 링크 이동을 끄되, 컴포넌트가 막았는지는 그 전에 기록한다(React 핸들러가 먼저 돈다)
    const prevented: boolean[] = [];
    const record = (event: MouseEvent) => {
      prevented.push(event.defaultPrevented);
      event.preventDefault();
    };
    window.addEventListener('click', record);

    for (const modifier of ['metaKey', 'ctrlKey', 'shiftKey', 'altKey'] as const) {
      fireEvent.click(link('projects'), { [modifier]: true });
    }
    window.removeEventListener('click', record);

    expect(prevented).toEqual([false, false, false, false]);
    expect(pushState).not.toHaveBeenCalled();
    expect(scrolled).toHaveLength(0);
  });
});

describe('SectionNav — URL·스크롤 위치', () => {
  it('[AC-6.9] 진입·popstate 시 ?tab=<섹션>으로 스크롤하고 chat이나 모르는 값은 무시한다', { tags: ['regression', 'nightly'] }, () => {
    window.history.replaceState(null, '', '/?tab=faq');
    renderNav();
    expect(scrolled.map((entry) => entry.id)).toEqual(['faq']);

    act(() => {
      window.history.pushState(null, '', '/?tab=study');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(scrolled.map((entry) => entry.id)).toEqual(['faq', 'study']);

    for (const url of ['/?tab=chat', '/?tab=unknown', '/']) {
      act(() => {
        window.history.pushState(null, '', url);
        window.dispatchEvent(new PopStateEvent('popstate'));
      });
    }
    expect(scrolled.map((entry) => entry.id)).toEqual(['faq', 'study']);
  });

  it('[AC-6.10] 화면에 들어온 섹션 중 가장 위쪽이 현재 항목(aria-current)이 된다', { tags: ['regression', 'nightly'] }, () => {
    const { link } = renderNav();
    expect(link('about')).toHaveAttribute('aria-current', 'true');

    act(() =>
      observerCallback!([
        { isIntersecting: true, target: document.getElementById('projects')!, boundingClientRect: { top: 400 } as DOMRect },
        { isIntersecting: true, target: document.getElementById('career')!, boundingClientRect: { top: 120 } as DOMRect },
        { isIntersecting: false, target: document.getElementById('about')!, boundingClientRect: { top: -300 } as DOMRect },
      ])
    );

    expect(link('career')).toHaveAttribute('aria-current', 'true');
    for (const id of ['about', 'projects', 'study', 'faq', 'contact']) {
      expect(link(id)).not.toHaveAttribute('aria-current');
    }
  });
});
