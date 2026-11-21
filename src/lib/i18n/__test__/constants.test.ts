import { describe, it, expect } from 'vitest';
import { localizedPath, neutralPath } from '../constants';

/** API 경계: 해당 없음 — 순수 경로 변환. 셀렉터: 해당 없음(비-DOM). */

describe('localizedPath', () => {
  it('[AC-3.4] ko는 접두사 없이, 선행 슬래시가 없는 경로를 정규화한다', { tags: ['regression'] }, () => {
    expect(localizedPath('ko', '/career/wadiz')).toBe('/career/wadiz');
    expect(localizedPath('ko', 'career/wadiz')).toBe('/career/wadiz');
    expect(localizedPath('ko')).toBe('/');
  });

  it('[AC-3.5] en은 /en 접두사를 붙이고 루트는 끝 슬래시 없는 /en이다', { tags: ['regression'] }, () => {
    expect(localizedPath('en', '/')).toBe('/en');
    expect(localizedPath('en')).toBe('/en');
    expect(localizedPath('en', '/career/wadiz')).toBe('/en/career/wadiz');
    expect(localizedPath('en', 'career/wadiz')).toBe('/en/career/wadiz');
  });
});

describe('neutralPath', () => {
  it('[AC-3.6] 영어 접두사만 떼고 유사 접두사·한국어 경로는 건드리지 않는다', { tags: ['regression'] }, () => {
    expect(neutralPath('/en')).toBe('/');
    expect(neutralPath('/en/career/wadiz')).toBe('/career/wadiz');
    expect(neutralPath('/career/wadiz')).toBe('/career/wadiz');
    expect(neutralPath('/')).toBe('/');
    expect(neutralPath('')).toBe('/');
    // `/en`으로 "시작"만 하는 다른 경로를 영어 버전으로 오인하면 언어 전환이 엉뚱한 문서로 간다
    expect(neutralPath('/english')).toBe('/english');
    expect(neutralPath('/enroll/x')).toBe('/enroll/x');
  });
});
