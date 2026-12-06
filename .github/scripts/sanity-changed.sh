#!/usr/bin/env bash
# sanity — PR 변경-스코프 선택 레인 (unit/integration 전용).
#
# sanity는 **태그가 아니라 선택**이다. 코드에 @sanity를 심지 않고,
# 호출 시점에 "이번 변경이 건드린 파일의 **1:1 테스트**"만 고른다.
#
#   변경된 구현 파일   dir/Foo.tsx                → dir/__test__/Foo.test.{ts,tsx}
#   변경된 테스트 파일 dir/__test__/Foo.test.tsx  → 그 파일 자신
#
# 역참조 확장(그 파일을 import하는 상위 모듈의 테스트)은 하지 않는다 — PR 피드백을 변경 파일 자신의 계약으로
# 좁히는 운영 결정이다. 그래서 이 레인은 원리상 lossy하다(공용 모듈·i18n JSON 변경의 파급을 못 본다).
# 그 빈틈은 main 머지 시점의 regression 전량(test-merge.yml)이 메운다.
#
# 좁힐 근거가 없으면 **넓히는 방향으로만** 폴백한다(조용한 under-selection 회피):
#   - base 브랜치를 못 정하거나 diff가 실패하면                       → regression 전량
#   - 테스트 인프라(vitest 설정·setup·__test__/ 안의 헬퍼·fixture)가 바뀌면 → regression 전량
#     (1:1 짝이 없고, 바뀌면 그것을 쓰는 테스트 전부의 전제가 바뀐다)
#
# E2E는 이 레인의 대상이 아니다 — PR의 E2E는 smoke(test:e2e:smoke:live)가 맡는다(test-pr.yml).
# ⚠️ PR job의 배치·차단성(blocking)은 표준이 아니라 이 저장소의 운영 결정이다.
#
# 사용: pnpm test:sanity:changed   (CI에서는 GITHUB_BASE_REF로 base를 정한다)
# macOS 기본 bash 3.2에서도 돌도록 연관 배열·mapfile을 쓰지 않는다.
set -euo pipefail

cd "$(git rev-parse --show-toplevel)"

# 차단 레인은 regression 멤버만 고른다 — nightly ⊇ regression ⊇ smoke라 모든 테스트가 'nightly'를 지니므로
# '!nightly'로 거르면 0건이 된다. 'regression'으로 고르면 매 실행 시드가 바뀌는 fuzz(['nightly'] 전용)만 빠진다.
# 이 필터가 빠지면 fuzz 테스트가 PR을 비결정적으로 막는다.
REGRESSION_ONLY='--tagsFilter=regression'

run_vitest() {
  pnpm exec vitest run "$REGRESSION_ONLY" "$@"
}

run_all() {
  echo "[sanity] $1 — regression 전량으로 넓힙니다."
  run_vitest
  exit 0
}

# base 브랜치 — 추측하지 않는다. 잘못된 base는 조용한 under-selection이 된다.
if [ -n "${GITHUB_BASE_REF:-}" ]; then
  base="origin/${GITHUB_BASE_REF}"
else
  base="$(git symbolic-ref --quiet refs/remotes/origin/HEAD 2>/dev/null | sed 's#^refs/remotes/##' || true)"
fi
echo "[sanity] base = ${base:-(감지 실패)}"
[ -n "$base" ] || run_all "base 브랜치를 감지하지 못했습니다"

# 변경 파일 — 커밋된 diff(base...HEAD) + 워킹트리·스테이징 + 미추적 새 파일.
# 새로 만든 파일은 아직 git이 추적하지 않아 diff에 나오지 않는다 — 빠지면 새 모듈·새 테스트가 레인에서 조용히 사라진다.
if ! committed="$(git diff --name-only "${base}...HEAD" 2>/dev/null)"; then
  run_all "base '${base}'로 diff에 실패했습니다(얕은 클론이면 checkout에 fetch-depth: 0 필요)"
fi
changed="$(
  {
    printf '%s\n' "$committed"
    git diff --name-only
    git diff --name-only --cached
    git ls-files --others --exclude-standard
  } | sed '/^$/d' | sort -u
)"

is_test() { [[ "$1" =~ /__test__/.+\.test\.tsx?$ ]]; }

# 테스트 인프라 변경 → 전량
infra="$(printf '%s\n' "$changed" | grep -E '^(vitest\.config\.ts|vitest\.setup\.ts|src/.*/__test__/)' | grep -Ev '\.test\.tsx?$' || true)"
if [ -n "$infra" ]; then
  echo "[sanity] 테스트 인프라가 바뀌었습니다(1:1 짝 없음):"
  printf '%s\n' "$infra" | sed 's/^/         · /'
  run_all "테스트 인프라 변경"
fi

selected=""
without_test=""
target_count=0
while IFS= read -r file; do
  [ -n "$file" ] || continue
  if is_test "$file"; then
    target_count=$((target_count + 1))
    [ -f "$file" ] && selected="${selected}${file}"$'\n'
    continue
  fi
  # 구현 파일만: src/ 아래 .ts/.tsx, 타입 선언·스토리북 제외
  [[ "$file" =~ ^src/.+\.tsx?$ ]] || continue
  [[ "$file" =~ \.(d|stories)\.tsx?$ ]] && continue
  target_count=$((target_count + 1))

  dir="$(dirname "$file")"
  name="$(basename "$file")"
  name="${name%.*}"
  found=0
  for ext in ts tsx; do
    candidate="${dir}/__test__/${name}.test.${ext}"
    if [ -f "$candidate" ]; then
      selected="${selected}${candidate}"$'\n'
      found=1
    fi
  done
  [ "$found" -eq 1 ] || without_test="${without_test}${file}"$'\n'
done <<EOF
$changed
EOF

selected="$(printf '%s' "$selected" | sed '/^$/d' | sort -u)"
selected_count=0
[ -z "$selected" ] || selected_count="$(printf '%s\n' "$selected" | wc -l | tr -d ' ')"

echo "[sanity] 변경된 src .ts/.tsx ${target_count}건 → 1:1 테스트 ${selected_count}건"
[ -z "$selected" ] || printf '%s\n' "$selected" | sed 's/^/         ✓ /'
if [ -n "$without_test" ]; then
  # 로직 없는 파일(라우트 셸·표현 전용·타입·배럴)은 1:1 테스트를 두지 않는 것이 규약이다 — 누락이 아니라 정보로 보여 준다.
  echo "[sanity] 1:1 테스트가 없는 변경 파일(로직 없음 규약 또는 삭제된 파일):"
  printf '%s' "$without_test" | sed '/^$/d; s/^/         · /'
fi

if [ "$selected_count" -eq 0 ]; then
  echo "[sanity] 실행할 1:1 테스트가 없습니다 — 통과로 끝냅니다(파급은 머지 시점 regression 전량이 본다)."
  exit 0
fi

# 경로에 공백이 없다는 전제(저장소 규약). (ko)·[slug] 같은 특수문자는 인자 하나로 그대로 넘어간다.
files=()
while IFS= read -r f; do files+=("$f"); done <<EOF
$selected
EOF
run_vitest "${files[@]}"
