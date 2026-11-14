import { describe, it, expect } from 'vitest';
import { localizedPath, neutralPath } from '../constants';
import { seeded } from '@/lib/__test__/fuzz';

/**
 * nightly — 인수조건 밖 테스트(AC-ID 없음). 사유: 무작위 경로 탐색이라 매 실행 입력이 바뀐다.
 * API 경계: 해당 없음. 셀렉터: 해당 없음(비-DOM).
 * 고정 사례는 constants.test.ts의 [AC-3.4]~[AC-3.6]이 본다.
 */
const SEGMENTS = ['', 'career', 'wadiz', 'en', 'english', 'ko', 'a-b', 'x_y', '%20', 'en-US', '..', '한글'];
const ITERATIONS = 2000;

const normalize = (path: string) => (path.startsWith('/') ? path : `/${path}`);

describe('로케일 경로 왕복 (fuzz)', () => {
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
