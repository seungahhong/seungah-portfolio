import { describe, it, expect, afterEach, vi } from 'vitest';
import { render } from '@testing-library/react';

/**
 * API 경계: ② 모듈 double — next/navigation(usePathname)·next/script(Script). gtag.js를 실제로 내려받지 않는다.
 * 큐(dataLayer)에 무엇이 쌓이는지까지만 본다. 셀렉터: 해당 없음(비-DOM — Script props·dataLayer).
 * 측정 ID·NODE_ENV는 모듈 로드 시점에 읽히므로 env를 바꾼 뒤 컴포넌트를 새로 import한다.
 */
const { path, scriptProps } = vi.hoisted(() => ({
  path: { current: '/' },
  scriptProps: [] as Array<Record<string, unknown>>,
}));
vi.mock('next/navigation', () => ({ usePathname: () => path.current }));
vi.mock('next/script', () => ({
  default: (props: Record<string, unknown>) => {
    scriptProps.push(props);
    return null;
  },
}));

async function loadComponent(env: { id: string; nodeEnv: string }) {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_GA_ID', env.id);
  vi.stubEnv('NODE_ENV', env.nodeEnv);
  delete window.dataLayer;
  return (await import('../GoogleAnalytics')).GoogleAnalytics;
}

/** 큐 항목을 "명령:첫 문자열 인자"로 요약한다 — js 명령의 Date 인자는 생략 */
const commands = () =>
  (window.dataLayer ?? []).map((entry) => {
    const [name, arg] = Array.from(entry as ArrayLike<unknown>);
    return typeof arg === 'string' ? `${String(name)}:${arg}` : String(name);
  });

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
  scriptProps.length = 0;
  path.current = '/';
  delete window.dataLayer;
});

describe('GoogleAnalytics', () => {
  it('[AC-15.4] 계측이 꺼져 있으면 아무것도 그리지 않고 큐도 만들지 않는다', { tags: ['regression', 'nightly'] }, async () => {
    for (const env of [
      { id: '', nodeEnv: 'production' },
      { id: 'G-TEST', nodeEnv: 'development' },
    ]) {
      const GoogleAnalytics = await loadComponent(env);
      const { container, unmount } = render(<GoogleAnalytics />);
      expect(container, JSON.stringify(env)).toBeEmptyDOMElement();
      expect(scriptProps, JSON.stringify(env)).toHaveLength(0);
      expect(window.dataLayer, JSON.stringify(env)).toBeUndefined();
      unmount();
    }
  });

  it('[AC-15.5] 켜져 있으면 측정 ID로 스크립트를 싣고, 초기화는 한 번·경로가 바뀔 때마다 page_view를 보낸다', { tags: ['regression', 'nightly'] }, async () => {
    const GoogleAnalytics = await loadComponent({ id: 'G-TEST', nodeEnv: 'production' });
    const { rerender } = render(<GoogleAnalytics />);

    // 주소는 기대값일 뿐 내려받지 않는다(next/script double)
    expect(scriptProps.at(-1)).toMatchObject({ strategy: 'afterInteractive' });
    expect(String(scriptProps.at(-1)?.src)).toMatch(/^https:\/\/www\.googletagmanager\.com\/gtag\/js\?id=G-TEST$/);
    // config가 page_view보다 먼저 큐에 들어가야 한다(GoogleAnalytics 주석)
    expect(commands()).toEqual(['js', 'config:G-TEST', 'event:page_view']);

    path.current = '/en';
    rerender(<GoogleAnalytics />);
    rerender(<GoogleAnalytics />); // 같은 경로로 다시 그려도 중복 전송하지 않는다
    expect(commands().filter((c) => c === 'event:page_view')).toHaveLength(2);
    expect(commands().filter((c) => c.startsWith('config:'))).toHaveLength(1);
  });
});
