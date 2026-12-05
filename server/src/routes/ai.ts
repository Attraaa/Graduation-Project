import { json, Router } from 'express';
import { createHash } from 'node:crypto';
import type { Auth } from '../auth.js';
import { asyncHandler, HttpError } from '../http.js';
import { parseReviewInput, type Review, type Reviewer } from '../services/aiReview.js';
import { enforce, limit, memoryRequestLimits, type RequestLimits } from '../services/requestLimits.js';

/**
 * AI 총평. 미니 PC 연결이 설정되지 않으면 503으로 알려 줍니다.
 * 만든 총평은 저장하지 않고 요청한 화면에만 돌려줍니다.
 * 계정별 시간당 제한은 없고(2026-12-05, 미니 PC의 로컬 모델이라 호출 비용이 없음) 서버 전체의 시간당 90회만 셉니다.
 */
export function createAiRouter(reviewer: Reviewer | null, auth: Auth, limits: RequestLimits = memoryRequestLimits()) {
  const router = Router();
  const active = new Map<string, Promise<Review & { summary: string; improvements: string[]; generatedAt: string }>>();
  router.use(auth.requireAuth);

  router.post('/review', json({ limit: '128kb' }), asyncHandler(async (req, res) => {
    if (!reviewer) throw new HttpError(503, '미니 PC 총평 서버가 아직 설정되지 않았어요.');
    const input = parseReviewInput(req.body);
    const userId = req.user!.userId;
    const key = JSON.stringify([userId, input]);
    const generating = active.get(key);
    if (generating) { res.json(await generating); return; }
    const promise = (async () => {
      const hash = createHash('sha256').update(key).digest('hex');
      const unique = await limits.lease(`ai:job:${hash}`, 1, 120);
      if (!unique) throw new HttpError(429, '같은 기록의 총평을 만들고 있어요. 잠시 후 다시 시도해 주세요.', 5);
      try {
        const free = await limits.lease('ai:active', 2, 120);
        if (!free) throw new HttpError(429, 'AI 총평을 만들고 있어요. 잠시 후 다시 시도해 주세요.', 5);
        try {
          const refund = await enforce(limits, [limit('ai:total', 90, 3600)], 'AI 총평 요청 한도에 도달했어요. 잠시 후 다시 시도해 주세요.');
          const review = await reviewer(input).catch(async (error: unknown) => {
            // 503 means the mini PC was busy or unreachable and wrote nothing, so the attempt does not count.
            if (error instanceof HttpError && error.status === 503) await refund().catch(() => {});
            throw error;
          });
          // Older app builds read summary, strengths and improvements.
          return {
            ...review,
            summary: review.sections[0].text,
            improvements: review.weaknesses.length ? review.weaknesses : review.goals,
            generatedAt: new Date().toISOString(),
          };
        } finally { await free().catch(() => {}); }
      } finally { await unique().catch(() => {}); }
    })();
    active.set(key, promise);
    try { res.json(await promise); } finally { active.delete(key); }
  }));

  return router;
}
