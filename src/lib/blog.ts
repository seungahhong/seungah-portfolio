import type { Locale } from '@/lib/i18n/constants';
import type { IPersonalProject, IPresentation } from '@/types';

/**
 * 기술블로그 링크 생성.
 *
 * 블로그는 한/영 1:1 이중 언어로 운영되므로(`/ko/posts/...`, `/en/posts/...`),
 * 화면 로케일에 맞는 글로 연결한다. slug는 양쪽이 동일하다.
 */
const BLOG_ORIGIN = 'https://seungahhong.github.io';

export function blogHomeUrl(locale: Locale = 'ko'): string {
  return `${BLOG_ORIGIN}/${locale}/`;
}

export function blogPostUrl(locale: Locale, slug: string): string {
  return `${BLOG_ORIGIN}/${locale}/posts/${slug}/`;
}

/**
 * 개인 프로젝트의 방문 URL — 기술블로그처럼 언어별 주소가 있으면 화면 로케일에 맞춘다.
 *
 * 화면·JSON-LD·`/llms.txt`·챗 프롬프트가 모두 이 함수를 쓴다. 출력마다 따로 조립했을 때
 * JSON-LD만 `project.url`을 읽어 블로그 항목의 url이 비어 나간 적이 있다.
 */
export function projectVisitUrl(locale: Locale, project: IPersonalProject): string | undefined {
  return project.localizedUrl === 'blog' ? blogHomeUrl(locale) : project.url;
}

/** 발표·기고의 대표 URL — 블로그 글이면 로케일 번역본, 아니면 외부 주소 */
export function presentationUrl(locale: Locale, presentation: IPresentation): string | undefined {
  return presentation.blogSlug ? blogPostUrl(locale, presentation.blogSlug) : presentation.url;
}
