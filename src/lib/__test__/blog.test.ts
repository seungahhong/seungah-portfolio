import { describe, it, expect } from 'vitest';
import { blogHomeUrl, blogPostUrl } from '../blog';

/**
 * API 경계: 해당 없음 — URL을 조립할 뿐 요청하지 않는다. 셀렉터: 해당 없음(비-DOM).
 * 아래 블로그 주소 리터럴은 호출 대상이 아니라 기대값이다(정적 live 검사 예외 사유).
 */
const BLOG = 'https://seungahhong.github.io';

describe('기술블로그 URL', () => {
  it('[AC-10.1] 홈·글 주소를 로케일 접두사로 조립하고 기본 로케일은 ko다', { tags: ['regression', 'nightly'] }, () => {
    expect(blogHomeUrl()).toBe(`${BLOG}/ko/`);
    expect(blogHomeUrl('en')).toBe(`${BLOG}/en/`);
    expect(blogPostUrl('ko', '2022-07-25-msw')).toBe(`${BLOG}/ko/posts/2022-07-25-msw/`);
    // 블로그는 한/영 1:1이라 slug는 같고 접두사만 다르다 — 영어 화면에서 한국어 글로 보내지 않는다
    expect(blogPostUrl('en', '2022-07-25-msw')).toBe(`${BLOG}/en/posts/2022-07-25-msw/`);
  });
});
