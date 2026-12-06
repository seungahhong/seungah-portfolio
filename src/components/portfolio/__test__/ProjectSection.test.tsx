import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import ProjectSection from '../ProjectSection';
import { t } from '@/lib/i18n/t';
import { personalProjects, presentations } from '@/helpers';
import { blogHomeUrl, blogPostUrl } from '@/lib/blog';
import type { Locale } from '@/lib/i18n/constants';

/**
 * API 경계: 해당 없음. [AC-18.3]만 ② 모듈 double(@/helpers — 발표 수를 늘린 데이터).
 * 셀렉터: 1 getByRole('heading' | 'link' | 'article'), 6 getByAltText(대표 이미지), 4 getByText.
 * next/image는 src를 최적화 경로(/_next/image?url=…)로 바꾸므로 원본 경로는 디코드해서 본다.
 */
const cardOf = (locale: Locale, key: string) =>
  within(screen.getByRole('heading', { level: 4, name: t(locale, `projects.items.${key}.title`) }).closest('article')!);
const imageSrc = (img: HTMLElement) => decodeURIComponent(img.getAttribute('src') ?? '');
const staggerOf = (el: Element) => Number(/stagger-(\d+)/.exec(el.getAttribute('class') ?? '')?.[1]);

afterEach(() => {
  vi.doUnmock('@/helpers');
  vi.resetModules();
});

describe('ProjectSection', () => {
  it('[AC-18.1] 블로그 프로젝트는 로케일 블로그 홈·로케일 이미지로, 나머지는 데이터 URL로 방문 링크하고 저장소를 연다', { tags: ['regression', 'nightly'] }, () => {
    render(<ProjectSection locale="en" />);

    const blog = cardOf('en', 'blog');
    const blogTitle = t('en', 'projects.items.blog.title');
    expect(blog.getByRole('link', { name: t('en', 'projects.visit') })).toHaveAttribute('href', blogHomeUrl('en'));
    // 영어 화면에서는 영어판 대표 이미지
    expect(imageSrc(blog.getByAltText(t('en', 'projects.screenshotAlt', { title: blogTitle })))).toContain('/og-blog-en.png');

    for (const project of personalProjects) {
      const card = cardOf('en', project.key);
      if (project.url) expect(card.getByRole('link', { name: t('en', 'projects.visit') })).toHaveAttribute('href', project.url);
      if (project.repo) {
        const repo = card.getByRole('link', { name: t('en', 'projects.repo') });
        expect(repo).toHaveAttribute('href', project.repo);
        expect(repo).toHaveAttribute('target', '_blank');
      }
      expect(screen.getByRole('heading', { level: 4, name: t('en', `projects.items.${project.key}.title`) }).closest('article')).toHaveAttribute(
        'id',
        `project-${project.key}`
      );
    }
  });

  it('[AC-18.2] 발표는 blogSlug면 로케일 블로그 글, 아니면 외부 URL로 보기 링크하고 시리즈는 글 목록과 편수를 보인다', { tags: ['regression', 'nightly'] }, () => {
    render(<ProjectSection locale="ko" />);

    for (const presentation of presentations) {
      const card = cardOf('ko', presentation.key);
      const main = presentation.blogSlug ? blogPostUrl('ko', presentation.blogSlug) : presentation.url;
      expect(card.getByRole('link', { name: t('ko', 'projects.view') }), presentation.key).toHaveAttribute('href', main);

      const series = presentation.links ?? [];
      if (series.length === 0) {
        expect(card.queryByRole('list')).not.toBeInTheDocument();
        continue;
      }
      const links = within(card.getByRole('list')).getAllByRole('link');
      expect(links.map((link) => link.getAttribute('href'))).toEqual(series.map((link) => blogPostUrl('ko', link.blogSlug)));
      expect(links.map((link) => link.textContent)).toEqual(
        series.map((link) => t('ko', `projects.items.${presentation.key}.links.${link.id}`))
      );
      expect(card.getByText(t('ko', 'projects.articleCount', { count: series.length }))).toBeInTheDocument();
    }
  });

  /**
   * ⚠️ 결함 의심 #3 — ProjectSection은 `stagger-${i + 2}`를 clamp하지 않는다(CLAUDE.md "인덱스는 반드시 clamp").
   * KNOWN DEFECT — `it.fails`(실측: 발표 7개 → max 8). `Math.min(i + 2, 6)`으로 고쳐지면 빨갛게 바뀐다 → `.fails`를 지운다.
   */
  it.fails('[AC-18.3] 카드 stagger 클래스는 항목 수가 늘어도 1~6 안이다', { tags: ['regression', 'nightly'] }, async () => {
    vi.resetModules();
    vi.doMock('@/helpers', async (importOriginal) => {
      const actual = await importOriginal<typeof import('@/helpers')>();
      return {
        ...actual,
        presentations: Array.from({ length: 7 }, (_, i) => ({ ...actual.presentations[i % actual.presentations.length], key: `talk-${i}` })),
      };
    });
    const { default: Section } = await import('../ProjectSection');

    render(<Section locale="ko" />);
    const indexes = screen.getAllByRole('article').map(staggerOf);
    expect(Math.max(...indexes)).toBeLessThanOrEqual(6);
  });
});
