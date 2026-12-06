import { describe, it, expect } from 'vitest';
import manifest from '../manifest';
import { SITE_NAME } from '@/lib/seo/config';
import { experienceYears } from '@/helpers';

/** API 경계: 해당 없음. 셀렉터: 해당 없음(비-DOM). */
describe('manifest.webmanifest', () => {
  it('[AC-14.4] 한국어 사이트명·설명·lang ko·start_url /를 쓴다', { tags: ['regression', 'nightly'] }, () => {
    const result = manifest();
    expect(result.name).toBe(SITE_NAME.ko);
    expect(result.short_name).toBe(SITE_NAME.ko);
    expect(result.description).toContain(`${experienceYears}년차`);
    expect(result.lang).toBe('ko');
    expect(result.start_url).toBe('/');
  });
});
