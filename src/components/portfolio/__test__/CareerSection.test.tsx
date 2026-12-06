import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import CareerSection from '../CareerSection';
import { t } from '@/lib/i18n/t';
import { careers, experienceYears } from '@/helpers';

/**
 * API 경계: 해당 없음. [AC-17.5]만 ② 모듈 double(@/helpers — 회사 수를 늘린 데이터).
 * 셀렉터: 1 getByRole('region' | 'heading' | 'article'), 4 getByText. 애니메이션 클래스는 role로 찾은 article의
 * 부모(래퍼)에서 읽는다 — 클래스로 요소를 찾지는 않는다.
 */
const staggerOf = (el: Element | null) => Number(/stagger-(\d+)/.exec(el?.getAttribute('class') ?? '')?.[1]);

afterEach(() => {
  vi.doUnmock('@/helpers');
  vi.resetModules();
});

describe('CareerSection', () => {
  it('[AC-17.4] 부제는 데이터의 연차·회사 수를 담고 회사 카드를 표시 순서대로 보인다', { tags: ['regression', 'nightly'] }, () => {
    render(<CareerSection locale="ko" />);
    const region = screen.getByRole('region', { name: t('ko', 'career.title') });
    expect(region).toHaveAttribute('id', 'career');
    expect(
      screen.getByText(t('ko', 'career.subtitle', { years: experienceYears, companies: careers.length }))
    ).toBeInTheDocument();
    expect(screen.getAllByRole('article').map((card) => card.id)).toEqual(careers.map((c) => `career-${c.slug}`));
  });

  /**
   * ⚠️ 결함 의심 #3 — `.stagger-1`~`.stagger-6`만 존재한다(CLAUDE.md "인덱스는 반드시 clamp").
   * CareerSection은 `stagger-${i + 2}`를 clamp하지 않아 회사가 5개를 넘으면 없는 클래스가 붙는다.
   *
   * KNOWN DEFECT — `it.fails`: 기대는 그대로 두고 "현재 실패함"을 기록한다(실측: 7개 회사 → max 8).
   * `Math.min(i + 2, 6)`으로 고쳐지면 이 테스트가 빨갛게 바뀐다 → 그때 `.fails`를 지운다.
   */
  it.fails('[AC-17.5] 카드 stagger 클래스는 회사 수가 늘어도 1~6 안이다', { tags: ['regression', 'nightly'] }, async () => {
    vi.resetModules();
    vi.doMock('@/helpers', async (importOriginal) => {
      const actual = await importOriginal<typeof import('@/helpers')>();
      return {
        ...actual,
        careers: Array.from({ length: 7 }, (_, i) => ({ ...actual.careers[i % actual.careers.length], slug: `company-${i}` })),
      };
    });
    const { default: Section } = await import('../CareerSection');

    render(<Section locale="ko" />);
    const indexes = screen.getAllByRole('article').map((card) => staggerOf(card.parentElement));
    expect(indexes).toHaveLength(7);
    expect(Math.max(...indexes)).toBeLessThanOrEqual(6);
  });
});
