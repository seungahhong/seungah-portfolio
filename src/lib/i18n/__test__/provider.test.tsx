import { describe, it, expect } from 'vitest';
import { useContext, type ReactNode } from 'react';
import { renderHook } from '@testing-library/react';
import { I18nContext, I18nProvider } from '../provider';

/**
 * I18nProvider — 루트 레이아웃이 URL에서 정한 로케일을 클라이언트 트리에 내려 준다(URL이 유일한 출처).
 * 프로바이더 밖이나 로케일 생략 시의 기본값은 한국어(`/` = ko, x-default)다(references/i18n.md "로케일 결정").
 *
 * API 경계: 해당 없음. 셀렉터: 해당 없음(비-DOM, renderHook).
 */
const readLocale = (wrapper?: ({ children }: { children: ReactNode }) => ReactNode) =>
  renderHook(() => useContext(I18nContext).locale, { wrapper }).result.current;

describe('I18nProvider', () => {
  it('[AC-33.1] 넘긴 로케일을 내려 주고, 생략하거나 프로바이더 밖이면 한국어다', { tags: ['regression', 'nightly'] }, () => {
    expect(readLocale(({ children }) => <I18nProvider locale="en">{children}</I18nProvider>)).toBe('en');
    expect(readLocale(({ children }) => <I18nProvider locale="ko">{children}</I18nProvider>)).toBe('ko');
    expect(readLocale(({ children }) => <I18nProvider>{children}</I18nProvider>)).toBe('ko');
    expect(readLocale()).toBe('ko');
  });
});
