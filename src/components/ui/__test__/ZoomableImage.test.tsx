import { describe, it, expect, beforeAll } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ZoomableImage from '../ZoomableImage';

/**
 * API 경계: ③ 환경 double — jsdom에는 HTMLDialogElement.showModal/close가 없다.
 * open 속성 토글과 close 이벤트만 흉내 낸다(포커스 가두기·Esc·top layer는 브라우저 몫이라 여기서 보지 않는다).
 * 셀렉터: 1 getByRole('button' | 'dialog' | 'img', { name }).
 */
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    if (!this.hasAttribute('open')) return;
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
});

const ALT = 'MSW 도입 구조도';
const ui = <ZoomableImage src="/wadiz-msw-logo1.webp" alt={ALT} width={220} height={138} openLabel="이미지 크게 보기" closeLabel="닫기" />;

describe('ZoomableImage', () => {
  it('[AC-23.1] 썸네일은 대체 텍스트를 담은 확대 버튼이고, 원본은 열기 전에는 렌더하지 않는다', { tags: ['regression', 'nightly'] }, () => {
    render(ui);
    const trigger = screen.getByRole('button', { name: `이미지 크게 보기: ${ALT}` });
    expect(trigger).toHaveAttribute('aria-haspopup', 'dialog');
    // 썸네일 한 장뿐 — 큰 원본을 첫 로드에 미리 받지 않는다
    expect(screen.getAllByRole('img', { name: ALT })).toHaveLength(1);
  });

  it('[AC-23.2] 누르면 원본을 담은 확대 창이 열리고, 닫기 버튼으로 닫으면 원본을 내린다', { tags: ['regression', 'nightly'] }, async () => {
    const user = userEvent.setup();
    render(ui);

    await user.click(screen.getByRole('button', { name: `이미지 크게 보기: ${ALT}` }));
    const dialog = screen.getByRole('dialog', { name: ALT });
    expect(dialog).toHaveAttribute('open');
    expect(within(dialog).getByRole('img', { name: ALT })).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: '닫기' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getAllByRole('img', { name: ALT })).toHaveLength(1);
  });

  it('[AC-23.3] 확대 창의 이미지·배경 어디를 눌러도 닫힌다(모바일 탭 닫기)', { tags: ['regression', 'nightly'] }, async () => {
    const user = userEvent.setup();
    render(ui);

    await user.click(screen.getByRole('button', { name: `이미지 크게 보기: ${ALT}` }));
    const dialog = screen.getByRole('dialog', { name: ALT });
    await user.click(within(dialog).getByRole('img', { name: ALT }));
    expect(dialog).not.toHaveAttribute('open');
  });
});
