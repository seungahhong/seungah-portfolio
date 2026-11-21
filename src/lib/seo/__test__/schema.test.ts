import { describe, it, expect } from 'vitest';
import {
  buildCareerGraph,
  buildHomeGraph,
  buildOrganizationSchema,
  buildPersonSchema,
} from '../schema';
import { SITE_URL } from '../config';
import { careers, experienceYears, faqIds, getCareerDetail, personalProjects, presentations } from '@/helpers';
import { t } from '@/lib/i18n/t';
import { blogHomeUrl, blogPostUrl } from '@/lib/blog';
import { LOCALES } from '@/lib/i18n/constants';

/** API 경계: 해당 없음 — 데이터 + i18n → JSON-LD 투영. 셀렉터: 해당 없음(비-DOM). */

type Node = Record<string, unknown> & { '@type'?: string; '@id'?: string };
interface Role extends Node {
  roleName: string;
  startDate: string;
  endDate?: string;
  url: string;
  worksFor?: Node;
  alumniOf?: Node;
}
interface ListItem {
  '@type': string;
  position: number;
  item: Node & { name: string; url?: string; author?: { '@id': string } };
}

const graphOf = (graph: Record<string, unknown>) => graph['@graph'] as Node[];
const nodeOfType = (nodes: Node[], type: string) => nodes.find((node) => node['@type'] === type)!;
const refId = (value: unknown) => (value as { '@id': string })['@id'];
const PLACEHOLDER = /\{\w+\}/;

describe('JSON-LD — Person 엔티티', () => {
  it('[AC-12.1] Person @id는 로케일별로 분리되고 그래프의 참조는 같은 로케일 Person을 가리킨다', { tags: ['regression'] }, () => {
    const koId = buildPersonSchema('ko')['@id'];
    const enId = buildPersonSchema('en')['@id'];
    expect(koId).toBe(`${SITE_URL}/#person`);
    expect(enId).toBe(`${SITE_URL}/en#person`);

    for (const locale of LOCALES) {
      const nodes = graphOf(buildHomeGraph(locale));
      const personId = nodeOfType(nodes, 'Person')['@id'];
      const website = nodeOfType(nodes, 'WebSite');
      const profilePage = nodeOfType(nodes, 'ProfilePage');
      const works = nodeOfType(nodes, 'ItemList').itemListElement as ListItem[];

      expect([refId(website.author), refId(website.publisher)]).toEqual([personId, personId]);
      expect([refId(profilePage.about), refId(profilePage.mainEntity)]).toEqual([personId, personId]);
      expect(refId(profilePage.isPartOf)).toBe(website['@id']);
      for (const { item } of works) expect(item.author?.['@id']).toBe(personId);
    }
  });

  it('[AC-12.2] 재직 이력은 OrganizationRole로 감싸 재직 중은 worksFor, 퇴사는 alumniOf에 넣는다', { tags: ['regression'] }, () => {
    const person = buildPersonSchema('ko') as { worksFor: Role[]; alumniOf: Role[] };
    const current = careers.filter((company) => !company.endDate);
    const former = careers.filter((company) => !!company.endDate);

    expect(person.worksFor).toHaveLength(current.length);
    expect(person.alumniOf).toHaveLength(former.length);

    const check = (role: Role, slug: string, relation: 'worksFor' | 'alumniOf') => {
      const company = getCareerDetail(slug)!;
      expect(role['@type']).toBe('OrganizationRole');
      // 대표 직함이 아니라 회사별 역할 — 임베디드·윈도우 앱처럼 회사마다 다르다
      expect(role.roleName).toBe(t('ko', `career.companies.${slug}.role`));
      expect(role.startDate).toBe(company.startDate);
      expect(role.endDate).toBe(company.endDate);
      expect(role.url).toBe(`${SITE_URL}/career/${slug}`);
      expect(role[relation]).toMatchObject({ '@type': 'Organization', name: company.legalName });
    };
    person.worksFor.forEach((role, i) => check(role, current[i].slug, 'worksFor'));
    person.alumniOf.forEach((role, i) => check(role, former[i].slug, 'alumniOf'));

    expect(new Set([...person.worksFor, ...person.alumniOf].map((role) => role.roleName)).size).toBeGreaterThan(1);
  });
});

describe('JSON-LD — 홈 그래프', () => {
  it('[AC-12.3] 홈 그래프는 schema.org 아래 WebSite·ProfilePage·Person·FAQPage·ItemList를 담는다', { tags: ['regression'] }, () => {
    const graph = buildHomeGraph('ko');
    expect(graph['@context']).toBe('https://schema.org');
    expect(graphOf(graph).map((node) => node['@type'])).toEqual([
      'WebSite',
      'ProfilePage',
      'Person',
      'FAQPage',
      'ItemList',
    ]);
  });

  it('[AC-12.4] FAQPage 질문은 faqIds 순서·개수와 같고 답변에 자리표시자가 남지 않는다', { tags: ['regression'] }, () => {
    for (const locale of LOCALES) {
      const faq = nodeOfType(graphOf(buildHomeGraph(locale)), 'FAQPage');
      const questions = faq.mainEntity as Array<{ name: string; acceptedAnswer: { text: string } }>;

      expect(questions.map((q) => q.name)).toEqual(faqIds.map((id) => t(locale, `faq.items.${id}.question`)));
      for (const q of questions) expect(q.acceptedAnswer.text, q.name).not.toMatch(PLACEHOLDER);
      expect(questions.map((q) => q.acceptedAnswer.text).join(' ')).toContain(String(experienceYears));
    }
  });

  it('[AC-12.5] ItemList는 프로젝트+발표 수를 numberOfItems로, 이름은 i18n 제목으로 싣는다', { tags: ['regression'] }, () => {
    const keys = [...personalProjects.map((p) => p.key), ...presentations.map((p) => p.key)];

    for (const locale of LOCALES) {
      const list = nodeOfType(graphOf(buildHomeGraph(locale)), 'ItemList');
      const items = list.itemListElement as ListItem[];

      expect(list.numberOfItems).toBe(keys.length);
      expect(items.map((entry) => entry.position)).toEqual(keys.map((_, i) => i + 1));
      expect(items.map((entry) => entry.item.name)).toEqual(
        keys.map((key) => t(locale, `projects.items.${key}.title`))
      );
      // 과거 사고: 이름 자리에 i18n 키(`harness`)가 나가 화면 제목과 달랐다(references/seo-geo.md)
      for (const entry of items) expect(keys).not.toContain(entry.item.name);
    }
  });

  /**
   * ⚠️ 결함 의심 #1 — 데이터 한 곳 → 출력 네 곳 불일치.
   * 화면(ProjectSection)과 llms.txt는 블로그 프로젝트를 로케일 블로그 홈으로, harness 발표를 로케일 블로그 글로
   * 연결하지만, ItemList는 `project.url` / `presentation.url`만 읽어 두 항목의 url이 비어 있다(schema.ts buildWorkListSchema).
   *
   * KNOWN DEFECT — `it.fails`: 기대(인수조건)는 그대로 두고 "현재 실패함"을 기록한다. 버그를 초록으로 굳히는 것이 아니다.
   * schema.ts가 고쳐지면 이 테스트가 빨갛게 바뀌어 알려 준다 → 그때 `.fails`를 지운다.
   */
  it.fails('[AC-12.6] ItemList의 모든 항목은 화면과 같은 방문 URL을 가진다', { tags: ['regression'] }, () => {
    for (const locale of LOCALES) {
      const items = (nodeOfType(graphOf(buildHomeGraph(locale)), 'ItemList').itemListElement as ListItem[]).map(
        (entry) => entry.item
      );
      const byName = (key: string) => items.find((item) => item.name === t(locale, `projects.items.${key}.title`))!;

      for (const item of items) expect(item.url, item.name).toBeTruthy();
      expect(byName('blog').url).toBe(blogHomeUrl(locale));
      const harness = presentations.find((p) => p.key === 'harness')!;
      expect(byName('harness').url).toBe(blogPostUrl(locale, harness.blogSlug!));
    }
  });
});

describe('JSON-LD — 경력 상세', () => {
  it('[AC-12.7] hasPart는 항목마다 페이지#id를, 브레드크럼은 홈 → 경력 섹션 → 회사 순서를 가진다', { tags: ['regression'] }, () => {
    const wadiz = getCareerDetail('wadiz')!;
    const nodes = graphOf(buildCareerGraph(wadiz, 'en'));
    const page = nodeOfType(nodes, 'WebPage');
    const breadcrumb = nodeOfType(nodes, 'BreadcrumbList');
    const pageUrl = `${SITE_URL}/en/career/wadiz`;

    expect((page.hasPart as Node[]).map((part) => part['@id'])).toEqual(
      wadiz.items.map((item) => `${pageUrl}#${item.id}`)
    );
    expect(refId(page.mainEntity)).toBe(nodeOfType(nodes, 'Person')['@id']);

    // 화면 브레드크럼 링크와 같은 주소여야 한다 — 경력 섹션은 해시가 아니라 ?tab=career다
    expect(breadcrumb.itemListElement).toEqual([
      { '@type': 'ListItem', position: 1, name: t('en', 'nav.home'), item: `${SITE_URL}/en` },
      { '@type': 'ListItem', position: 2, name: t('en', 'career.title'), item: `${SITE_URL}/en?tab=career` },
      { '@type': 'ListItem', position: 3, name: t('en', 'career.companies.wadiz.title'), item: pageUrl },
    ]);
  });

  it('[AC-12.8] Organization은 법인명을 name으로 쓰고 회사 URL이 없으면 url을 생략한다', { tags: ['regression'] }, () => {
    const wadiz = buildOrganizationSchema(getCareerDetail('wadiz')!, 'ko');
    expect(wadiz).toMatchObject({ '@type': 'Organization', name: 'Wadiz', url: 'https://www.wadiz.kr' });

    const bluebird = buildOrganizationSchema(getCareerDetail('bluebird')!, 'en');
    expect(bluebird.name).toBe('Bluebird Soft');
    expect(bluebird).not.toHaveProperty('url');
  });
});
