# fixtures — `POST /api/contact`

**출처: ③ 내부 라우트 코드에서 유도 — [실측 캡처 아님]**

`src/app/api/contact/route.ts`가 돌려주는 JSON 본문이다.

| 파일 | 라우트 분기 |
|---|---|
| `contact.post.200.json` | 발송 성공 |
| `contact.post.503.json` | `GMAIL_USER`/`GMAIL_PASS` 미설정(축소 모드, ADR 0005) — `fallback: true` |
| `contact.post.500.json` | 발송 실패(SMTP 오류 등) |

- 컴포넌트는 본문의 `error` 문구가 아니라 **상태 코드**로 안내를 고른다 — 테스트 기대값은 i18n 문구다.
- **mock 통과는 연동 검증이 아니다.** 실제 메일 발송은 E2E `@e2e-live`([AC-7.9]) 수동 실행뿐이다.
