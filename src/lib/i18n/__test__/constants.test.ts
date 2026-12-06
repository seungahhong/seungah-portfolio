import { describe, it, expect } from 'vitest';
import { localizedPath, neutralPath } from '../constants';
import { seeded } from '@/lib/__test__/fuzz';

/** API 경계: 해당 없음 — 순수 경로 변환. 셀렉터: 해당 없음(비-DOM). */

describe('localizedPath', () => {
  it('[AC-3.4] ko는 접두사 없이, 선행 슬래시가 없는 경로를 정규화한다', { tags: ['regression', 'nightly'] }, () => {
    expect(localizedPath('ko', '/career/wadiz')).toBe('/career/wadiz');
    expect(localizedPath('ko', 'career/wadiz')).toBe('/career/wadiz');
    expect(localizedPath('ko')).toBe('/');
  });

  it('[AC-3.5] en은 /en 접두사를 붙이고 루트는 끝 슬래시 없는 /en이다', { tags: ['regression', 'nightly'] }, () => {
    expect(localizedPath('en', '/')).toBe('/en');
    expect(localizedPath('en')).toBe('/en');
    expect(localizedPath('en', '/career/wadiz')).toBe('/en/career/wadiz');
    expect(localizedPath('en', 'career/wadiz')).toBe('/en/career/wadiz');
  });
});

describe('neutralPath', () => {
  it('[AC-3.6] 영어 접두사만 떼고 유사 접두사·한국어 경로는 건드리지 않는다', { tags: ['regression', 'nightly'] }, () => {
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

/**
 * nightly 전용 — 인수조건 밖 테스트(AC-ID 없음). 사유: 무작위 경로 탐색이라 매 실행 입력이 바뀐다.
 * API 경계: 해당 없음. 셀렉터: 해당 없음(비-DOM). 고정 사례는 위 [AC-3.4]~[AC-3.6]이 본다.
 */
describe('로케일 경로 왕복 (fuzz)', () => {
  const SEGMENTS = ['', 'career', 'wadiz', 'en', 'english', 'ko', 'a-b', 'x_y', '%20', 'en-US', '..', '한글'];
  const ITERATIONS = 2000;
  const normalize = (path: string) => (path.startsWith('/') ? path : `/${path}`);

  it('fuzz — 무작위 경로에서 언어 전환 왕복이 원래 문서로 돌아온다', { tags: ['nightly'] }, () => {
    const rng = seeded('locale-path');

    for (let i = 0; i < ITERATIONS; i++) {
      const body = Array.from({ length: rng.int(5) }, () => rng.pick(SEGMENTS)).join('/');
      const path = rng.next() < 0.5 ? `/${body}` : body;
      const neutral = normalize(path);
      const detail = `path=${JSON.stringify(path)}`;

      const en = localizedPath('en', path);
      expect(en === '/en' || en.startsWith('/en/'), rng.note(detail)).toBe(true);
      expect(neutralPath(en), rng.note(detail)).toBe(neutral);

      // 한국어 경로가 우연히 `/en` 세그먼트로 시작하면 영어 접두사와 구분할 수 없다 — 그 경우만 불변식에서 뺀다
      if (!/^\/en(\/|$)/.test(neutral)) {
        expect(neutralPath(localizedPath('ko', path)), rng.note(detail)).toBe(neutral);
      }
    }
  });
});
