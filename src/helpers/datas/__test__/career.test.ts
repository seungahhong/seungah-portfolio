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
  it('[AC-9.3] slug와 회사 안 항목·업무 id는 겹치지 않고, getCareerDetail은 slug로 회사를 찾는다', { tags: ['regression', 'nightly'] }, () => {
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
  it('[AC-9.4] 경력·발표의 ISO 날짜는 YYYY-MM이고 시작이 종료보다 늦지 않다', { tags: ['regression', 'nightly'] }, () => {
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

  it('[AC-9.5] 화면의 기간 문자열은 ISO 시작·종료와 같은 달을 가리킨다', { tags: ['regression', 'nightly'] }, () => {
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
  it('[AC-9.6] 기술블로그 근거는 절대 URL이 아니라 blogSlug로만 저장한다', { tags: ['regression', 'nightly'] }, () => {
    const absoluteLinks = [
      ...careers.flatMap((company) => company.items.map((item) => item.link)),
      ...careers.flatMap((company) => (company.works ?? []).map((work) => work.link)),
      ...presentations.map((presentation) => presentation.url),
      ...personalProjects.map((project) => project.url),
    ].filter((url): url is string => !!url);

    // 블로그 절대 URL을 저장하면 영어 페이지가 한국어 글로 보낸다(references/i18n.md)
    for (const url of absoluteLinks) expect(new URL(url).host, url).not.toBe(BLOG_HOST);

    const slugs = [
      ...careers.flatMap((company) =>
        [...company.items, ...(company.works ?? [])].flatMap((entry) => [entry.blogSlug, ...(entry.links ?? []).map((link) => link.blogSlug)])
      ),
      ...presentations.flatMap((presentation) => [presentation.blogSlug, ...(presentation.links ?? []).map((link) => link.blogSlug)]),
      ...studyGroups.flatMap((group) => group.links.map((link) => link.blogSlug)),
    ].filter((slug): slug is string => !!slug);

    expect(slugs.length).toBeGreaterThan(0);
    // slug는 경로 조각이다 — 주소나 슬래시가 섞이면 blogPostUrl이 깨진 URL을 만든다
    for (const slug of slugs) expect(slug, slug).toMatch(/^[\w.-]+$/);
  });
});

/** 표시 기간 `YYYY.MM ~ YYYY.MM`을 정렬 키(시작, 종료)로 — 형식이 다르면 null */
function periodKey(period: string): { start: string; end: string } | null {
  const [start, end] = period.split('~').map((part) => part.trim());
  return DISPLAY_MONTH.test(start) && DISPLAY_MONTH.test(end) ? { start, end } : null;
}

/** 최신순 — 종료가 늦은 것 먼저, 같으면 시작이 늦은 것 먼저(YYYY.MM은 사전순이 곧 시간순) */
function isLatestFirst(periods: string[]): boolean {
  const keys = periods.map(periodKey);
  if (keys.some((key) => key === null)) return false;
  return keys.every((key, i) => {
    if (i === 0) return true;
    const prev = keys[i - 1]!;
    return prev.end > key!.end || (prev.end === key!.end && prev.start >= key!.start);
  });
}

describe('와디즈 기술내용·업무내용 구성', () => {
  const wadiz = getCareerDetail('wadiz')!;

  it('[AC-9.7] 기술내용과 업무내용은 각각 6건을 넘지 않는다', { tags: ['regression', 'nightly'] }, () => {
    expect(wadiz.items.length).toBeGreaterThan(0);
    expect(wadiz.items.length).toBeLessThanOrEqual(6);
    expect(wadiz.works?.length ?? 0).toBeGreaterThan(0);
    expect(wadiz.works!.length).toBeLessThanOrEqual(6);
  });

  it('[AC-9.8] 기술내용은 개선 → AI 순으로 묶이고 각 묶음과 업무내용은 최신순이다', { tags: ['regression', 'nightly'] }, () => {
    // 분류는 회사 안에서 전부 붙이거나 전부 생략한다 — 일부만 붙으면 화면이 나머지를 맨 뒤로 밀어낸다
    for (const company of careers) {
      const tagged = company.items.filter((item) => item.category).length;
      expect([0, company.items.length], company.slug).toContain(tagged);
    }

    const categories = wadiz.items.map((item) => item.category);
    const firstAi = categories.indexOf('ai');
    expect(firstAi).toBeGreaterThan(0);
    expect(categories.slice(0, firstAi).every((category) => category === 'improvement')).toBe(true);
    expect(categories.slice(firstAi).every((category) => category === 'ai')).toBe(true);

    // 진행 중 항목의 종료월은 빌드 시점(이번 달)이라 문자열 비교로 최신이 된다
    for (const category of ['improvement', 'ai'] as const) {
      const periods = wadiz.items.filter((item) => item.category === category).map((item) => item.date);
      expect(isLatestFirst(periods), `${category}: ${periods.join(' | ')}`).toBe(true);
    }
    const workPeriods = wadiz.works!.map((work) => work.period ?? '');
    expect(isLatestFirst(workPeriods), workPeriods.join(' | ')).toBe(true);
  });
});
