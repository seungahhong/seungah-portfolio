'use client';
// 이 파일은 클라이언트 훅(useTab)을 직접 호출한다. 지시어가 없으면 arch-guard R2가
// "서버 모듈이 클라이언트 값을 import했다"로 판정한다(가드는 파일 단위). vitest에서 이 지시어는 무해하다.

import { describe, it, expect, afterEach, vi } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { TabProvider, useTab } from '../TabContext';

/**
 * API 경계: ② 모듈 double — next/navigation useRouter. router.replace에 넘기는 인자(계약)를 본다.
 * 실제 주소창 변화·뒤로가기는 E2E [AC-2.1]~[AC-2.4]. 셀렉터: 해당 없음(비-DOM, renderHook).
 */
const { replace } = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace, push: vi.fn(), prefetch: vi.fn() }) }));

function renderAt(url: string) {
  window.history.replaceState(null, '', url);
  return renderHook(() => useTab(), { wrapper: TabProvider });
}

afterEach(() => {
  replace.mockClear();
  window.history.replaceState(null, '', '/');
});

describe('TabProvider', () => {
  it('[AC-2.5] 마운트 후 ?tab=chat이면 챗, 다른 값이나 값이 없으면 포트폴리오다', { tags: ['regression', 'nightly'] }, async () => {
    const chat = renderAt('/?tab=chat');
    await waitFor(() => expect(chat.result.current.activeTab).toBe('chat'));
    chat.unmount();

    // 섹션 id도 같은 파라미터를 쓰지만 챗이 아니므로 포트폴리오에 머문다(lib/sections.ts)
    for (const url of ['/?tab=about', '/?tab=CHAT', '/en']) {
      const { result, unmount } = renderAt(url);
      await waitFor(() => expect(result.current.activeTab, url).toBe('portfolio'));
      unmount();
    }
  });

  it('[AC-2.6] 챗으로 바꾸면 다른 쿼리를 보존한 채 ?tab=chat으로 replace하고 스크롤하지 않는다', { tags: ['regression', 'nightly'] }, () => {
    const { result } = renderAt('/en?ref=blog');
    act(() => result.current.setActiveTab('chat'));

    expect(result.current.activeTab).toBe('chat');
    expect(replace).toHaveBeenCalledWith('/en?ref=blog&tab=chat', { scroll: false });
  });

  it('[AC-2.7] 포트폴리오로 바꾸면 tab을 지우고, 남는 쿼리가 없으면 경로만 남긴다', { tags: ['regression', 'nightly'] }, () => {
    const withOther = renderAt('/en?tab=chat&ref=blog');
    act(() => withOther.result.current.setActiveTab('portfolio'));
    expect(replace).toHaveBeenLastCalledWith('/en?ref=blog', { scroll: false });
    withOther.unmount();

    const onlyTab = renderAt('/?tab=chat');
    act(() => onlyTab.result.current.setActiveTab('portfolio'));
    // `/?`처럼 빈 쿼리를 남기지 않는다
    expect(replace).toHaveBeenLastCalledWith('/', { scroll: false });
  });

  it('[AC-2.8] popstate가 오면 URL에서 탭 상태를 다시 읽는다', { tags: ['regression', 'nightly'] }, async () => {
    const { result } = renderAt('/');
    await waitFor(() => expect(result.current.activeTab).toBe('portfolio'));

    act(() => {
      window.history.pushState(null, '', '/?tab=chat');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(result.current.activeTab).toBe('chat');

    act(() => {
      window.history.pushState(null, '', '/');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(result.current.activeTab).toBe('portfolio');
  });
});
