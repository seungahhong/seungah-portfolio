import { describe, it, expect } from 'vitest';
import { careers } from '@/helpers';
import { generateStaticParams, dynamicParams, generateMetadata } from '../page';

/**
 * 라우트 계약(ko) — 회사를 추가하면 상세 페이지가 자동으로 생기고, 없는 slug는 만들지 않는다.
 * API 경계: 해당 없음(네트워크 없음). 셀렉터: 해당 없음(비-DOM).
 * en 짝은 src/app/(en)/en/career/[slug]/__test__/page.test.ts — 두 로케일이 같은 slug 집합이어야 hreflang이 짝을 잃지 않는다.
 */
const slugs = careers.map((career) => career.slug);

describe('경력 상세 라우트 (ko)', () => {
  it('[AC-21.8] 모든 회사의 상세 페이지를 정적 생성하고 없는 slug는 만들지 않는다', { tags: ['smoke', 'regression', 'nightly'] }, () => {
    const generated = generateStaticParams().map((params) => params.slug);

    expect([...generated].sort()).toEqual([...slugs].sort());
    expect(new Set(generated).size).toBe(generated.length);
    // true면 없는 slug가 요청 시점에 동적 렌더된다 — 404 대신 빈 상세 페이지가 나간다
    expect(dynamicParams).toBe(false);
  });

  it('[AC-21.9] 메타데이터는 한국어 상세 주소를 canonical로, 영어 짝을 hreflang으로 낸다', { tags: ['regression', 'nightly'] }, async () => {
    for (const slug of slugs) {
      const metadata = await generateMetadata({ params: Promise.resolve({ slug }) });

      expect(metadata.alternates?.canonical, slug).toBe(`/career/${slug}`);
      expect(metadata.alternates?.languages, slug).toMatchObject({
        'ko-KR': `/career/${slug}`,
        'en-US': `/en/career/${slug}`,
        'x-default': `/career/${slug}`,
      });
      expect(metadata.openGraph?.locale, slug).toBe('ko_KR');
    }
  });
});
