import { describe, it, expect, vi, afterEach } from 'vitest';
import { GET } from '../route';
import { t } from '@/lib/i18n/t';

/** API 경계: 해당 없음 — 외부 호출이 없다(프롬프트 조립만 노출하는 개발용 표면). */
afterEach(() => vi.unstubAllEnvs());

describe('/api/chat/prompt — 개발 전용 표면', () => {
  it('[AC-35.6] production에서는 본문 없는 404이고, 그 밖에서는 프롬프트를 돌려준다', async () => {
    const request = () => new Request('http://localhost/api/chat/prompt?locale=ko');

    vi.stubEnv('NODE_ENV', 'production');
    const prod = await GET(request());
    expect(prod.status).toBe(404);
    expect(await prod.text()).toBe('');

    vi.stubEnv('NODE_ENV', 'development');
    const dev = await GET(request());
    expect(dev.status).toBe(200);
    expect(await dev.text()).toContain(t('ko', 'profile.name'));
  });
});
