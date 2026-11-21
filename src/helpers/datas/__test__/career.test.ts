import { describe, it, expect } from 'vitest';
import { careers, careerSlugs, getCareerDetail } from '../career';
import { presentations, personalProjects } from '../projects';
import { studyGroups } from '../studies';

/**
 * API 경계: 해당 없음 — 데이터 불변식. 셀렉터: 해당 없음(비-DOM).
 * helpers 계층 테스트라 lib(블로그 URL 조립기)를 import할 수 없다(arch-guard R1) — 블로그는 호스트명으로 판별한다.
 */
const BLOG_HOST = 'seungahhong.github.io';
const ISO_MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const DISPLAY_MONTH = /^\d{4}\.(0[1-9]|1[0-2])$/;

describe('경력 식별자', () => {
  it('[AC-9.3] slug와 회사 안 항목·업무 id는 겹치지 않고, getCareerDetail은 slug로 회사를 찾는다', { tags: ['regression'] }, () => {
    // slug는 라우트(/career/{slug})이자 i18n 키다
    expect(new Set(careerSlugs).size).toBe(careerSlugs.length);
    expect(careerSlugs).toHaveLength(careers.length);

    // 항목과 업무는 상세 페이지에서 같은 해시 앵커 공간(id 속성)을 쓴다
    for (const company of careers) {
      const anchors = [...company.items.map((item) => item.id), ...(company.works ?? []).map((work) => work.id)];
      expect(new Set(anchors).size, company.slug).toBe(anchors.length);
    }

    expect(getCareerDetail('hancom')?.legalName).toBe('Hancom');
    expect(getCareerDetail('no-such-company')).toBeUndefined();
  });
});

describe('구조화 데이터용 날짜', () => {
  it('[AC-9.4] 경력·발표의 ISO 날짜는 YYYY-MM이고 시작이 종료보다 늦지 않다', { tags: ['regression'] }, () => {
    for (const company of careers) {
      expect(company.startDate, company.slug).toMatch(ISO_MONTH);
      if (company.endDate) {
        expect(company.endDate, company.slug).toMatch(ISO_MONTH);
        // YYYY-MM은 사전순 비교가 곧 시간순 비교다
        expect(company.startDate <= company.endDate, company.slug).toBe(true);
      }
    }
    for (const presentation of presentations) {
      expect(presentation.publishedAt, presentation.key).toMatch(ISO_MONTH);
    }
  });

  it('[AC-9.5] 화면의 기간 문자열은 ISO 시작·종료와 같은 달을 가리킨다', { tags: ['regression'] }, () => {
    const now = new Date();
    const currentMonth = `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, '0')}`;

    for (const company of careers) {
      const [start, end] = company.period.split('~').map((part) => part.trim());
      expect(start, company.slug).toMatch(DISPLAY_MONTH);
      expect(start.replace('.', '-'), company.slug).toBe(company.startDate);
      // 재직 중이면 화면은 이번 달까지, 퇴사했으면 ISO 종료월과 같아야 JSON-LD와 본문이 어긋나지 않는다
      expect(end, company.slug).toBe(company.endDate ? company.endDate.replace('-', '.') : currentMonth);
    }
  });
});

describe('블로그 근거 저장 규칙', () => {
  it('[AC-9.6] 기술블로그 근거는 절대 URL이 아니라 blogSlug로만 저장한다', { tags: ['regression'] }, () => {
    const absoluteLinks = [
      ...careers.flatMap((company) => company.items.map((item) => item.link)),
      ...presentations.map((presentation) => presentation.url),
      ...personalProjects.map((project) => project.url),
    ].filter((url): url is string => !!url);

    // 블로그 절대 URL을 저장하면 영어 페이지가 한국어 글로 보낸다(references/i18n.md)
    for (const url of absoluteLinks) expect(new URL(url).host, url).not.toBe(BLOG_HOST);

    const slugs = [
      ...careers.flatMap((company) => company.items.map((item) => item.blogSlug)),
      ...presentations.flatMap((presentation) => [presentation.blogSlug, ...(presentation.links ?? []).map((link) => link.blogSlug)]),
      ...studyGroups.flatMap((group) => group.links.map((link) => link.blogSlug)),
    ].filter((slug): slug is string => !!slug);

    expect(slugs.length).toBeGreaterThan(0);
    // slug는 경로 조각이다 — 주소나 슬래시가 섞이면 blogPostUrl이 깨진 URL을 만든다
    for (const slug of slugs) expect(slug, slug).toMatch(/^[\w.-]+$/);
  });
});
