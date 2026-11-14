/**
 * nightly fuzz 테스트용 시드 난수기(mulberry32). 새 의존성(fast-check 등)을 들이지 않으려고 직접 둔다.
 *
 * 시드는 `FUZZ_SEED`가 있으면 그 값, 없으면 매 실행 무작위다 — 그래서 이 테스트들은 머지 차단 게이트가 아니라
 * `test:nightly`(non-blocking)에만 둔다. 실패 메시지에 시드를 남겨 같은 입력으로 재현할 수 있게 한다.
 * 테스트 파일이 아니므로(`*.test.ts` 아님) 러너가 수집하지 않는다.
 */
export function seeded(label: string) {
  const seed = Number(process.env.FUZZ_SEED ?? Math.floor(Math.random() * 2 ** 31));
  let state = seed >>> 0;

  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (maxExclusive: number) => Math.floor(next() * maxExclusive);
  const pick = <T>(items: readonly T[]): T => items[int(items.length)];

  return {
    seed,
    /** expect 메시지에 붙일 재현 안내 */
    note: (detail: string) => `${label} — 재현: FUZZ_SEED=${seed} pnpm test:nightly — ${detail}`,
    next,
    int,
    pick,
    /** 알파벳에서 길이 [min, max]의 문자열 */
    string: (alphabet: readonly string[], min: number, max: number) =>
      Array.from({ length: min + int(max - min + 1) }, () => pick(alphabet)).join(''),
  };
}
