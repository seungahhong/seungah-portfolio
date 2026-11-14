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
    // regression은 태그가 아니라 기본체다(옵션 B) — vitest 전량에서 nightly만 뺀다(`--tagsFilter='!nightly'`).
    // smoke는 그 안에서 잘라낸 부분집합이고, nightly는 게이트 밖으로 뺀 carve-out이다.
    tags: [
      { name: 'smoke', description: '넓고 얕은 배포 게이트 — test:smoke (비-E2E만)' },
      {
        name: 'nightly',
        description: '매 실행 시드가 바뀌는 무작위 탐색(fuzz) — test:nightly. 머지 차단 게이트에 두지 않는다',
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
          include: ['src/{components,hooks}/**/__test__/**/*.test.{ts,tsx}'],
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
