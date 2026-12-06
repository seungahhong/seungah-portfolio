import { describe, it, expect, vi } from 'vitest';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import OpengraphImage, { alt, size, contentType } from '../opengraph-image';
import { blogStats, careers, experienceYears } from '@/helpers';
import { t } from '@/lib/i18n/t';
import { OG_IMAGE } from '@/lib/seo/config';

/**
 * 공유 미리보기 이미지(`/opengraph-image`). 메타 태그(og:image:width/height)는 OG_IMAGE를 쓰므로
 * 실제 이미지 크기가 어긋나면 미리보기가 잘리거나 늘어난다. 수치는 GEO 규칙대로 데이터에서 계산해야 한다
 * (references/seo-geo.md "구체 수치 — 단, 반드시 데이터에서 계산한다").
 *
 * API 경계: ② 모듈 double — `next/og`의 ImageResponse(satori·resvg로 PNG를 그린다). 넘겨받은 요소·옵션만 붙잡는다.
 *   실제 PNG 렌더링·폰트·레이아웃은 검증 범위 밖이다.
 * 셀렉터: 해당 없음(비-DOM) — 붙잡은 요소를 정적 마크업 텍스트로 본다.
 */
const captured = vi.hoisted(() => ({ element: null as ReactElement | null, options: null as unknown }));
vi.mock('next/og', () => ({
  ImageResponse: class {
    constructor(element: ReactElement, options: unknown) {
      captured.element = element;
      captured.options = options;
    }
  },
}));

const textOf = (element: ReactElement) => renderToStaticMarkup(element).replace(/<[^>]+>/g, ' ');

describe('공유 미리보기 이미지', () => {
  it('[AC-28.1] 이미지 크기는 메타 태그의 치수와 같고 대체 텍스트는 영어 이름·직함이다', { tags: ['regression', 'nightly'] }, () => {
    expect(size).toEqual({ width: OG_IMAGE.width, height: OG_IMAGE.height });
    expect(contentType).toBe('image/png');
    expect(alt).toContain(t('en', 'profile.name'));
    expect(alt).toContain(t('en', 'profile.role'));

    OpengraphImage();
    expect(captured.options).toEqual(size);
  });

  it('[AC-28.2] 이미지의 이름·직함·수치는 데이터에서 계산한 값이다', { tags: ['regression', 'nightly'] }, () => {
    OpengraphImage();
    const text = textOf(captured.element!);

    expect(text).toContain(t('en', 'profile.name'));
    expect(text).toContain(t('en', 'profile.role'));
    expect(text).toContain(`${experienceYears}+ years`);
    expect(text).toContain(`${careers.length} companies`);
    expect(text).toContain(`${blogStats.articles} articles`);
  });
});
