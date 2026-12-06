import { describe, it, expect } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JsonLd } from '../JsonLd';

/**
 * API 경계: 해당 없음. 셀렉터: 해당 없음 — DOM이 아니라 서버 렌더 문자열을 본다
 * (unit 프로젝트는 node 환경이고 .tsx를 포함하지 않으므로 createElement로 렌더한다).
 */
describe('JsonLd', () => {
  it('[AC-12.9] <를 \\u003c로 이스케이프해 스크립트를 조기 종료시키지 않고, 파싱하면 원본과 같다', { tags: ['regression', 'nightly'] }, () => {
    const schema = { '@type': 'Person', name: '</script><script>alert(1)</script>', nested: { tag: '<b>' } };
    const html = renderToStaticMarkup(createElement(JsonLd, { schema }));

    expect(html.startsWith('<script type="application/ld+json">')).toBe(true);
    // 닫는 태그는 정확히 하나 — 데이터 안의 </script>가 그대로 나가면 둘이 된다
    expect(html.match(/<\/script/g)).toHaveLength(1);
    expect(html).not.toMatch(/<(?!\/?script)/);

    const json = html.slice(html.indexOf('>') + 1, html.lastIndexOf('</script>'));
    expect(JSON.parse(json)).toEqual(schema);
  });
});
