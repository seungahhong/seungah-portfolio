// @vitest-environment jsdom
// gtag는 window.dataLayer·location·document.title을 쓴다 — unit 프로젝트(node)에서 이 파일만 jsdom으로 띄운다.
import { describe, it, expect, afterEach, vi } from 'vitest';

/**
 * API 경계: 해당 없음 — dataLayer 큐까지만 본다. gtag.js 스크립트는 로드하지 않는다. 셀렉터: 해당 없음(비-DOM).
 * 측정 ID·NODE_ENV는 모듈 로드 시점에 읽히므로 env를 바꾼 뒤 모듈을 새로 읽는다.
 */
async function loadGtag(env: { id: string; nodeEnv: string }) {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_GA_ID', env.id);
  vi.stubEnv('NODE_ENV', env.nodeEnv);
  delete window.dataLayer;
  return import('../gtag');
}

/** dataLayer 항목(arguments 객체)을 비교 가능한 배열로 */
const entries = () => (window.dataLayer ?? []).map((entry) => Array.from(entry as ArrayLike<unknown>));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
  delete window.dataLayer;
});

describe('GA4 gtag 래퍼', () => {
  it('[AC-15.1] 측정 ID가 없거나 production이 아니면 아무것도 큐에 넣지 않는다', { tags: ['regression', 'nightly'] }, async () => {
    for (const env of [
      { id: '', nodeEnv: 'production' },
      { id: 'G-TEST', nodeEnv: 'development' },
    ]) {
      const gtag = await loadGtag(env);
      gtag.init();
      gtag.pageview();
      gtag.event({ action: 'tab_change' });
      expect(gtag.isAnalyticsEnabled, JSON.stringify(env)).toBe(false);
      expect(window.dataLayer, JSON.stringify(env)).toBeUndefined();
    }
  });

  it('[AC-15.2] init은 js → config(send_page_view:false) 순서로, 배열이 아닌 arguments 객체를 큐에 넣는다', { tags: ['regression', 'nightly'] }, async () => {
    const gtag = await loadGtag({ id: 'G-TEST', nodeEnv: 'production' });
    gtag.init();

    // gtag.js는 arguments 객체를 전제한다 — 배열을 push하면 명령으로 인식되지 않는다(gtag.ts 주석)
    expect(window.dataLayer!.some((entry) => Array.isArray(entry))).toBe(false);

    const [js, config] = entries();
    expect(js[0]).toBe('js');
    expect(js[1]).toBeInstanceOf(Date);
    // 페이지뷰는 경로 변경마다 직접 보내므로 자동 전송을 끈다
    expect(config).toEqual(['config', 'G-TEST', { send_page_view: false }]);
  });

  it('[AC-15.3] pageview는 현재 주소·문서 제목을, event는 category·label·value를 GA4 이름으로 보낸다', { tags: ['regression', 'nightly'] }, async () => {
    const gtag = await loadGtag({ id: 'G-TEST', nodeEnv: 'production' });
    window.history.pushState(null, '', '/en/career/wadiz?tab=career');
    document.title = '경력 상세';

    gtag.pageview();
    gtag.event({ action: 'tab_change', category: 'navigation', label: 'chat', value: 1 });

    const [pageview, custom] = entries();
    expect(pageview).toEqual([
      'event',
      'page_view',
      { page_location: `${window.location.origin}/en/career/wadiz?tab=career`, page_title: '경력 상세' },
    ]);
    // GA4는 page_location에서 경로를 파생한다 — UA의 page_path를 보내지 않는다
    expect(pageview[2]).not.toHaveProperty('page_path');
    expect(custom).toEqual([
      'event',
      'tab_change',
      { event_category: 'navigation', event_label: 'chat', value: 1 },
    ]);
  });
});
