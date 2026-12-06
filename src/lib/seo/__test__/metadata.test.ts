import { describe, it, expect, afterEach, vi } from 'vitest';
import type { Metadata } from 'next';
import { buildCareerMetadata, buildRootMetadata } from '../metadata';
import { SITE_URL } from '../config';
import { getCareerDetail } from '@/helpers';
import { t } from '@/lib/i18n/t';

/** API 경계: 해당 없음. 셀렉터: 해당 없음(비-DOM). */

interface OpenGraphView {
  type?: string;
  url?: string;
  locale?: string;
  alternateLocale?: string[];
}
interface AlternatesView {
  canonical?: string;
  languages?: Record<string, string>;
}
const og = (metadata: Metadata) => metadata.openGraph as OpenGraphView;
const alternates = (metadata: Metadata) => metadata.alternates as AlternatesView;

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('루트 메타데이터', () => {
  it('[AC-11.6] 로케일별 canonical·hreflang을 내고 OG alternateLocale은 반대 로케일이다', { tags: ['regression', 'nightly'] }, () => {
    const ko = buildRootMetadata('ko');
    const en = buildRootMetadata('en');

    expect(alternates(ko).canonical).toBe('/');
    expect(alternates(en).canonical).toBe('/en');
    expect(alternates(en).languages).toEqual({ 'ko-KR': '/', 'en-US': '/en', 'x-default': '/' });

    expect(og(ko)).toMatchObject({ locale: 'ko_KR', alternateLocale: ['en_US'], url: `${SITE_URL}/` });
    expect(og(en)).toMatchObject({ locale: 'en_US', alternateLocale: ['ko_KR'], url: `${SITE_URL}/en` });

    // 두 언어 버전은 별개 문서다 — 제목·설명이 같으면 한쪽이 번역되지 않은 것이다
    expect(ko.description).not.toBe(en.description);
    expect(ko.title).not.toEqual(en.title);
  });

  it('[AC-11.7] google 토큰이 하나도 없으면 google 항목을 생략하고, naver 토큰은 other 메타로 싣는다', { tags: ['regression', 'nightly'] }, async () => {
    vi.resetModules();
    vi.stubEnv('NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION', ' , ');
    vi.stubEnv('NEXT_PUBLIC_NAVER_SITE_VERIFICATION', 'naver-x');
    const reloaded = await import('../metadata');

    const verification = reloaded.buildRootMetadata('ko').verification;
    expect(verification).not.toHaveProperty('google');
    expect(verification?.other).toEqual({ 'naver-site-verification': 'naver-x' });

    vi.resetModules();
    vi.stubEnv('NEXT_PUBLIC_NAVER_SITE_VERIFICATION', '');
    const withoutNaver = await import('../metadata');
    expect(withoutNaver.buildRootMetadata('ko').verification).not.toHaveProperty('other');
  });
});

describe('OG 이미지 대체 텍스트', () => {
  it('[AC-11.10] og:image:alt는 페이지 언어를 따른다 — 영어 페이지에 한국어 alt가 나가지 않는다', { tags: ['regression', 'nightly'] }, () => {
    const altOf = (metadata: Metadata) =>
      ((metadata.openGraph as { images?: { alt?: string }[] }).images ?? [])[0]?.alt ?? '';

    for (const [locale, other] of [['ko', 'en'], ['en', 'ko']] as const) {
      for (const metadata of [buildRootMetadata(locale), buildCareerMetadata(locale, 'wadiz')]) {
        const alt = altOf(metadata);
        expect(alt.startsWith(t(locale, 'profile.name')), alt).toBe(true);
        expect(alt).toContain(t(locale, 'profile.role'));
        expect(alt).not.toContain(t(other, 'profile.role'));
      }
    }
  });
});

describe('경력 상세 메타데이터', () => {
  it('[AC-11.8] 제목은 "회사명 — 기간", 설명은 요약이고 /career/{slug}의 hreflang과 기술 10개까지의 키워드를 낸다', { tags: ['regression', 'nightly'] }, () => {
    const career = getCareerDetail('wadiz')!;
    const name = t('en', 'career.companies.wadiz.title');
    const metadata = buildCareerMetadata('en', 'wadiz');

    expect(metadata.title).toBe(`${name} — ${career.period}`);
    expect(metadata.description).toBe(t('en', 'career.companies.wadiz.summary'));
    expect(alternates(metadata)).toEqual({
      canonical: '/en/career/wadiz',
      languages: { 'ko-KR': '/career/wadiz', 'en-US': '/en/career/wadiz', 'x-default': '/career/wadiz' },
    });
    expect(og(metadata)).toMatchObject({
      type: 'article',
      url: `${SITE_URL}/en/career/wadiz`,
      locale: 'en_US',
      alternateLocale: ['ko_KR'],
    });

    // 와디즈는 기술이 10개를 넘는다 — 11번째부터는 키워드에 넣지 않는다.
    // 영어에서는 표시명과 법인명이 같으므로(Wadiz) 한 번만 나가야 한다.
    expect(career.techStack.length).toBeGreaterThan(10);
    expect(name).toBe(career.legalName);
    expect(metadata.keywords).toEqual([name, ...career.techStack.slice(0, 10)]);
    expect(buildCareerMetadata('ko', 'wadiz').keywords).toEqual([
      t('ko', 'career.companies.wadiz.title'),
      career.legalName,
      ...career.techStack.slice(0, 10),
    ]);
  });

  it('[AC-11.9] 없는 slug는 빈 메타데이터를 돌려준다', { tags: ['regression', 'nightly'] }, () => {
    expect(buildCareerMetadata('ko', 'no-such-company')).toEqual({});
  });
});
