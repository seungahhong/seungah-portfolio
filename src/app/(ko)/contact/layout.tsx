import type { Metadata } from 'next';
import { absoluteUrl } from '@/lib/seo/config';

/**
 * 홈의 Contact 섹션과 내용이 겹치는 레거시 단독 페이지다.
 * 중복 콘텐츠로 색인되지 않도록 noindex 처리하고 사이트맵에서도 제외한다.
 */
export const metadata: Metadata = {
  title: 'Contact',
  robots: { index: false, follow: false },
  /**
   * noindex 페이지에 다른 URL을 가리키는 canonical을 함께 두면 신호가 모순된다 — noindex만 남긴다.
   *
   * 메타데이터는 상위 레이아웃에서 **상속**되므로 아무것도 적지 않으면 루트 레이아웃의
   * canonical(`/`)·hreflang(`/`·`/en`)이 그대로 나간다(실제로 그랬다). 빈 객체로 명시적으로 덮어쓴다.
   * og:url도 같은 이유로 자기 주소로 덮는다.
   */
  alternates: {},
  openGraph: { url: absoluteUrl('/contact'), title: 'Contact' },
};

export default function ContactLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return children;
}
