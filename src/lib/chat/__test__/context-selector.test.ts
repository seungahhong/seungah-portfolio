import { describe, it, expect } from 'vitest';
import { selectDetails, toTerms, type DetailCandidate } from '../context-selector';
import { seeded } from '@/lib/__test__/fuzz';

/**
 * API 경계: 해당 없음. 셀렉터: 해당 없음(비-DOM).
 * 후보는 손으로 만든다 — 실제 포트폴리오 후보로 하면 데이터가 늘 때마다 기대값이 흔들린다.
 */
const candidate = (id: string, terms: string[], textLength = 10): DetailCandidate => ({
  id,
  terms,
  text: 'x'.repeat(textLength),
});
const ids = (picked: DetailCandidate[]) => picked.map((entry) => entry.id);

describe('toTerms', () => {
  it('[AC-5.21] 소문자로 바꾸고 구 전체와 낱말을 함께 담는다', { tags: ['regression', 'nightly'] }, () => {
    const terms = toTerms('MSW 도입');
    expect(terms).toEqual(expect.arrayContaining(['msw 도입', 'msw', '도입']));
    expect(terms.every((term) => term === term.toLowerCase())).toBe(true);
  });

  it('[AC-5.22] 불용어·짧은 용어를 버리고 앞뒤의 . + #을 떼어낸다', { tags: ['regression', 'nightly'] }, () => {
    const terms = toTerms('React 및 AI', 'C++', '.NET', 'Next.js', undefined);
    // 불용어
    expect(terms).not.toContain('및');
    // 라틴 3자 미만은 오탐(`ai`가 `said`에 걸림)이라 버린다
    expect(terms).not.toContain('ai');
    // `c++` → `c` → 2자 미만이라 버린다
    expect(terms).not.toContain('c');
    expect(terms).not.toContain('c++');
    expect(terms).toEqual(expect.arrayContaining(['react', 'net', 'next.js']));
  });
});

describe('selectDetails', () => {
  it('[AC-5.23] 아무 용어도 걸리지 않으면 빈 배열이다', { tags: ['regression', 'nightly'] }, () => {
    const pool = [candidate('a', ['msw']), candidate('b', ['vite'])];
    expect(selectDetails(pool, '오늘 날씨', 1000)).toEqual([]);
    expect(selectDetails(pool, '', 1000)).toEqual([]);
  });

  it('[AC-5.24] 여러 후보가 공유한 용어는 가볍고, 최고점 대비 0.35 미만인 후보는 버린다', { tags: ['regression', 'nightly'] }, () => {
    // '와디즈'는 세 후보 모두에, 'msw'는 A에만 있다.
    //   idf(와디즈) = ln(1 + 3/3) = ln2 ≈ 0.69, idf(msw) = ln(1 + 3/1) = ln4 ≈ 1.39
    //   A = 2.08, B = C = 0.69 < 2.08 × 0.35 = 0.73 → B·C 탈락
    const pool = [
      candidate('A', ['와디즈', 'msw']),
      candidate('B', ['와디즈', 'react']),
      candidate('C', ['와디즈', 'vite']),
    ];
    expect(ids(selectDetails(pool, '와디즈에서 msw 쓴 이야기', 1000))).toEqual(['A']);
    // 공유 용어만 걸리면 모두 같은 점수라 셋 다 남는다(상대 임계값이므로)
    expect(ids(selectDetails(pool, '와디즈', 1000))).toEqual(['A', 'B', 'C']);
  });

  it('[AC-5.25] 예산을 넘는 후보는 건너뛰고 다음 후보를 계속 보며, 결과는 원래 순서다', { tags: ['regression', 'nightly'] }, () => {
    // 모든 용어가 고유(idf 동일) → 점수 A = B = 2, C = 1 (임계 2 × 0.35 = 0.7 → 셋 다 후보).
    // 방문 순서: A(동점이면 입력 순) → B → C. 예산 100자: A(50) 채택 → B(200) 초과로 건너뜀 → C(30) 채택
    const pool = [
      candidate('C', ['delta'], 30),
      candidate('A', ['alpha', 'beta'], 50),
      candidate('B', ['gamma', 'epsilon'], 200),
    ];
    const picked = selectDetails(pool, 'alpha beta gamma epsilon delta', 100);
    // 초과 지점에서 멈췄다면 [A]만 남는다. 반환 순서는 점수순이 아니라 입력(표시) 순서다
    expect(ids(picked)).toEqual(['C', 'A']);
    expect(picked.reduce((sum, entry) => sum + entry.text.length, 0)).toBeLessThanOrEqual(100);
  });
});

/**
 * nightly 전용 — 인수조건 밖 테스트(AC-ID 없음). 사유: 무작위 후보·질의·예산 탐색이라 매 실행 입력이 바뀐다.
 * API 경계: 해당 없음. 셀렉터: 해당 없음(비-DOM). 손계산 고정 사례는 위 [AC-5.23]~[AC-5.25]가 본다.
 */
describe('상세 본문 선택 (fuzz)', () => {
  const VOCAB = ['와디즈', 'msw', 'react', 'vite', '테스트', 'playwright', 'next.js', '성능', 'rag', '한컴', 'canvas', 'mfc', '도입', '개선', 'typescript'];
  const NOISE = ['오늘', '날씨', '그거', '알려줘', 'hello'];
  const ITERATIONS = 1500;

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
