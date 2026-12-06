'use client';
// 이 파일은 클라이언트 훅(useT)을 직접 호출한다. 지시어가 없으면 arch-guard R2가
// "서버 모듈이 클라이언트 값을 import했다"로 판정한다(가드는 파일 단위). vitest에서 이 지시어는 무해하다.
import { describe, it, expect } from 'vitest';
import type { ReactNode } from 'react';
import { renderHook } from '@testing-library/react';
import { useT } from '../useT';
import { I18nProvider } from '../provider';
import type { Locale } from '../constants';
import ko from '../ko.json';
import en from '../en.json';

/**
 * useT — 클라이언트 컴포넌트의 번역 훅. 프로바이더의 로케일을 t·tList·has에 묶어 준다.
 * 묶음이 어긋나면 한 화면에 두 언어가 섞인다(references/i18n.md "클라이언트 컴포넌트 주의").
 *
 * 오라클: 문구의 정본인 두 언어 JSON을 직접 읽는다(구현이 쓰는 t()를 기대값 계산에 쓰지 않는다).
 * API 경계: 해당 없음. 셀렉터: 해당 없음(비-DOM, renderHook).
 */
const withLocale = (locale: Locale) =>
  function Wrapper({ children }: { children: ReactNode }) {
    return <I18nProvider locale={locale}>{children}</I18nProvider>;
  };

describe('useT', () => {
  it('[AC-32.1] 프로바이더 로케일로 문구·목록·치환·키 존재 여부를 읽는다', { tags: ['regression', 'nightly'] }, () => {
    for (const [locale, copy] of [['ko', ko], ['en', en]] as const) {
      const { result } = renderHook(() => useT(), { wrapper: withLocale(locale) });

      expect(result.current.locale).toBe(locale);
      expect(result.current.t('notFound.home')).toBe(copy.notFound.home);
      expect(result.current.t('career.more', { count: 3 })).toBe(copy.career.more.replace('{count}', '3'));
      expect(result.current.tList('about.descriptions')).toEqual(copy.about.descriptions);
      expect(result.current.has('notFound.home')).toBe(true);
      expect(result.current.has('career.companies.wadiz.works.work-pricing.linkTitle')).toBe(false);
    }
  });

  it('[AC-32.2] 프로바이더 로케일이 바뀌면 같은 컴포넌트가 새 로케일 문구를 읽는다', { tags: ['regression', 'nightly'] }, () => {
    let locale: Locale = 'ko';
    const { result, rerender } = renderHook(() => useT(), {
      wrapper: ({ children }: { children: ReactNode }) => <I18nProvider locale={locale}>{children}</I18nProvider>,
    });
    expect(result.current.t('notFound.home')).toBe(ko.notFound.home);

    locale = 'en';
    rerender();
    expect(result.current.locale).toBe('en');
    expect(result.current.t('notFound.home')).toBe(en.notFound.home);
  });
});
