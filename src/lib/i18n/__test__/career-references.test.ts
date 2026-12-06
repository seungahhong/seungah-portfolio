import { describe, it, expect } from 'vitest';
import { careerReferences } from '../career-references';
import { careers } from '@/helpers';
import ko from '../ko.json';
import en from '../en.json';

/**
 * careerReferences — 화면(CareerDetailView)·AI 챗 프롬프트·`/llms.txt`가 함께 읽는 경력 근거 링크 목록.
 * 간접 검사는 wadiz `msw` 한 항목(CareerDetailView)과 llms.txt의 URL 포함 여부뿐이라,
 * 외부 `link` 대표 근거·`linkTitle` 부재·근거 없음 분기를 여기서 직접 본다.
 *
 * 오라클: URL은 references/i18n.md의 블로그 규칙(`https://seungahhong.github.io/{locale}/posts/{slug}/`)을
 * 리터럴로 적는다 — 구현이 쓰는 `blogPostUrl`을 재사용하면 그 함수가 틀려도 함께 초록이 된다.
 * 제목은 i18n JSON을 직접 읽는다(문구의 정본). 데이터(slug·link)는 실제 `careers`에서 가져온다.
 * API 경계: 해당 없음(순수 함수). 셀렉터: 해당 없음(비-DOM).
 */
const wadiz = careers.find((career) => career.slug === 'wadiz')!;
const json = { ko, en } as const;
const blogPost = (locale: 'ko' | 'en', slug: string) => `https://seungahhong.github.io/${locale}/posts/${slug}/`;

describe('careerReferences', () => {
  it('[AC-24.1] 블로그 대표 근거 다음에 추가 글이 데이터 순서대로 붙고, 모두 화면 로케일의 번역본 주소다', { tags: ['regression', 'nightly'] }, () => {
    const msw = wadiz.items.find((item) => item.id === 'msw')!;
    expect(msw.blogSlug).toBeDefined();
    expect(msw.links?.length).toBeGreaterThan(0);

    for (const locale of ['ko', 'en'] as const) {
      const copy = json[locale].career.companies.wadiz.items.msw;

      expect(careerReferences(locale, 'career.companies.wadiz.items.msw', msw)).toEqual([
        { url: blogPost(locale, msw.blogSlug!), title: copy.linkTitle },
        ...msw.links!.map((link) => ({
          url: blogPost(locale, link.blogSlug),
          title: copy.links[link.id as keyof typeof copy.links],
        })),
      ]);
    }
  });

  it('[AC-24.2] 블로그가 아닌 외부 대표 근거는 로케일과 무관하게 그 주소 그대로이고, 표시 제목이 없으면 비워 둔다', { tags: ['regression', 'nightly'] }, () => {
    const rewardOption = wadiz.works!.find((work) => work.id === 'reward-option')!;
    expect(rewardOption.link).toMatch(/^https:\/\//);

    for (const locale of ['ko', 'en'] as const) {
      expect(careerReferences(locale, 'career.companies.wadiz.works.reward-option', rewardOption)).toEqual([
        { url: rewardOption.link, title: json[locale].career.companies.wadiz.works['reward-option'].linkTitle },
      ]);
    }

    // linkTitle이 없는 항목 — 대체 표기는 출력 형식마다 다르므로 여기서는 비어 있어야 한다
    expect('linkTitle' in ko.career.companies.wadiz.works['work-pricing']).toBe(false);
    expect(careerReferences('en', 'career.companies.wadiz.works.work-pricing', { link: 'https://example.test/news' })).toEqual([
      { url: 'https://example.test/news', title: undefined },
    ]);
  });

  it('[AC-24.3] 근거가 하나도 없는 항목은 빈 목록이다', { tags: ['regression', 'nightly'] }, () => {
    const workPricing = wadiz.works!.find((work) => work.id === 'work-pricing')!;

    for (const locale of ['ko', 'en'] as const) {
      expect(careerReferences(locale, 'career.companies.wadiz.works.work-pricing', workPricing)).toEqual([]);
    }
  });
});
