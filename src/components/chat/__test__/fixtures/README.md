# fixtures — `GET /api/chat` (챗 가용성)

**출처: ③ 내부 라우트 코드에서 유도 — [실측 캡처 아님]**

`src/app/api/chat/route.ts`의 `GET`이 `NextResponse.json({ available: isChatConfigured() })`로 만드는 응답이다.
상류 서비스가 아니라 이 저장소가 소유한 계약이므로 외부 drift 위험은 없다.

- `available-false`는 실제 서버에서도 관측된다 — `scripts/verify-runtime.mjs` V8이 자격증명 없이 띄운 서버에 대해
  `{"available":false}`를 단정한다(ADR 0005 축소 계약). `available-true`는 자격증명이 있을 때의 형태를 유도한 것이다.
- **mock 통과는 연동 검증이 아니다.** Groq 실제 연동은 E2E `@e2e-live` 수동 실행뿐이다.
