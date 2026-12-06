import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

/**
 * 계층을 project로 물리 분리한다 — unit은 DOM이 필요 없고, 섞으면 unit이 jsdom 비용을 문다.
 *
 * 테스트는 대상 파일이 있는 폴더의 `__test__/`에 둔다(배치 규약).
 * `describe`/`it`/`expect`는 전역이 아니라 `vitest`에서 import한다 —
 * 전역을 쓰면 tsconfig에 `types: ["vitest/globals"]`가 필요한데,
 * `next build`가 tsconfig.json을 재작성하므로 그 항목이 살아남는다는 보장이 없다.
 */
export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    // durable 스위트 태그. strictTags(기본 true)라 여기 선언하지 않은 태그를 쓰면 에러다.
    // 옵션 A(멀티태그) — 모든 테스트가 자기 멤버십을 명시 태그로 지닌다.
    // 태그는 describe가 아니라 **각 it에** 단다 — 테스트 한 줄만 보고 멤버십을 판정할 수 있어야 하고,
    // describe 밖으로 테스트를 옮기거나 블록을 나눌 때 태그가 조용히 빠지지 않게 하기 위해서다.
    //
    // 포함 관계는 nightly ⊇ regression ⊇ smoke이고, 파일이 아니라 **태그 배열**로 표현한다:
    //   smoke 테스트      ['smoke', 'regression', 'nightly']
    //   AC 기반 테스트    ['regression', 'nightly']
    //   fuzz(AC-ID 없음)  ['nightly']
    // 스위트별 파일(*.nightly.test.ts 등)을 따로 두지 않는다 — fuzz도 대상 모듈의 테스트 파일 안에 둔다.
    // 차단 레인(test:regression·sanity)은 'regression'으로 고르므로 시드가 바뀌는 fuzz는 머지를 막지 않는다.
    tags: [
      { name: 'smoke', description: '넓고 얕은 배포 게이트 — test:smoke (비-E2E만)' },
      { name: 'regression', description: '인수조건(AC) 기반 비회귀 — test:regression. smoke를 모두 포함한다' },
      {
        name: 'nightly',
        description:
          'regression 전량(따라서 smoke도) + 매 실행 시드가 바뀌는 무작위 탐색(fuzz) — test:nightly. 머지 차단 게이트에 두지 않는다',
      },
    ],
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          environment: 'node',
          include: ['src/{lib,helpers}/**/__test__/**/*.test.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'integration',
          environment: 'jsdom',
          setupFiles: ['./vitest.setup.ts'],
          // src/app 아래 .tsx 테스트(클라이언트 페이지 렌더)는 DOM이 필요해 여기서 돈다. .ts는 integration-api(node).
          // src/lib 아래 .tsx 테스트(컨텍스트·훅 — provider·useT)도 DOM이 필요해 여기서 돈다. .ts는 unit(node).
          include: [
            'src/{components,hooks}/**/__test__/**/*.test.{ts,tsx}',
            'src/app/**/__test__/**/*.test.tsx',
            'src/lib/**/__test__/**/*.test.tsx',
          ],
        },
      },
      {
        // 라우트 핸들러는 Next의 Web Request/Response로 돈다 — jsdom이 그 전역을 덮지 않도록 node에서 띄운다.
        // 계층은 integration이다(인터페이스·데이터 교환). project를 나눈 것은 환경 때문이지 계층 때문이 아니다.
        extends: true,
        test: {
          name: 'integration-api',
          environment: 'node',
          include: ['src/app/**/__test__/**/*.test.ts'],
        },
      },
    ],
  },
});
