import { describe, it, expect } from 'vitest';
import { careerMetaValue } from '../career-meta';
import ko from '../ko.json';
import en from '../en.json';

/** API 경계: 해당 없음. 셀렉터: 해당 없음(비-DOM). */

describe('careerMetaValue', () => {
  it('[AC-8.7] 직무명(valueKey)은 로케일 번역을, 기술명(value)은 데이터 값을 그대로 쓴다', { tags: ['regression', 'nightly'] }, () => {
    const role = { labelKey: 'role', valueKey: 'frontend' } as const;
    expect(careerMetaValue('ko', role)).toBe(ko.career.roles.frontend);
    expect(careerMetaValue('en', role)).toBe(en.career.roles.frontend);
    // 직무명을 value에 적으면 한쪽 언어가 반대말로 노출된다 — 두 값이 달라야 번역이 실제로 일어난 것이다
    expect(ko.career.roles.frontend).not.toBe(en.career.roles.frontend);

    const tech = { labelKey: 'frontend', value: 'React, Vite, Typescript' } as const;
    expect(careerMetaValue('ko', tech)).toBe('React, Vite, Typescript');
    expect(careerMetaValue('en', tech)).toBe('React, Vite, Typescript');
  });
});
