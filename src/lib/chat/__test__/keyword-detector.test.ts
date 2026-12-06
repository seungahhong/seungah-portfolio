import { describe, it, expect } from 'vitest';
import { detectCardType } from '../keyword-detector';

/** API 경계: 해당 없음. 셀렉터: 해당 없음(비-DOM). */

describe('detectCardType', () => {
  it('[AC-5.19] 경력 키워드는 한/영·대소문자와 무관하게 career로 판정한다', { tags: ['regression', 'nightly'] }, () => {
    expect(detectCardType('와디즈에서 무슨 일을 했나요?')).toBe('career');
    expect(detectCardType('What did you do at WADIZ?')).toBe('career');
    expect(detectCardType('Tell me about Hancom')).toBe('career');
    expect(detectCardType('경력 요약 부탁해요')).toBe('career');
  });

  it('[AC-5.20] 프로필 키워드는 profile, 둘 다 있으면 career 우선, 아무것도 없으면 null이다', { tags: ['regression', 'nightly'] }, () => {
    expect(detectCardType('자기소개 해주세요')).toBe('profile');
    expect(detectCardType('What is your GitHub?')).toBe('profile');
    expect(detectCardType('와디즈 경력과 깃허브를 알려주세요')).toBe('career');
    expect(detectCardType('오늘 날씨 어때요?')).toBeNull();
    expect(detectCardType('')).toBeNull();
  });
});
