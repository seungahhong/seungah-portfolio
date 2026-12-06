import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ProfileResponseCard } from '../ProfileResponseCard';
import { I18nProvider } from '@/lib/i18n/provider';
import { t } from '@/lib/i18n/t';
import { blogHomeUrl } from '@/lib/blog';
import type { Locale } from '@/lib/i18n/constants';

/**
 * 챗 답변 아래 붙는 프로필 카드(A2UI). 이름·이메일·GitHub 주소·스킬 그룹은 A2UICards [AC-5.17]이 본다 — 여기는 그 밖만 본다.
 * API 경계: 해당 없음(네트워크 없음). 셀렉터: 1 getByRole('link', { name }), 4 getByText(역할 — role 없는 p).
 */
function renderCard(locale: Locale) {
  return render(
    <I18nProvider locale={locale}>
      <ProfileResponseCard />
    </I18nProvider>
  );
}

describe('ProfileResponseCard', () => {
  it('[AC-5.46] 로케일 역할을 보이고, GitHub·블로그 링크는 새 탭에서 noopener로 연다', { tags: ['regression', 'nightly'] }, () => {
    for (const locale of ['ko', 'en'] as const) {
      const view = renderCard(locale);

      expect(screen.getByText(t(locale, 'profile.role')), locale).toBeInTheDocument();
      for (const name of ['GitHub', 'Blog']) {
        const link = screen.getByRole('link', { name });
        expect(link, `${locale} ${name}`).toHaveAttribute('target', '_blank');
        expect(link.getAttribute('rel') ?? '', `${locale} ${name}`).toMatch(/\bnoopener\b/);
      }
      view.unmount();
    }
  });

  /**
   * ⚠️ 결함 의심 — 카드는 `profileData.blog`(로케일 없는 루트)로 보낸다. About 섹션 [AC-16.4]와 references/i18n.md는
   * "블로그는 로케일 블로그 홈"을 요구한다(영어 화면에서 한국어 블로그로 보내지 않기 위해).
   *
   * KNOWN DEFECT — `it.fails`: 기대(로케일 블로그 홈)는 그대로 두고 "현재 실패함"을 기록한다.
   * 카드가 blogHomeUrl(locale)을 쓰도록 고쳐지면 이 테스트가 빨갛게 바뀐다 → 그때 `.fails`를 지운다.
   */
  it.fails('[AC-5.47] 블로그 링크는 화면 로케일의 블로그 홈으로 간다', { tags: ['regression', 'nightly'] }, () => {
    for (const locale of ['ko', 'en'] as const) {
      const view = renderCard(locale);

      expect(screen.getByRole('link', { name: 'Blog' }), locale).toHaveAttribute('href', blogHomeUrl(locale));
      view.unmount();
    }
  });
});
