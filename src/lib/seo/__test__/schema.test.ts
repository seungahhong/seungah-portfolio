import { describe, it, expect } from 'vitest';
import { buildHomeGraph, buildPersonSchema, buildFaqSchema, buildWorkListSchema } from '../schema';
import { careers, faqIds, faqParams, personalProjects, presentations } from '@/helpers';
import { t, hasTranslation } from '@/lib/i18n/t';
import { LOCALES } from '@/lib/i18n/constants';

/** API 경계: 해당 없음 — 순수 투영 함수다(데이터 + i18n → JSON-LD). */

interface Role {
  '@type': string;
  roleName: string;
  startDate: string;
  endDate?: string;
  url: string;
  worksFor?: { '@type': string };
  alumniOf?: { '@type': string };
}
interface PersonNode {
  '@id': string;
  worksFor: Role[];
  alumniOf: Role[];
}
interface GraphNode {
  '@type': string;
  '@id'?: string;
  mainEntity?: unknown;
}

const personOf = (locale: (typeof LOCALES)[number]) => buildPersonSchema(locale) as unknown as PersonNode;
const slugOf = (role: Role) => role.url.split('/career/')[1];

describe('JSON-LD Person — 엔티티 식별', () => {
  it('[AC-37.1] Person @id는 로케일별로 다르고, 같은 로케일 그래프의 참조는 그 로케일의 Person을 가리킨다', () => {
    const ko = personOf('ko')['@id'];
    const en = personOf('en')['@id'];
    expect(ko).toMatch(/\/#person$/);
    expect(en).toMatch(/\/en#person$/);
    expect(ko).not.toBe(en);

    for (const locale of LOCALES) {
      const graph = buildHomeGraph(locale)['@graph'] as GraphNode[];
      const person = graph.find((node) => node['@type'] === 'Person');
      const profile = graph.find((node) => node['@type'] === 'ProfilePage');
      expect(profile?.mainEntity).toEqual({ '@id': person?.['@id'] });
    }
  });
});

describe('JSON-LD Person — 재직 이력 (Role 패턴)', () => {
  it('[AC-37.2] 재직 중인 회사는 worksFor, 퇴사한 회사는 alumniOf에 OrganizationRole로 들어가고 roleName은 회사별 역할이다', () => {
    for (const locale of LOCALES) {
      const person = personOf(locale);
      const current = person.worksFor.map(slugOf);
      const former = person.alumniOf.map(slugOf);

      // 분할 불변식: 모든 회사가 정확히 한 번, endDate 유무에 맞는 쪽에 있다
      expect([...current, ...former].sort()).toEqual(careers.map((c) => c.slug).sort());
      for (const slug of current) expect(careers.find((c) => c.slug === slug)?.endDate).toBeUndefined();
      for (const slug of former) expect(careers.find((c) => c.slug === slug)?.endDate).toBeDefined();

      for (const role of [...person.worksFor, ...person.alumniOf]) {
        expect(role['@type']).toBe('OrganizationRole');
        expect(role.roleName).toBe(t(locale, `career.companies.${slugOf(role)}.role`));
      }
      // Role 패턴: Role 안에서 같은 관계 속성을 다시 지정한다
      for (const role of person.worksFor) expect(role.worksFor?.['@type']).toBe('Organization');
      for (const role of person.alumniOf) expect(role.alumniOf?.['@type']).toBe('Organization');
    }
  });

  it('[AC-37.3] Role의 startDate·endDate는 ISO 8601이고, 퇴사한 회사만 endDate를 가진다', () => {
    const ISO_DATE = /^\d{4}-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?$/;
    const person = personOf('ko');

    for (const role of person.worksFor) {
      expect(role.startDate).toMatch(ISO_DATE);
      expect(role.endDate).toBeUndefined();
    }
    for (const role of person.alumniOf) {
      expect(role.startDate).toMatch(ISO_DATE);
      expect(role.endDate).toMatch(ISO_DATE);
    }
  });
});

describe('JSON-LD FAQPage · ItemList — 화면과 같은 문구', () => {
  it('[AC-37.4] FAQPage 답변이 화면 FAQ 문구와 같고 자리표시자가 남지 않는다', () => {
    for (const locale of LOCALES) {
      const questions = buildFaqSchema(locale).mainEntity as Array<{ name: string; acceptedAnswer: { text: string } }>;

      expect(questions.map((q) => q.name)).toEqual(faqIds.map((id) => t(locale, `faq.items.${id}.question`)));
      questions.forEach((q, i) => {
        // 화면(FaqSection)도 같은 키에 faqParams()를 주입해 그린다 — 같은 출처라 이 동등성만으로는 동어반복이므로
        expect(q.acceptedAnswer.text).toBe(t(locale, `faq.items.${faqIds[i]}.answer`, faqParams()));
        // 독립 오라클: 치환되지 않은 자리표시자가 구조화 데이터로 새지 않는다
        expect(q.acceptedAnswer.text).not.toMatch(/\{\w+\}/);
      });
    }
  });

  it('[AC-37.5] ItemList 항목 이름은 i18n 키가 아니라 화면 제목이다', () => {
    const keys = [...personalProjects, ...presentations].map((entry) => entry.key);

    for (const locale of LOCALES) {
      const names = (buildWorkListSchema(locale).itemListElement as Array<{ item: { name: string } }>).map(
        (element) => element.item.name
      );

      expect(names).toEqual(keys.map((key) => t(locale, `projects.items.${key}.title`)));
      keys.forEach((key, i) => {
        expect(hasTranslation(locale, `projects.items.${key}.title`)).toBe(true);
        // 과거 버그: 'harness' 같은 키 문자열이 화면 제목 대신 이름으로 나갔다
        expect(names[i]).not.toBe(key);
      });
    }
  });
});
