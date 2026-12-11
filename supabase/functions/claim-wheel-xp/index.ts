import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  enforceRateLimit,
  getAuthenticatedUser,
  isTrustedOrigin,
  jsonResponse,
  preflightResponse,
  readJsonBody,
  RequestError,
} from '../_shared/request-security.ts';

interface WheelSegmentDef {
  id: string;
  type: 'extra_quota' | 'unlimited_day' | 'xp';
  amount: number;
  weight: number;
}

// EXACT original reward pool & probabilities (sum = 100) — never alter odds or amounts.
const WHEEL_SEGMENTS: WheelSegmentDef[] = [
  { id: 'quota_2', type: 'extra_quota', amount: 2, weight: 18 },
  { id: 'xp_100', type: 'xp', amount: 100, weight: 22 },
  { id: 'xp_200', type: 'xp', amount: 200, weight: 20 },
  { id: 'unlimited_1d', type: 'unlimited_day', amount: 24, weight: 10 },
  { id: 'xp_300', type: 'xp', amount: 300, weight: 14 },
  { id: 'xp_400', type: 'xp', amount: 400, weight: 10 },
  { id: 'xp_500', type: 'xp', amount: 500, weight: 6 },
];

function getIstanbulWheelInfo(now = new Date()): {
  dateStr: string;
  isMonday: boolean;
  nextDayResetIso: string;
  nextMondayResetIso: string;
} {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Istanbul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const y = Number(parts.find((p) => p.type === 'year')?.value ?? now.getUTCFullYear());
  const m = Number(parts.find((p) => p.type === 'month')?.value ?? now.getUTCMonth() + 1);
  const d = Number(parts.find((p) => p.type === 'day')?.value ?? now.getUTCDate());
  const dateStr = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

  const weekday = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Istanbul',
    weekday: 'short',
  }).format(now);
  const dowMap: Record<string, number> = {
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
    Sun: 7,
  };
  const isoDow = dowMap[weekday] ?? 1;
  const isMonday = isoDow === 1;
  const daysToMonday = isMonday ? 7 : 8 - isoDow;

  const nextDayUtc = new Date(Date.UTC(y, m - 1, d + 1, 0, 0, 0) - 3 * 60 * 60 * 1000);
  const nextMondayUtc = new Date(Date.UTC(y, m - 1, d + daysToMonday, 0, 0, 0) - 3 * 60 * 60 * 1000);

  return {
    dateStr,
    isMonday,
    nextDayResetIso: nextDayUtc.toISOString(),
    nextMondayResetIso: nextMondayUtc.toISOString(),
  };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return preflightResponse(req);
  if (!isTrustedOrigin(req)) return jsonResponse(req, { error: 'Geçersiz kaynak.' }, 403);
  if (req.method !== 'POST') return jsonResponse(req, { error: 'Yalnızca POST desteklenir.' }, 405);

  const json = (body: unknown, status = 200) => jsonResponse(req, body, status);

  try {
    const authUser = await getAuthenticatedUser(req);
    if (!authUser?.id) return json({ error: 'Oturum geçersiz.' }, 401);
    const authUserId = authUser.id;

    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );

    await enforceRateLimit(admin, `lucky_wheel:${authUserId}`, 25, 300);

    const payload = await readJsonBody<Record<string, unknown>>(req, 4_096);
    const action = typeof payload.action === 'string' ? payload.action.trim() : '';

    // ==================== ACTION: STATUS ====================
    if (action === 'status') {
      const { data: statusData, error: statusErr } = await admin.rpc('get_lucky_wheel_status', {
        _actor_user_id: authUserId,
      });
      if (!statusErr && statusData) {
        return json({ ok: true, ...(statusData as Record<string, unknown>) });
      }
      if (statusErr) {
        console.error('claim-wheel-xp status RPC error:', {
          code: statusErr.code ?? null,
          message: statusErr.message ?? 'unknown',
        });
      }

      // Graceful server-authoritative fallback (NEVER trusts client-writable user_metadata!)
      const info = getIstanbulWheelInfo(new Date());
      const { data: isAdminRaw } = await admin.rpc('is_admin', { _user_id: authUserId });
      const isAdmin = Boolean(isAdminRaw);
      const [ptsRes, evRes, profileRes] = await Promise.all([
        admin.from('user_points').select('points').eq('user_id', authUserId).maybeSingle(),
        admin
          .from('point_events')
          .select('id, amount, created_at')
          .eq('user_id', authUserId)
          .eq('reason', `monday_wheel:${info.dateStr}`)
          .limit(1)
          .maybeSingle(),
        admin
          .from('profiles')
          .select('wheel_bonus_quota, wheel_unlimited_until')
          .eq('user_id', authUserId)
          .maybeSingle(),
      ]);

      const hasSpunToday = Boolean(evRes.data);
      const segId = evRes.data?.amount ? `xp_${evRes.data.amount}` : null;
      const seg = WHEEL_SEGMENTS.find((s) => s.id === segId) || null;
      const userPoints = Number((ptsRes.data as { points?: number } | null)?.points ?? 0);
      const prof = (profileRes.data || {}) as {
        wheel_bonus_quota?: number | null;
        wheel_unlimited_until?: string | null;
      };
      const unlimitedIso =
        prof.wheel_unlimited_until && Date.parse(prof.wheel_unlimited_until) > Date.now()
          ? prof.wheel_unlimited_until
          : null;

      return json({
        ok: true,
        serverNowIso: new Date().toISOString(),
        dailyPeriod: info.dateStr,
        isMonday: info.isMonday,
        isAdminDailyMode: isAdmin,
        hasSpunToday,
        canSpinNow: (info.isMonday || isAdmin) && !hasSpunToday,
        nextResetAtIso: isAdmin ? info.nextDayResetIso : info.nextMondayResetIso,
        userPoints,
        wheelBonusQuota: Math.max(0, Number(prof.wheel_bonus_quota || 0)),
        wheelUnlimitedUntil: unlimitedIso,
        spin: seg
          ? {
              id: `legacy-${info.dateStr}`,
              transactionId: `wheel:${authUserId}:${info.dateStr}`,
              dailyPeriod: info.dateStr,
              segmentId: seg.id,
              rewardType: seg.type,
              rewardAmount: seg.amount,
              xpAwarded: seg.type === 'xp' ? seg.amount : 0,
              xpCredited: Boolean(evRes.data) || seg.type !== 'xp',
              pointsAfter: userPoints,
              quotaBonusAdded: seg.type === 'extra_quota' ? seg.amount : 0,
              unlimitedExpiresAt: seg.type === 'unlimited_day' ? unlimitedIso : null,
              createdAt: evRes.data?.created_at ?? new Date().toISOString(),
            }
          : null,
      });
    }

    // ==================== ACTION: SPIN (Server-Authoritative Atomic Spin) ====================
    if (action === 'spin') {
      const clientRequestId =
        typeof payload.clientRequestId === 'string' && payload.clientRequestId.trim()
          ? payload.clientRequestId.trim().slice(0, 120)
          : null;

      const { data: spinData, error: spinErr } = await admin.rpc('spin_lucky_wheel', {
        _client_request_id: clientRequestId,
        _actor_user_id: authUserId,
      });

      if (!spinErr && spinData) {
        return json(spinData as Record<string, unknown>);
      }

      const spinErrCode = spinErr?.code ?? null;
      const spinErrMsg = String(spinErr?.message || '');
      const isMissingSpinRpc =
        spinErrCode === 'PGRST202' ||
        spinErrMsg.includes('spin_lucky_wheel') ||
        spinErrMsg.includes('schema cache');

      if (spinErr) {
        console.error('claim-wheel-xp spin RPC error:', {
          code: spinErrCode,
          message: spinErrMsg || 'unknown',
        });
      }

      if (spinErr && !isMissingSpinRpc) {
        const isMondayRule = spinErrMsg.includes('Pazartesi');
        const isApprovalRule = spinErrMsg.includes('onaylı değil');
        if (isMondayRule) {
          return json(
            { ok: false, error: 'Şans Çarkı yalnızca Pazartesi günleri çevrilebilir.' },
            403,
          );
        }
        if (isApprovalRule) {
          return json(
            { ok: false, error: 'Hesabınız bu işlem için onaylı değil.' },
            403,
          );
        }
        return json(
          { ok: false, error: 'Çark ödülü sunucuda işlenemedi. Hakkın korunmuştur; lütfen tekrar dene.' },
          500,
        );
      }

      return json(
        {
          ok: false,
          error: 'Çark ödülü atomik sunucu işlemiyle doğrulanamadı; ödül verilmedi.',
          code: 'ATOMIC_SPIN_UNAVAILABLE',
        },
        503,
      );
    }

    // ==================== ACTION: RECONCILE (Server-Authoritative Tables Only) ====================
    if (action === 'reconcile') {
      const { data: recRes, error: recErr } = await admin.rpc('reconcile_missing_gamification_xp', {
        _apply: true,
        _only_user_id: authUserId,
      });
      if (recErr) {
        console.error('claim-wheel-xp reconciliation RPC error:', {
          code: recErr.code ?? null,
          message: recErr.message ?? 'unknown',
        });
        return json({ ok: false, error: 'Ödül kayıtları sunucuda uzlaştırılamadı.' }, 503);
      }
      const { data: ptsRow, error: pointsErr } = await admin
        .from('user_points')
        .select('points')
        .eq('user_id', authUserId)
        .maybeSingle();
      if (pointsErr) {
        console.error('claim-wheel-xp points query error:', {
          code: pointsErr.code ?? null,
          message: pointsErr.message ?? 'unknown',
        });
        return json({ ok: false, error: 'Puan bakiyesi sunucuda doğrulanamadı.' }, 503);
      }
      const totalReconciled =
        recRes && typeof recRes === 'object'
          ? Number((recRes as { total_xp_reconciled?: number }).total_xp_reconciled || 0)
          : 0;
      return json({
        ok: true,
        creditedXp: totalReconciled,
        userPoints: Number((ptsRow as { points?: number } | null)?.points ?? 0),
      });
    }

    // SECURITY: Legacy client-supplied amount/transactionId claim path permanently removed!
    return json({ error: 'Geçersiz çark işlemi.' }, 400);
  } catch (e) {
    if (e instanceof RequestError) return json({ error: e.message }, e.status);
    console.error('claim-wheel-xp unexpected error:', {
      name: e instanceof Error ? e.name : typeof e,
      message: e instanceof Error ? e.message : 'unknown',
    });
    return json({ error: 'Çark işlemi sırasında bir hata oluştu.' }, 500);
  }
});
