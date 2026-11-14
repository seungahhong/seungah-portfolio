# fixtures — Groq chat completions 경계

**출처: ③ 스키마 유도 — [실측 캡처 아님]**

- `groq.chat-completions.post.200.json` — `groq-sdk`의 `ChatCompletionChunk` 타입(OpenAI 호환 스트리밍 청크)에서 필드를 유도했다.
  SSE 본문(`data: {...}\n\n` … `data: [DONE]\n\n`) 직렬화는 `groq.ts`의 `sse()`가 맡는다.
- `groq.chat-completions.post.429.json` / `.500.json` — OpenAI 호환 오류 본문(`{ error: { message, type, code } }`) 형태에서 유도했다.

한계:
- 실제 Groq 응답을 캡처한 것이 아니므로 **상류 계약 drift(필드 추가·이름 변경)는 구조적으로 잡지 못한다.**
- **mock 통과는 연동 검증이 아니다.** 실제 Groq 연동은 E2E `@e2e-live` 수동 실행(`pnpm test:e2e:smoke:live`)으로만 확인한다.
- fixture는 입력(Given)이다. 테스트의 기대값은 fixture를 복사하지 않고 인수조건에서 유도한다.
