import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { CareerDetailView } from '../CareerDetailView';
import { careers, getCareerDetail } from '@/helpers';
import { t, tList } from '@/lib/i18n/t';
import { blogPostUrl } from '@/lib/blog';
import { SITE_URL } from '@/lib/seo/config';
import type { Locale } from '@/lib/i18n/constants';

/**
 * API 경계: ② 모듈 double — next/navigation notFound(프레임워크 경계). 그 외 외부 호출 없음.
 * 셀렉터: 1 getByRole('navigation' | 'heading' | 'link' | 'listitem' | 'term' | 'definition'), 6 getByAltText,
 * 9 locator('script[type="application/ld+json"]') — [AC-21.7] 사유는 해당 테스트 주석.
 */
const { notFound } = vi.hoisted(() => ({
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
}));
vi.mock('next/navigation', () => ({ notFound }));

afterEach(() => vi.restoreAllMocks());

const renderDetail = (locale: Locale, slug: string) => render(<CareerDetailView locale={locale} slug={slug} />);

/** 기술 항목 article — 제목으로 찾는다. 분류 소제목(h3)이 있는 회사는 항목 제목이 h4, 없는 회사는 h3이다 */
const itemCard = (locale: Locale, slug: string, id: string) =>
  screen.getByRole('heading', { name: t(locale, `career.companies.${slug}.items.${id}.title`) }).closest('article')!;

/** 업무 article — 제목(h3)으로 찾는다 */
const workCard = (locale: Locale, slug: string, id: string) =>
  screen.getByRole('heading', { level: 3, name: t(locale, `career.companies.${slug}.works.${id}.title`) }).closest('article')!;

/** article 안 메타 dl을 { 라벨: 값 } 으로 */
function metaOf(article: HTMLElement): Record<string, string> {
  const card = within(article);
  const terms = card.getAllByRole('term');
  const values = card.getAllByRole('definition');
  return Object.fromEntries(terms.map((term, i) => [term.textContent ?? '', values[i].textContent ?? '']));
}

describe('CareerDetailView — 라우팅·내비게이션', () => {
  it('[AC-21.1] 없는 slug면 notFound로 넘긴다', { tags: ['regression', 'nightly'] }, () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => renderDetail('ko', 'no-such-company')).toThrow('NEXT_NOT_FOUND');
    expect(notFound).toHaveBeenCalled();
  });

  it('[AC-21.2] 브레드크럼은 로케일 홈 → 경력 섹션 → 현재 회사 순이고 현재 위치를 표시한다', { tags: ['regression', 'nightly'] }, () => {
    renderDetail('en', 'hancom');
    const crumbs = within(screen.getByRole('navigation', { name: t('en', 'career.breadcrumb') }));

    expect(crumbs.getByRole('link', { name: t('en', 'nav.home') })).toHaveAttribute('href', '/en');
    // 해시가 아니라 섹션 파라미터 — JSON-LD BreadcrumbList와 같은 주소다
    expect(crumbs.getByRole('link', { name: t('en', 'career.title') })).toHaveAttribute('href', '/en?tab=career');
    expect(crumbs.getByText(t('en', 'career.companies.hancom.title'))).toHaveAttribute('aria-current', 'page');
  });

  it('[AC-21.6] 다른 경력은 현재 회사를 뺀 모든 회사를 로케일 상세 경로로 링크한다', { tags: ['regression', 'nightly'] }, () => {
    renderDetail('en', 'osstem');
    const related = within(screen.getByRole('navigation', { name: t('en', 'career.related') }));
    expect(related.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(
      careers.filter((c) => c.slug !== 'osstem').map((c) => `/en/career/${c.slug}`)
    );
  });
});

describe('CareerDetailView — 본문', () => {
  it('[AC-21.3] 기술 항목마다 id 앵커·제목·불릿을 보이고 이미지 대체 텍스트는 imageAlts 순서다', { tags: ['smoke', 'regression', 'nightly'] }, () => {
    renderDetail('ko', 'wadiz');
    const wadiz = getCareerDetail('wadiz')!;

    for (const item of wadiz.items) {
      const article = itemCard('ko', 'wadiz', item.id);
      // id는 외부 링크의 해시다(/career/wadiz#msw) — 바뀌면 바깥 링크가 깨진다
      expect(article).toHaveAttribute('id', item.id);
      const bullets = within(article)
        .getAllByRole('listitem')
        .map((li) => li.textContent);
      expect(bullets, item.id).toEqual(tList('ko', `career.companies.wadiz.items.${item.id}.points`));
    }

    const msw = within(itemCard('ko', 'wadiz', 'msw'));
    const alts = tList('ko', 'career.companies.wadiz.items.msw.imageAlts');
    expect(alts).toHaveLength(wadiz.items.find((item) => item.id === 'msw')!.images!.length);
    alts.forEach((alt) => expect(msw.getByAltText(alt)).toBeInTheDocument());
  });

  it('[AC-21.4] 직무명은 로케일 번역, 기술명은 그대로이고 근거 링크는 로케일 블로그 글 또는 외부 주소다', { tags: ['regression', 'nightly'] }, () => {
    const wadiz = getCareerDetail('wadiz')!;
    const msw = wadiz.items.find((item) => item.id === 'msw')!;
    const rewardOption = wadiz.works!.find((work) => work.id === 'reward-option')!;

    for (const locale of ['ko', 'en'] as const) {
      const view = renderDetail(locale, 'wadiz');
      const card = itemCard(locale, 'wadiz', 'msw');
      const meta = metaOf(card);

      expect(meta[t(locale, 'career.labels.role')]).toBe(t(locale, 'career.roles.frontend'));
      expect(meta[t(locale, 'career.labels.frontend')]).toBe(msw.meta!.find((m) => m.labelKey === 'frontend')!.value);

      const evidence = within(card).getByRole('link', { name: t(locale, 'career.companies.wadiz.items.msw.linkTitle') });
      expect(evidence).toHaveAttribute('href', blogPostUrl(locale, msw.blogSlug!));
      expect(evidence).toHaveAttribute('target', '_blank');

      // 추가 근거 글도 대표 근거와 같은 규칙이다 — 로케일 블로그 글로 연결한다
      expect(msw.links!.length).toBeGreaterThan(0);
      for (const link of msw.links!) {
        const article = within(card).getByRole('link', { name: t(locale, `career.companies.wadiz.items.msw.links.${link.id}`) });
        expect(article).toHaveAttribute('href', blogPostUrl(locale, link.blogSlug));
      }

      // 업무 카드도 같은 근거 규칙을 따른다 — 블로그가 아닌 근거는 절대 주소 그대로다
      const external = within(workCard(locale, 'wadiz', 'reward-option')).getByRole('link', {
        name: t(locale, 'career.companies.wadiz.works.reward-option.linkTitle'),
      });
      expect(external).toHaveAttribute('href', rewardOption.link);
      view.unmount();
    }
    // 같은 직무명이 언어별로 실제로 다르게 나와야 한다(값을 데이터에 적으면 한쪽이 반대말이 된다)
    expect(t('ko', 'career.roles.frontend')).not.toBe(t('en', 'career.roles.frontend'));
  });

  it('[AC-21.5] 업무내용 섹션은 works가 있는 회사에만 있다', { tags: ['regression', 'nightly'] }, () => {
    const wadiz = renderDetail('ko', 'wadiz');
    expect(screen.getByRole('heading', { level: 2, name: t('ko', 'career.section.work') })).toBeInTheDocument();
    for (const work of getCareerDetail('wadiz')!.works!) {
      expect(workCard('ko', 'wadiz', work.id)).toHaveAttribute('id', work.id);
    }
    wadiz.unmount();

    renderDetail('ko', 'hancom');
    expect(getCareerDetail('hancom')!.works).toBeUndefined();
    expect(screen.queryByRole('heading', { level: 2, name: t('ko', 'career.section.work') })).not.toBeInTheDocument();
  });

  it('[AC-21.12] 기술내용은 분류 소제목(개선 → AI) 아래 항목을 묶고, 분류가 없는 회사는 소제목 없이 그린다', { tags: ['regression', 'nightly'] }, () => {
    const technical = () => within(screen.getByRole('region', { name: t('ko', 'career.section.technical') }));
    const headings = (level: number) =>
      technical()
        .queryAllByRole('heading', { level })
        .map((heading) => heading.textContent);

    const wadiz = getCareerDetail('wadiz')!;
    const view = renderDetail('ko', 'wadiz');
    expect(headings(3)).toEqual([t('ko', 'career.section.improvement'), t('ko', 'career.section.ai')]);
    // 소제목 아래로 한 단계 내려간 항목 제목이 분류 순서 그대로 나온다
    expect(headings(4)).toEqual(
      (['improvement', 'ai'] as const).flatMap((category) =>
        wadiz.items
          .filter((item) => item.category === category)
          .map((item) => t('ko', `career.companies.wadiz.items.${item.id}.title`))
      )
    );
    view.unmount();

    renderDetail('ko', 'hancom');
    expect(headings(4)).toEqual([]);
    expect(headings(3)).toEqual(
      getCareerDetail('hancom')!.items.map((item) => t('ko', `career.companies.hancom.items.${item.id}.title`))
    );
  });

  it('[AC-21.13] 업무 카드도 근거 이미지를 imageAlts 순서의 대체 텍스트로 보인다', { tags: ['regression', 'nightly'] }, () => {
    renderDetail('en', 'wadiz');
    const card = within(workCard('en', 'wadiz', 'supporter-club'));
    const alts = tList('en', 'career.companies.wadiz.works.supporter-club.imageAlts');
    expect(alts).toHaveLength(getCareerDetail('wadiz')!.works!.find((work) => work.id === 'supporter-club')!.images!.length);
    alts.forEach((alt) => expect(card.getByAltText(alt)).toBeInTheDocument());
  });

  it('[AC-21.7] 경력 JSON-LD(WebPage·BreadcrumbList·Person)를 본문에 싣는다', { tags: ['regression', 'nightly'] }, () => {
    // 9 locator 사유: <script>는 접근성 트리에 없다 — role·이름·텍스트로 찾을 수 없다(사다리 1~8 불가).
    // 결합 비용: 구조화 데이터를 script 태그로 싣는 출력 방식에 묶인다(JsonLd.tsx).
    const { container } = renderDetail('en', 'wadiz');
    const scripts = container.querySelectorAll('script[type="application/ld+json"]');
    expect(scripts).toHaveLength(1);

    const graph = JSON.parse(scripts[0].textContent ?? '{}') as { '@graph': Array<{ '@type': string; url?: string }> };
    expect(graph['@graph'].map((node) => node['@type'])).toEqual(['WebPage', 'BreadcrumbList', 'Person']);
    expect(graph['@graph'][0].url).toBe(`${SITE_URL}/en/career/wadiz`);
  });
});
