import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ChatMessage } from '../ChatMessage';

/**
 * API 경계: 해당 없음. 셀렉터: 1 findByRole('listitem' | 'link'), 4 getByText,
 * 9 locator('.animate-bounce') — [AC-5.6] 사유는 해당 테스트 주석.
 * 마크다운 렌더러는 lazy import라 첫 렌더 뒤에 나타난다 — findBy로 기다린다.
 * 링크 주소는 예약 도메인(example.test) 기대값이다.
 */
describe('ChatMessage', () => {
  it('[AC-5.5] 사용자 메시지는 평문으로, 어시스턴트 메시지는 마크다운으로 그리고 링크는 새 탭으로 연다', { tags: ['regression', 'nightly'] }, async () => {
    const raw = '**굵게** [링크](https://example.test/a)';
    const user = render(<ChatMessage role="user" content={raw} />);
    // 사용자가 쓴 별표·괄호는 그대로 보여야 한다(해석하면 입력이 바뀌어 보인다)
    expect(screen.getByText(raw)).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    user.unmount();

    render(<ChatMessage role="assistant" content={'- 첫 항목\n- 둘째 항목\n\n**강조** [블로그 글](https://example.test/post)'} />);
    expect(await screen.findAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByText('강조').tagName).toBe('STRONG');
    const link = screen.getByRole('link', { name: '블로그 글' });
    expect(link).toHaveAttribute('href', 'https://example.test/post');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('[AC-5.6] 스트리밍 중인 어시스턴트 메시지에만 진행 표시가 붙는다', { tags: ['regression', 'nightly'] }, async () => {
    // 9 locator 사유: 진행 표시는 장식용 span 3개뿐이라 role·접근성 이름·텍스트가 없다(사다리 1~8 불가).
    // 결합 비용: Tailwind 애니메이션 클래스(구현 세부)에 묶인다 — 클래스명을 바꾸면 이 테스트도 고쳐야 한다.
    const dots = (container: HTMLElement) => container.querySelectorAll('.animate-bounce').length;

    const streaming = render(<ChatMessage role="assistant" content="생각 중" isStreaming />);
    await screen.findByText('생각 중');
    expect(dots(streaming.container)).toBe(3);
    streaming.unmount();

    const done = render(<ChatMessage role="assistant" content="완료" isStreaming={false} />);
    await screen.findByText('완료');
    expect(dots(done.container)).toBe(0);
    done.unmount();

    const user = render(<ChatMessage role="user" content="질문" isStreaming />);
    expect(dots(user.container)).toBe(0);
  });
});
