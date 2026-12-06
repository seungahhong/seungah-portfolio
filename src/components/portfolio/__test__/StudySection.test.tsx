import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import StudySection from '../StudySection';
import { t } from '@/lib/i18n/t';
import { blogStats, studyGroups } from '@/helpers';
import { blogHomeUrl, blogPostUrl } from '@/lib/blog';

/** API 경계: 해당 없음. 셀렉터: 1 getByRole('region' | 'article' | 'heading' | 'link'), 4 getByText. */
const totalLinks = studyGroups.reduce((sum, group) => sum + group.links.length, 0);

describe('StudySection', () => {
  it('[AC-19.1] 부제는 블로그 지표와 전체 링크 수로 치환되고, 블로그 방문은 로케일 블로그 홈이다', { tags: ['regression', 'nightly'] }, () => {
    render(<StudySection locale="en" />);
    const region = screen.getByRole('region', { name: t('en', 'study.title') });
    const subtitle = within(region).getByText(
      t('en', 'study.subtitle', { since: blogStats.since, articles: blogStats.articles, documents: blogStats.documents, links: totalLinks })
    );
    expect(subtitle.textContent).toContain(`${totalLinks} links`);
    expect(subtitle.textContent).not.toMatch(/\{\w+\}/);
    expect(within(region).getByRole('link', { name: t('en', 'study.visitBlog') })).toHaveAttribute('href', blogHomeUrl('en'));
  });

  it('[AC-19.2] 주제군마다 앵커·링크 수·로케일 블로그 글 링크를 보인다', { tags: ['regression', 'nightly'] }, () => {
    render(<StudySection locale="ko" />);
    const cards = screen.getAllByRole('article');
    expect(cards.map((card) => card.id)).toEqual(studyGroups.map((group) => `study-${group.id}`));

    studyGroups.forEach((group, i) => {
      const card = within(cards[i]);
      expect(card.getByRole('heading', { name: t('ko', `study.groups.${group.id}.label`) })).toBeInTheDocument();
      expect(card.getByText(String(group.links.length))).toBeInTheDocument();

      const links = within(card.getByRole('list')).getAllByRole('link');
      expect(links.map((link) => link.getAttribute('href'))).toEqual(group.links.map((link) => blogPostUrl('ko', link.blogSlug)));
      for (const link of links) expect(link).toHaveAttribute('target', '_blank');
    });
  });

  it('[AC-19.3] 주제군이 6개를 넘어도 stagger 클래스는 6에서 멈춘다', { tags: ['regression', 'nightly'] }, () => {
    // 실데이터만으로 clamp가 실제로 쓰이는 조건(6개 초과)을 만족한다 — 현재 구현을 보존하는 회귀 테스트
    expect(studyGroups.length).toBeGreaterThan(6);
    render(<StudySection locale="ko" />);
    const indexes = screen
      .getAllByRole('article')
      .map((card) => Number(/stagger-(\d+)/.exec(card.getAttribute('class') ?? '')?.[1]));
    expect(indexes.every((index) => index >= 1 && index <= 6)).toBe(true);
    expect(indexes.at(-1)).toBe(6);
  });
});
