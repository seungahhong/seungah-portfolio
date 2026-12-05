import type { Metadata } from 'next';
import Link from 'next/link';
import './globals.css';
import { t } from '@/lib/i18n/t';
import { SITE_URL } from '@/lib/seo/config';

/**
 * 전역 404 — 어떤 라우트에도 매칭되지 않는 주소.
 *
 * 루트 레이아웃이 `(ko)`·`(en)` 둘이라 매칭 실패 URL에는 적용할 레이아웃이 없다. 이 파일이 없으면 Next가
 * `<html lang>`도 `metadataBase`도 없는 기본 404를 내보내, og:image가 `http://localhost:3000`을 가리키고
 * 빌드마다 metadataBase 경고가 났다. Next 문서가 "루트 레이아웃이 여럿인 앱"에 권하는 방식이 이 파일이다
 * (`next.config.ts`의 `experimental.globalNotFound`).
 *
 * 레이아웃을 거치지 않으므로 전역 CSS를 직접 import하고, 완전한 HTML 문서를 반환해야 한다.
 * 어느 언어 주소에서 왔는지 알 수 없으므로 기본 로케일(한국어)로 그리고 두 언어의 홈 링크를 함께 둔다 —
 * 깨진 링크를 따라온 크롤러도 사이트 안으로 되돌아갈 경로를 갖는다.
 * 없는 `/career/[slug]`도 여기로 온다 — `dynamicParams = false`라 생성되지 않은 slug는 매칭 실패로 취급된다(실측).
 */
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: `${t('ko', 'notFound.title')} | ${t('en', 'notFound.title')}`,
  // robots는 적지 않는다 — Next가 404 응답에 `noindex`를 직접 넣으므로 적으면 메타가 두 번 나간다.
};

export default function GlobalNotFound() {
  return (
    <html lang="ko">
      <body
        className="antialiased"
        style={{ background: 'var(--background)', color: 'var(--foreground)' }}
      >
        <main className="min-h-screen flex flex-col items-center justify-center gap-6 px-6 text-center">
          <p className="text-sm font-semibold tracking-widest text-[var(--text-muted)]">404</p>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">{t('ko', 'notFound.title')}</h1>
          <p className="text-[var(--text-muted)]">{t('ko', 'notFound.description')}</p>
          <p lang="en" className="text-sm text-[var(--text-muted)]">
            {t('en', 'notFound.title')} — {t('en', 'notFound.description')}
          </p>
          <nav className="flex flex-wrap justify-center gap-3">
            <Link
              href="/"
              className="px-4 py-2 rounded-full text-sm font-medium bg-[var(--surface-secondary)] hover:text-[var(--accent)]"
            >
              {t('ko', 'notFound.home')}
            </Link>
            <Link
              href="/en"
              hrefLang="en"
              lang="en"
              className="px-4 py-2 rounded-full text-sm font-medium bg-[var(--surface-secondary)] hover:text-[var(--accent)]"
            >
              {t('en', 'notFound.home')}
            </Link>
          </nav>
        </main>
      </body>
    </html>
  );
}
