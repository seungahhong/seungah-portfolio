import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import PortfolioContent from '../PortfolioContent';
import { SECTIONS } from '@/lib/sections';
import { t } from '@/lib/i18n/t';

/**
 * API 경계: 해당 없음 — 마운트 시 네트워크 호출이 없다(연락 폼은 제출할 때만 부른다).
 * 실제 앵커 존재·스크롤은 E2E [AC-6.2]. 셀렉터: 1 getAllByRole('region').
 */
describe('PortfolioContent', () => {
  it('[AC-6.11] 홈 본문은 SECTIONS 순서로 섹션을 그리고 각 섹션 id가 목차 앵커와 일치한다', { tags: ['smoke', 'regression', 'nightly'] }, () => {
    render(<PortfolioContent locale="en" />);
    const regions = screen.getAllByRole('region');

    // 목차(SectionNav)는 이 id로 섹션을 찾는다 — 어긋나면 클릭해도 스크롤하지 않는다
    expect(regions.map((region) => region.id)).toEqual(SECTIONS.map((section) => section.id));
    // 각 섹션은 제목으로 이름 붙는다(aria-labelledby) — 영어 페이지면 영어 제목
    expect(screen.getByRole('heading', { level: 1, name: t('en', 'profile.name') })).toBeInTheDocument();
    for (const region of regions) expect(region).toHaveAccessibleName();
  });
});
