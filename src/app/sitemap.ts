import type { MetadataRoute } from 'next';
import { careerSlugs } from '@/helpers';
import { absoluteUrl, localizedUrl } from '@/lib/seo';
import { localizedPath, LOCALES } from '@/lib/i18n/constants';

/**
 * 사이트맵 — 한국어(`/`)와 영어(`/en`) 두 언어 버전을 모두 싣고,
 * 각 항목에 hreflang 대체 링크를 붙여 검색엔진이 같은 문서의 언어 쌍임을 알 수 있게 한다.
 */
function languagesFor(path: string) {
  return {
    'ko-KR': absoluteUrl(localizedPath('ko', path)),
    'en-US': absoluteUrl(localizedPath('en', path)),
    'x-default': absoluteUrl(localizedPath('ko', path)),
  };
}

/**
 * `lastmod`는 싣지 않는다.
 * 빌드 시각(`new Date()`)을 넣으면 배포할 때마다 모든 URL이 "방금 수정됨"이 되는데, 구글은 lastmod가
 * 일관되게 정확할 때만 쓰고 그렇지 않은 사이트의 값은 무시한다(Bing도 신선도 신호로 쓴다).
 * 페이지별 실제 수정 시각을 알 출처가 없으므로, 부정확한 값보다 생략이 낫다.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const paths = ['/', ...careerSlugs.map((slug) => `/career/${slug}`)];

  return paths.flatMap((path) =>
    LOCALES.map((locale) => ({
      url: localizedUrl(locale, path),
      changeFrequency: (path === '/' ? 'weekly' : 'monthly') as 'weekly' | 'monthly',
      priority: path === '/' ? 1 : 0.8,
      alternates: { languages: languagesFor(path) },
    }))
  );
}
