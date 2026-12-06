import { describe, it, expect } from 'vitest';
import { buildLlmsTxt } from '../llms';
import { localizedUrl } from '../config';
import { careers, experienceYears, faqIds, profileData, studyGroups } from '@/helpers';
import { t } from '@/lib/i18n/t';
import { blogPostUrl } from '@/lib/blog';

/**
 * API 경계: 해당 없음. 셀렉터: 해당 없음(비-DOM).
 * llms.txt는 한 파일에 양 언어를 함께 싣는다(로케일 인자 없음 — docs/decisions/README.md 열린 결정).
 */
const text = buildLlmsTxt();

describe('/llms.txt 본문', () => {
  it('[AC-13.1] 한/영 사이트 주소·연락처·연차와 모든 회사의 양 언어 제목·요약을 싣는다', { tags: ['regression', 'nightly'] }, () => {
    expect(text).toContain(`- Site (Korean): ${localizedUrl('ko', '/')}`);
    expect(text).toContain(`- Site (English): ${localizedUrl('en', '/')}`);
    expect(text).toContain(`- Email: ${profileData.email}`);
    expect(text).toContain(`- Experience: ${experienceYears} years across ${careers.length} companies`);

    for (const { slug } of careers) {
      const base = `career.companies.${slug}` as const;
      expect(text).toContain(`### ${t('en', `${base}.title`)} / ${t('ko', `${base}.title`)}`);
      expect(text).toContain(t('en', `${base}.summary`));
      expect(text).toContain(`(KO) ${t('ko', `${base}.summary`)}`);
    }
  });

  it('[AC-13.2] 모든 경력 항목·업무를 영어 상세 앵커로, 블로그 근거는 영어 글 주소로 싣는다', { tags: ['regression', 'nightly'] }, () => {
    for (const company of careers) {
      const page = localizedUrl('en', `/career/${company.slug}`);
      for (const entry of [...company.items, ...(company.works ?? [])]) {
        expect(text, `${company.slug}#${entry.id}`).toContain(`${page}#${entry.id}`);
      }
      for (const item of company.items) {
        if (item.blogSlug) expect(text).toContain(blogPostUrl('en', item.blogSlug));
        for (const link of item.links ?? []) expect(text, link.id).toContain(blogPostUrl('en', link.blogSlug));
      }
    }
    // 영어 요약 파일이 한국어 글로 보내면 안 된다(블로그 홈 안내 한 줄만 ko 주소를 쓴다)
    expect(text).not.toContain('/ko/posts/');
  });

  it('[AC-13.3] FAQ는 한/영 질문·답변을 모두 싣고 자리표시자가 남지 않는다', { tags: ['regression', 'nightly'] }, () => {
    for (const id of faqIds) {
      expect(text).toContain(`### ${t('ko', `faq.items.${id}.question`)}`);
      expect(text).toContain(`(EN) ${t('en', `faq.items.${id}.question`)}`);
    }
    expect(text).not.toMatch(/\{\w+\}/);
  });

  it('[AC-13.4] 학습 아카이브의 모든 링크를 영어 블로그 주소로 싣는다', { tags: ['regression', 'nightly'] }, () => {
    for (const group of studyGroups) {
      expect(text).toContain(`### ${t('en', `study.groups.${group.id}.label`)}`);
      for (const link of group.links) expect(text, link.id).toContain(blogPostUrl('en', link.blogSlug));
    }
  });
});
