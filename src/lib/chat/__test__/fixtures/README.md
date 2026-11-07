# fixtures — 출처 표기

이 디렉터리의 Groq 응답 fixture는 **③ 스키마 유도 — [실측 캡처 아님]** 이다.

실제 Groq API 응답을 캡처한 것이 아니라, OpenAI 호환 chat completions 스트림 형태
(`chat.completion.chunk` · `choices[0].delta.content` · `data: [DONE]`)와 오류 본문 형태
(`{ error: { message, type, code } }`)에서 유도했다. 따라서 —

- **상류 계약 drift를 구조적으로 잡지 못한다.** Groq 응답 형태가 바뀌어도 이 fixture는 그대로다.
- **mock 통과는 연동 검증이 아니다.** 실제 연동 확인은 `@e2e-live` 수동 실행뿐이다.

`model`은 `fixture-model`로 둔다 — 실제 모델명을 기대값으로 굳히지 않기 위해서다.
`200.json`에는 **빈 delta 청크**가 일부러 들어 있다 — 스트림 변환이 그것을 건너뛰는지 보기 위한 것이다.
`500.json`의 `message`에는 `429`·`quota`가 들어가지 않는다 — 라우트의 429 변환 분기와 섞이지 않게 한다.

`groq.ts`는 이 fixture를 MSW 핸들러로 내보내는 헬퍼다. 호스트는 와일드카드라 테스트에 외부 URL 리터럴이 없고,
SDK 재시도는 `x-should-retry: false`로 끈다 — 재시도 정책은 검증 범위 밖이고, 켜 두면 백오프로 느려진다.
