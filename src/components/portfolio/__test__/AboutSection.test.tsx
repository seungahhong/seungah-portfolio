import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import AboutSection from '../AboutSection';
import { t, tList } from '@/lib/i18n/t';
import { blogStats, careers, experienceYears, profileData } from '@/helpers';
import { blogHomeUrl } from '@/lib/blog';
import type { Locale } from '@/lib/i18n/constants';

/** API 경계: 해당 없음. 셀렉터: 1 getByRole('heading' | 'term' | 'definition' | 'link'), 4 getByText. */
const renderAbout = (locale: Locale) => render(<AboutSection locale={locale} />);

describe('AboutSection', () => {
  it('[AC-16.1] 제목(h1)은 이름이고 역할·헤드라인을 함께 보인다', { tags: ['smoke', 'regression', 'nightly'] }, () => {
    for (const locale of ['ko', 'en'] as const) {
      const { unmount } = renderAbout(locale);
      expect(screen.getByRole('heading', { level: 1, name: t(locale, 'profile.name') })).toBeInTheDocument();
      expect(screen.getByText(t(locale, 'profile.role'))).toBeInTheDocument();
      // 답변 우선 — "누구인가"에 대한 결론이 본문 최상단에 있어야 한다(GEO)
      expect(screen.getByText(t(locale, 'profile.headline'))).toBeInTheDocument();
      for (const paragraph of tList(locale, 'about.descriptions')) expect(screen.getByText(paragraph)).toBeInTheDocument();
      unmount();
    }
  });

  it('[AC-16.2] 통계는 연차·회사 수·아티클 수를 항목명-값 쌍으로 보인다', { tags: ['regression', 'nightly'] }, () => {
    renderAbout('en');
    const terms = screen.getAllByRole('term');
    const definitions = screen.getAllByRole('definition');

    expect(terms.map((term) => term.textContent)).toEqual([
      t('en', 'about.stats.years'),
      t('en', 'about.stats.companies'),
      t('en', 'about.stats.articles'),
    ]);
    // 값은 화면·JSON-LD·llms.txt가 공유하는 단일 출처에서 온다
    expect(definitions.map((definition) => definition.textContent)).toEqual([
      `${experienceYears}${t('en', 'about.stats.yearsUnit')}`,
      String(careers.length),
      String(blogStats.articles),
    ]);
    // 마크업은 dt → dd 순서여야 스크린리더가 항목명을 먼저 읽는다
    terms.forEach((term, i) => expect(term.nextElementSibling).toBe(definitions[i]));
  });

  it('[AC-16.3] 스킬은 skillGroupKeys 순서의 그룹 제목 아래 그 그룹의 항목을 보인다', { tags: ['regression', 'nightly'] }, () => {
    renderAbout('ko');
    const groupHeadings = screen.getAllByRole('heading', { level: 3 });
    expect(groupHeadings.map((heading) => heading.textContent)).toEqual(
      profileData.skillGroupKeys.map((key) => t('ko', `about.skillGroups.${key}.label`))
    );

    profileData.skillGroupKeys.forEach((key, i) => {
      const group = within(groupHeadings[i].parentElement!);
      for (const skill of tList('ko', `about.skillGroups.${key}.items`)) expect(group.getByText(skill)).toBeInTheDocument();
    });
  });

  it('[AC-16.4] 이메일은 mailto로, 외부 링크는 새 탭·noopener로 열고 블로그는 로케일 블로그 홈이다', { tags: ['regression', 'nightly'] }, () => {
    renderAbout('en');
    const email = screen.getByRole('link', { name: profileData.email });
    expect(email).toHaveAttribute('href', `mailto:${profileData.email}`);
    expect(email).not.toHaveAttribute('target');

    const external = [
      ['GitHub', profileData.github],
      ['Blog', blogHomeUrl('en')],
      ['Notion', profileData.notion],
    ] as const;
    for (const [name, href] of external) {
      const link = screen.getByRole('link', { name });
      expect(link, name).toHaveAttribute('href', href);
      expect(link, name).toHaveAttribute('target', '_blank');
      expect(link, name).toHaveAttribute('rel', 'noopener noreferrer');
    }
  });
});
