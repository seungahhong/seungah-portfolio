import { describe, it, expect } from 'vitest';
import { selectDetails, type DetailCandidate } from '../context-selector';
import { seeded } from '@/lib/__test__/fuzz';

/**
 * nightly — 인수조건 밖 테스트(AC-ID 없음). 사유: 무작위 후보·질의·예산 탐색이라 매 실행 입력이 바뀐다.
 * API 경계: 해당 없음. 셀렉터: 해당 없음(비-DOM).
 * 손계산 고정 사례는 context-selector.test.ts의 [AC-5.23]~[AC-5.25]가 본다.
 */
const VOCAB = ['와디즈', 'msw', 'react', 'vite', '테스트', 'playwright', 'next.js', '성능', 'rag', '한컴', 'canvas', 'mfc', '도입', '개선', 'typescript'];
const NOISE = ['오늘', '날씨', '그거', '알려줘', 'hello'];
const ITERATIONS = 1500;

describe('상세 본문 선택 (fuzz)', () => {
  it('fuzz — 무작위 후보·질의·예산에서도 선택은 예산·순서·관련성 불변식을 지킨다', { tags: ['nightly'] }, () => {
    const rng = seeded('select-details');

    for (let i = 0; i < ITERATIONS; i++) {
      const candidates: DetailCandidate[] = Array.from({ length: 1 + rng.int(12) }, (_, index) => ({
        id: `c${index}`,
        terms: Array.from({ length: 1 + rng.int(4) }, () => rng.pick(VOCAB)),
        text: 'x'.repeat(1 + rng.int(300)),
      }));
      const query = Array.from({ length: rng.int(7) }, () => rng.pick(rng.next() < 0.7 ? VOCAB : NOISE)).join(' ');
      const budget = rng.int(800);
      const detail = `query=${JSON.stringify(query)} budget=${budget} candidates=${JSON.stringify(candidates.map((c) => [c.terms, c.text.length]))}`;

      const picked = selectDetails(candidates, query, budget);

      // 후보 집합의 부분집합(같은 객체)이고, 원래(표시) 순서를 지킨다
      const indexes = picked.map((entry) => candidates.indexOf(entry));
      expect(indexes.every((index) => index >= 0), rng.note(detail)).toBe(true);
      expect(indexes, rng.note(detail)).toEqual([...indexes].sort((a, b) => a - b));
      // 예산을 넘지 않는다
      expect(picked.reduce((sum, entry) => sum + entry.text.length, 0), rng.note(detail)).toBeLessThanOrEqual(budget);
      // 질의에 걸린 용어가 하나도 없는 후보는 싣지 않는다
      for (const entry of picked) {
        expect(entry.terms.some((term) => query.toLowerCase().includes(term)), rng.note(detail)).toBe(true);
      }
      // 같은 입력이면 같은 결과
      expect(selectDetails(candidates, query, budget), rng.note(detail)).toEqual(picked);
    }
  });
});
