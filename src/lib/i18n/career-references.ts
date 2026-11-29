import type { ICareerArticleLink } from '../../types';
import { blogPostUrl } from '../blog';
import { t, hasTranslation } from './t';
import type { Locale } from './constants';

/** 근거 링크를 가질 수 있는 경력 항목·업무의 공통 필드 */
export interface CareerReferenceSource {
  blogSlug?: string;
  link?: string;
  links?: ICareerArticleLink[];
}

export interface CareerReference {
  url: string;
  /** 표시 제목. 대표 근거에 `linkTitle`이 없으면 비어 있다 — 대체 표기는 출력 형식마다 다르다 */
  title?: string;
}

/**
 * 경력 항목·업무의 근거 링크 목록 — 대표 근거(`blogSlug` 또는 `link`) 다음에 추가 글(`links`) 순서다.
 *
 * 기술블로그 글은 로케일에 맞는 번역본 주소로 조립한다.
 * 화면(CareerDetailView)·AI 챗 프롬프트·`/llms.txt`가 같은 목록을 쓰도록 여기 한 곳에 둔다
 * — 출력마다 따로 조립하면 추가 글이 어느 한 곳에서만 빠진다.
 */
export function careerReferences(
  locale: Locale,
  entryBase: `career.companies.${string}`,
  entry: CareerReferenceSource
): CareerReference[] {
  const primaryUrl = entry.blogSlug ? blogPostUrl(locale, entry.blogSlug) : entry.link;
  const primary: CareerReference[] = primaryUrl
    ? [
        {
          url: primaryUrl,
          title: hasTranslation(locale, `${entryBase}.linkTitle`) ? t(locale, `${entryBase}.linkTitle`) : undefined,
        },
      ]
    : [];

  const articles = (entry.links ?? []).map((link) => ({
    url: blogPostUrl(locale, link.blogSlug),
    title: t(locale, `${entryBase}.links.${link.id}`),
  }));

  return [...primary, ...articles];
}
