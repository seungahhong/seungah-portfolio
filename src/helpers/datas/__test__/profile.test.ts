import { describe, it, expect, afterEach, vi } from 'vitest';

/**
 * API 경계: 해당 없음. 셀렉터: 해당 없음(비-DOM).
 *
 * `experienceYears`는 모듈 로드 시점에 현재 날짜로 계산된다. 그래서 시계를 고정한 뒤 모듈을 새로 읽는다.
 *
 * 기대값은 경력 데이터의 재직 기간(이력서 정본의 사실)에서 손으로 계산했다 — 구현을 다시 돌린 값이 아니다.
 *   와디즈 2020-11 ~ 재직 중 / 한컴 2016-12 ~ 2020-11(47) / 오스템 2013-04 ~ 2016-12(44) / 블루버드 2010-06 ~ 2012-05(23)
 * 회사가 추가되거나 기간이 바뀌면 이 숫자도 이력서와 대조해 함께 고친다.
 */
async function experienceYearsAt(isoDateTime: string): Promise<number> {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(isoDateTime));
  vi.resetModules();
  const { experienceYears } = await import('../profile');
  return experienceYears;
}

afterEach(() => {
  vi.useRealTimers();
  vi.resetModules();
});

describe('경력 연차 (experienceYears)', () => {
  it('[AC-9.1] 재직 중인 회사는 현재 시점까지 센다 — 2026-11 기준 15년', { tags: ['regression', 'nightly'] }, async () => {
    // 와디즈 72개월 + 47 + 44 + 23 = 186개월 = 15.5년 → 15
    expect(await experienceYearsAt('2026-11-15T12:00:00')).toBe(15);
  });

  it('[AC-9.2] 회사 사이 공백 기간을 빼고 내림한다 — 2026-04 기준 14년', { tags: ['regression', 'nightly'] }, async () => {
    // 와디즈 65개월 + 47 + 44 + 23 = 179개월 = 14.9년 → 14
    // 공백을 포함해 첫 입사(2010-06)부터 세면 190개월 = 15년이 되어 구분된다
    expect(await experienceYearsAt('2026-04-15T12:00:00')).toBe(14);
  });
});
