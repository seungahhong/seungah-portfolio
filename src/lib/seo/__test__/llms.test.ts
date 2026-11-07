import { describe, it, expect } from 'vitest';
import { buildLlmsTxt } from '../llms';
import { careers, experienceYears } from '@/helpers';
import { localizedUrl } from '../config';
import { blogPostUrl } from '@/lib/blog';

/**
 * API 경계: 해당 없음 — 순수 투영 함수다(데이터 + i18n → 평문).
 * 한 파일에 양 언어를 함께 싣는 설계다(로케일 인자 없음 — docs/decisions/README.md '열린 결정').
 */
const llms = buildLlmsTxt();

describe('/llms.txt — AI 에이전트가 HTML 없이 읽는 평문', () => {
  it('[AC-38.1] 양 언어 홈 URL과 모든 회사의 en/ko 상세 URL을 싣는다', () => {
    expect(llms).toContain(localizedUrl('ko', '/'));
    expect(llms).toContain(localizedUrl('en', '/'));
    for (const { slug } of careers) {
      expect(llms).toContain(localizedUrl('en', `/career/${slug}`));
      expect(llms).toContain(localizedUrl('ko', `/career/${slug}`));
    }
  });

  it('[AC-38.2] 연차·회사 수가 데이터에서 계산된 값과 같다', () => {
    const match = llms.match(/Experience: (\d+) years across (\d+) companies/);

    expect(match).not.toBeNull();
    expect(Number(match?.[1])).toBe(experienceYears);
    expect(Number(match?.[2])).toBe(careers.length);
  });

  it('[AC-38.3] 블로그 근거 링크는 영어 글 URL로 조립되고 한국어 글 URL은 섞이지 않는다', () => {
    const blogItems = careers.flatMap((company) => company.items).filter((item) => item.blogSlug);
    expect(blogItems.length).toBeGreaterThan(0); // 검사할 대상이 실제로 있어야 이 테스트가 의미가 있다

    for (const item of blogItems) {
      expect(llms).toContain(blogPostUrl('en', item.blogSlug!));
    }
    expect(llms).not.toContain(blogPostUrl('ko', '').replace(/\/$/, '')); // '/ko/posts/' 접두
  });
});
