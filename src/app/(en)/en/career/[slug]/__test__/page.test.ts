import { describe, it, expect } from 'vitest';
import { careers } from '@/helpers';
import { generateStaticParams, dynamicParams, generateMetadata } from '../page';

/**
 * 라우트 계약(en) — 한국어와 같은 slug 집합으로 영어 상세 페이지를 만들고, 없는 slug는 만들지 않는다.
 * API 경계: 해당 없음(네트워크 없음). 셀렉터: 해당 없음(비-DOM).
 * ko 짝은 src/app/(ko)/career/[slug]/__test__/page.test.ts.
 */
const slugs = careers.map((career) => career.slug);

describe('경력 상세 라우트 (en)', () => {
  it('[AC-21.10] 모든 회사의 영어 상세 페이지를 정적 생성하고 없는 slug는 만들지 않는다', { tags: ['smoke', 'regression', 'nightly'] }, () => {
    const generated = generateStaticParams().map((params) => params.slug);

    expect([...generated].sort()).toEqual([...slugs].sort());
    expect(new Set(generated).size).toBe(generated.length);
    // true면 없는 slug가 요청 시점에 동적 렌더된다 — 404 대신 빈 상세 페이지가 나간다
    expect(dynamicParams).toBe(false);
  });

  it('[AC-21.11] 메타데이터는 영어 상세 주소를 canonical로, 한국어 짝을 hreflang으로 낸다', { tags: ['regression', 'nightly'] }, async () => {
    for (const slug of slugs) {
      const metadata = await generateMetadata({ params: Promise.resolve({ slug }) });

      // 'ko'로 잘못 이어지면 영어 페이지가 한국어 문서를 canonical로 가리킨다
      expect(metadata.alternates?.canonical, slug).toBe(`/en/career/${slug}`);
      expect(metadata.alternates?.languages, slug).toMatchObject({
        'ko-KR': `/career/${slug}`,
        'en-US': `/en/career/${slug}`,
        'x-default': `/career/${slug}`,
      });
      expect(metadata.openGraph?.locale, slug).toBe('en_US');
    }
  });
});
