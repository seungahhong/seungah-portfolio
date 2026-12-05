import dayjs from 'dayjs';
import type { ICareerDetail } from '../../types';

const today = dayjs().format('YYYY.MM');

/**
 * 경력 데이터 (표시 순서대로).
 *
 * 여기에는 언어에 의존하지 않는 값만 둔다 — slug, 기간, 이미지 경로, 링크, 기술명.
 * 회사명·요약·항목 제목·불릿·이미지 대체 텍스트는 모두
 * `src/lib/i18n/{ko,en}.json`의 `career.companies.{slug}` 아래에 있다.
 *
 * 메타의 직무명도 번역 대상이라 `valueKey`(→ `career.roles.{key}`)로 참조한다.
 * `value`에 직접 적을 수 있는 것은 기술명처럼 언어와 무관한 값뿐이다.
 *
 * 사내 식별 정보(티켓 번호·저장소명·사내 코드네임)는 담지 않는다.
 */
export const careers: ICareerDetail[] = [
  {
    slug: 'wadiz',
    legalName: 'Wadiz',
    period: `2020.11 ~ ${today}`,
    startDate: '2020-11',
    companyUrl: 'https://www.wadiz.kr',
    logo: '/wadiz_logo.png',
    techStack: [
      'React', 'TypeScript', 'Next.js 16', 'SCSS', 'Redux', 'Tanstack-query',
      'React-hook-form', 'i18next', 'MSW', 'Vite', 'pnpm', 'ESLint 9',
      'Storybook', 'Vitest', 'Playwright', 'Sentry',
      'Java', 'Spring Boot', 'Spring Cloud', 'MyBatis', 'MySQL',
      'AWS(EKS)', 'Kubernetes', 'Helm', 'Docker', 'GitHub Actions(OIDC)',
      'Claude Code', 'Qdrant', 'FastAPI',
    ],
    // 기술내용 — 개선 → AI 순으로 묶고, 각 묶음 안은 최신순(진행 중 먼저, 같으면 시작일이 늦은 순)이다.
    items: [
      {
        id: 'productivity',
        category: 'improvement',
        date: `2022.01 ~ ${today}`,
        blogSlug: '2024-11-16-vite',
        meta: [
          { labelKey: 'role', valueKey: 'frontend' },
          { labelKey: 'frontend', value: 'React, Next.js, Vite, pnpm, ESLint, Prettier, stylelint, husky, FSD, Typescript' },
        ],
      },
      {
        id: 'msw',
        category: 'improvement',
        date: `2021.11 ~ ${today}`,
        images: ['/wadiz-msw-logo1.webp', '/wadiz-msw-logo2.webp', '/wadiz-develop-playwright.png'],
        blogSlug: '2022-07-25-msw',
        links: [{ id: 'test-layering-harness', blogSlug: '2026-11-22-test-layering-harness' }],
        meta: [
          { labelKey: 'role', valueKey: 'frontend' },
          { labelKey: 'frontend', value: 'Vitest, Playwright, Cypress, Storybook, MSW, Sentry, Typescript' },
        ],
      },
      {
        id: 'fullstack-devops',
        category: 'improvement',
        date: '2024.01 ~ 2026.08',
        meta: [
          { labelKey: 'role', valueKey: 'fullstack' },
          { labelKey: 'backend', value: 'Java, Spring Boot, Spring Cloud, MyBatis, MySQL' },
          { labelKey: 'devops', value: 'AWS EKS, Kubernetes, Helm, ArgoCD, Docker, GitHub Actions(OIDC)' },
        ],
      },
      {
        id: 'performance',
        category: 'improvement',
        date: '2022.08 ~ 2025.06',
        blogSlug: '2025-02-09-git-to-mp4-convert',
        meta: [
          { labelKey: 'role', valueKey: 'frontend' },
          { labelKey: 'frontend', value: 'React, Vite, Web Performance, Core Web Vitals' },
        ],
      },
      {
        id: 'ai-code-rag',
        category: 'ai',
        date: `2026.03 ~ ${today}`,
        meta: [
          { labelKey: 'role', valueKey: 'frontendAiWorkflow' },
          { labelKey: 'frontend', value: 'Claude Code, MCP, FastMCP, Qdrant, FastAPI, Docker Compose, Figma' },
        ],
      },
      {
        id: 'ai-workflow',
        category: 'ai',
        date: `2025.05 ~ ${today}`,
        blogSlug: '2026-06-04-fe-harness',
        meta: [
          { labelKey: 'role', valueKey: 'frontendAiWorkflow' },
          { labelKey: 'frontend', value: 'Claude Code, Claude Code Action, MCP, Skills, Hooks' },
        ],
      },
    ],
    // 업무내용 — 작업 범위가 큰 순으로 6건을 골라 최신순으로 둔다.
    works: [
      { id: 'work-pricing', period: '2025.10 ~ 2026.11' },
      { id: 'work-global', period: '2025.01 ~ 2026.09' },
      { id: 'work-commerce-ops', period: '2023.01 ~ 2024.11' },
      {
        id: 'reward-option',
        period: '2022.07 ~ 2023.06',
        images: ['/wadiz-option-change-log1.png', '/wadiz-option-change-log2.png'],
        link: 'https://www.wadiz.kr/web/wboard/newsBoardDetail/8253',
        meta: [
          { labelKey: 'role', valueKey: 'frontend' },
          { labelKey: 'frontend', value: 'React, Scss, React-query, Storybook, Jest, Playwright, MSW' },
        ],
      },
      { id: 'work-preorder', period: '2021.10 ~ 2023.03' },
      {
        id: 'supporter-club',
        period: '2022.02 ~ 2022.05',
        images: ['/wadiz-supporterclub-log1.png', '/wadiz-supporterclub-log2.webp'],
        link: 'https://m.blog.naver.com/m0i0n0e/222580572002',
        meta: [
          { labelKey: 'role', valueKey: 'frontend' },
          { labelKey: 'frontend', value: 'React, Scss, React-query, React-hook-form, Storybook, Jest, MSW' },
        ],
      },
    ],
  },
  {
    slug: 'hancom',
    legalName: 'Hancom',
    period: '2016.12 ~ 2020.11',
    startDate: '2016-12',
    endDate: '2020-11',
    companyUrl: 'https://www.hancom.com',
    logo: '/hancom_logo.png',
    techStack: ['HTML', 'CSS', 'JavaScript', 'Canvas', 'Markdown'],
    items: [
      {
        id: 'webhwp-drafter',
        date: '2016.12 ~ 2020.11',
        images: ['/hancom_webhwpctrl_logo.png'],
        meta: [
          { labelKey: 'role', valueKey: 'frontend' },
          { labelKey: 'frontend', value: 'HTML, CSS, Javascript, Markdown' },
        ],
      },
      {
        id: 'webhwp',
        date: '2016.12 ~ 2020.11',
        images: ['/hancom_webhwp_logo.png'],
        meta: [
          { labelKey: 'role', valueKey: 'frontend' },
          { labelKey: 'frontend', value: 'HTML, CSS, Javascript, Canvas' },
        ],
      },
    ],
  },
  {
    slug: 'osstem',
    legalName: 'Osstem Implant',
    period: '2013.04 ~ 2016.12',
    startDate: '2013-04',
    endDate: '2016-12',
    companyUrl: 'https://www.osstem.com',
    logo: '/osstem_logo.png',
    techStack: ['C#', 'WPF', 'C', 'C++', 'MFC'],
    items: [
      {
        id: 'global-dental',
        date: '2015.09 ~ 2016.12',
        images: ['/osstem_elecchart_logo.png'],
        meta: [
          { labelKey: 'role', valueKey: 'medicalWindows' },
          { labelKey: 'windows', value: 'C#, WPF' },
        ],
      },
      {
        id: 'domestic-dental',
        date: '2013.04 ~ 2016.12',
        images: ['/osstem_oldinsurechart_logo.png'],
        meta: [
          { labelKey: 'role', valueKey: 'medicalWindows' },
          { labelKey: 'windows', value: 'C/C++, MFC' },
        ],
      },
    ],
  },
  {
    slug: 'bluebird',
    legalName: 'Bluebird Soft',
    period: '2010.06 ~ 2012.05',
    startDate: '2010-06',
    endDate: '2012-05',
    logo: '/bluebird_logo.png',
    techStack: ['C', 'C++', 'Win32 API', 'MFC'],
    items: [
      {
        id: 'modem-device',
        date: '2010.08 ~ 2012.05',
        images: ['/bluebird_modemdevelop_logo.png'],
        meta: [
          { labelKey: 'role', valueKey: 'embedded' },
          { labelKey: 'windows', value: 'C, C++, API, MFC' },
        ],
      },
      {
        id: 'wince-device',
        date: '2010.06 ~ 2012.05',
        images: ['/bluebird_windowsce_device_logo.png'],
        meta: [
          { labelKey: 'role', valueKey: 'embedded' },
          { labelKey: 'windows', value: 'C, C++, API, MFC' },
        ],
      },
    ],
  },
];

/** 정적 경로 생성 및 사이트맵에서 사용하는 경력 slug 목록 */
export const careerSlugs = careers.map((career) => career.slug);

export function getCareerDetail(slug: string): ICareerDetail | undefined {
  return careers.find((career) => career.slug === slug);
}
