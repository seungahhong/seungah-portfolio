import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SuggestionChips } from '../SuggestionChips';
import { I18nProvider } from '@/lib/i18n/provider';
import { t } from '@/lib/i18n/t';

/** API 경계: 해당 없음. 셀렉터: 1 getAllByRole('button'), 4 getByText(안내 문구). */
const CHIPS = ['wadiz', 'hancom', 'skills', 'process', 'test', 'performance'] as const;

describe('SuggestionChips', () => {
  it('[AC-5.4] 추천 질문 6개를 로케일 문구로 보이고, 누르면 그 문구를 그대로 넘긴다', { tags: ['regression', 'nightly'] }, async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    // 컨텍스트는 ko지만 서버 로케일(en)로 그려야 한다
    render(
      <I18nProvider locale="ko">
        <SuggestionChips onSelect={onSelect} locale="en" />
      </I18nProvider>
    );

    expect(screen.getByText(t('en', 'chat.welcome'))).toBeInTheDocument();
    const chips = screen.getAllByRole('button');
    expect(chips.map((chip) => chip.textContent)).toEqual(CHIPS.map((key) => t('en', `chat.chips.${key}`)));

    await user.click(chips[2]);
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(t('en', 'chat.chips.skills'));
  });
});
