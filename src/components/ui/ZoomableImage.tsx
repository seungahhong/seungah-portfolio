'use client';

import Image from 'next/image';
import { useRef, useState } from 'react';

interface ZoomableImageProps {
  src: string;
  alt: string;
  /** 썸네일 크기 — 원본 비율과 무관하게 이 칸에 맞춰 잘린다(object-cover) */
  width: number;
  height: number;
  /** 썸네일 버튼의 접근성 이름 앞부분 (예: "이미지 크게 보기") — 뒤에 alt가 붙는다 */
  openLabel: string;
  /** 확대 창 닫기 버튼 라벨 */
  closeLabel: string;
}

/**
 * 클릭(탭)하면 원본 비율 그대로 화면 가득 확대해 보여주는 이미지.
 *
 * 네이티브 `<dialog>`의 `showModal()`을 쓴다 — 포커스 가두기·Esc 닫기·배경 비활성(top layer)을
 * 브라우저가 맡으므로 데스크톱과 모바일이 같은 경로를 탄다. 확대 창 어디를 눌러도 닫히고,
 * 닫히면 브라우저가 포커스를 썸네일 버튼으로 되돌린다.
 *
 * 원본은 열 때만 렌더한다 — 상세 페이지 첫 로드에 큰 원본을 미리 받지 않기 위해서다.
 * 배경 스크롤 잠금은 `globals.css`의 `html:has(.image-lightbox[open])`가 맡는다.
 */
export default function ZoomableImage({ src, alt, width, height, openLabel, closeLabel }: ZoomableImageProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  const show = () => {
    setOpen(true);
    dialogRef.current?.showModal();
  };
  const hide = () => dialogRef.current?.close();

  return (
    <>
      <button
        type="button"
        onClick={show}
        aria-label={`${openLabel}: ${alt}`}
        aria-haspopup="dialog"
        className="relative block rounded-xl overflow-hidden border border-[var(--border)] cursor-zoom-in focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
      >
        <Image src={src} alt={alt} width={width} height={height} className="object-cover transition-transform duration-300 hover:scale-[1.03]" />
        {/* 확대 가능 표시 — 호버가 없는 모바일에서도 누를 수 있다는 단서가 되게 항상 보인다 */}
        <span
          aria-hidden="true"
          className="absolute right-1.5 bottom-1.5 flex items-center justify-center w-6 h-6 rounded-full bg-black/55 text-white"
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
          </svg>
        </span>
      </button>

      {/* 닫힌 dialog는 UA 스타일로 display:none이다 — flex는 open일 때만 건다 */}
      <dialog
        ref={dialogRef}
        aria-label={alt}
        onClose={() => setOpen(false)}
        onClick={hide}
        className="image-lightbox fixed inset-0 m-0 p-4 sm:p-8 w-full h-full max-w-none max-h-none bg-transparent cursor-zoom-out open:flex items-center justify-center backdrop:bg-black/85"
      >
        {open && (
          <Image
            src={src}
            alt={alt}
            width={1920}
            height={1920}
            sizes="100vw"
            className="w-auto h-auto max-w-full max-h-full object-contain rounded-lg shadow-2xl"
          />
        )}
        <button
          type="button"
          onClick={hide}
          aria-label={closeLabel}
          className="fixed top-3 right-3 sm:top-5 sm:right-5 flex items-center justify-center w-10 h-10 rounded-full bg-white/15 text-white hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-white"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      </dialog>
    </>
  );
}
