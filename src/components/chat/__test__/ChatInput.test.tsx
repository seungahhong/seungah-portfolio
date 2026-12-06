import { describe, it, expect, vi } from 'vitest';
import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ChatInput } from '../ChatInput';
import { I18nProvider } from '@/lib/i18n/provider';
import { t } from '@/lib/i18n/t';
import type { Locale } from '@/lib/i18n/constants';

/** API 경계: 해당 없음(전송은 onSend 콜백). 셀렉터: 1 getByRole('textbox' | 'button'), 3 getByPlaceholderText. */

/** value/onChange가 제어 컴포넌트라 실제 부모처럼 상태를 들고 있는 하네스로 감싼다 */
function Harness({ onSend, disabled, locale }: { onSend: (message: string) => void; disabled?: boolean; locale?: Locale }) {
  const [value, setValue] = useState('');
  return <ChatInput value={value} onChange={setValue} onSend={onSend} disabled={disabled} locale={locale} />;
}

function renderInput(props: { disabled?: boolean; locale?: Locale; context?: Locale } = {}) {
  const onSend = vi.fn();
  render(
    <I18nProvider locale={props.context ?? 'ko'}>
      <Harness onSend={onSend} disabled={props.disabled} locale={props.locale} />
    </I18nProvider>
  );
  const shown = props.locale ?? props.context ?? 'ko';
  return {
    onSend,
    textbox: screen.getByRole('textbox'),
    send: screen.getByRole('button', { name: t(shown, 'chat.send') }),
  };
}

describe('ChatInput', () => {
  it('[AC-5.1] Enter는 앞뒤 공백을 뗀 메시지를 보내고 입력을 비우며, Shift+Enter는 줄만 바꾼다', { tags: ['regression', 'nightly'] }, async () => {
    const user = userEvent.setup();
    const { onSend, textbox } = renderInput();

    await user.type(textbox, '  와디즈 경력  {Enter}');
    expect(onSend).toHaveBeenCalledExactlyOnceWith('와디즈 경력');
    expect(textbox).toHaveValue('');

    await user.type(textbox, '첫 줄{Shift>}{Enter}{/Shift}둘째 줄');
    expect(onSend).toHaveBeenCalledTimes(1);
    expect(textbox).toHaveValue('첫 줄\n둘째 줄');
  });

  it('[AC-5.2] 비었거나 공백뿐이거나 비활성이면 전송 버튼이 막히고 보내지 않는다', { tags: ['regression', 'nightly'] }, async () => {
    const user = userEvent.setup();
    const enabled = renderInput();
    expect(enabled.send).toBeDisabled();

    await user.type(enabled.textbox, '   ');
    expect(enabled.send).toBeDisabled();
    await user.keyboard('{Enter}');
    expect(enabled.onSend).not.toHaveBeenCalled();

    await user.type(enabled.textbox, '질문');
    expect(enabled.send).toBeEnabled();
  });

  it('[AC-5.3] locale prop 문구가 컨텍스트 로케일보다 우선하고, 비활성 상태면 입력도 막는다', { tags: ['regression', 'nightly'] }, () => {
    // 하이드레이션 전에도 서버 로케일로 그려져야 한 화면에 두 언어가 섞이지 않는다(references/i18n.md)
    const { textbox, send, onSend } = renderInput({ context: 'ko', locale: 'en', disabled: true });
    expect(screen.getByPlaceholderText(t('en', 'chat.placeholder'))).toBe(textbox);
    expect(send).toHaveAccessibleName(t('en', 'chat.send'));
    expect(textbox).toBeDisabled();
    expect(send).toBeDisabled();
    expect(onSend).not.toHaveBeenCalled();
  });
});
