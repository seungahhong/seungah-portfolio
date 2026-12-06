import { describe, it, expect } from 'vitest';
import { metadata } from '../layout';

/**
 * /contact 색인 신호 — 홈 Contact 섹션과 내용이 겹치는 레거시 단독 페이지라 색인에서 뺀다.
 * robots.txt로 막지 않는다(막으면 크롤러가 noindex를 못 읽어 오히려 색인에서 안 빠진다 — references/seo-geo.md).
 * noindex 페이지에 다른 URL을 가리키는 canonical을 함께 두면 신호가 모순되므로 canonical도 없어야 한다.
 * API 경계: 해당 없음. 셀렉터: 해당 없음(비-DOM).
 */
describe('/contact 레이아웃', () => {
  it('[AC-14.5] /contact는 noindex·nofollow이고 canonical을 두지 않는다', { tags: ['regression', 'nightly'] }, () => {
    expect(metadata.robots).toMatchObject({ index: false, follow: false });
    expect(metadata.alternates?.canonical).toBeUndefined();
  });
});
