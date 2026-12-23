import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  assertSafeWebhookUrl,
  decryptSecret,
  dispatchSignedWebhook,
  formatWebhookBody,
  generateWebhookSecret,
  type WebhookEventEnvelopeInput,
  type WebhookPayloadMode,
} from '@/lib/crypto-vault';
import {
  buildTenantHeaders,
  createAuthErrorResponse,
  getSupabaseAdmin,
  logTenantApiUsage,
  resolveTenantContext,
} from '@/lib/tenant-auth';
import { isSyncEventWithinTenantScope } from '@/lib/client-accounts';
import { getRestrictedCorsHeaders } from '@/lib/security-guard';

export const dynamic = 'force-dynamic';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_REPLAY_PER_CALL = 25;
const MAX_REPLAY_WALL_MS = 15_000;

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: getRestrictedCorsHeaders(req) });
}

/**
 * POST /api/v1/webhooks/:id/replay
 * Replays failed/dead-lettered attempts OR sync_events after `after_cursor`
 * (strictly capped at 25 events per call to stay safely inside serverless timeouts).
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const startedAt = Date.now();
  const cors = getRestrictedCorsHeaders(req);
  const auth = await resolveTenantContext(req);
  if (!auth.ok) return createAuthErrorResponse(auth, cors);

  const { tenant } = auth;
  if (!tenant.authenticated || tenant.isSandbox) {
    return NextResponse.json(
      {
        status: 'error',
        error: 'Webhook replay requires a live client API key. Sandbox keys are read-only.',
      },
      { status: 403, headers: buildTenantHeaders(tenant, 'sandbox_catalog', cors) },
    );
  }

  const { id } = await context.params;
  if (!UUID_REGEX.test(id || '')) {
    return NextResponse.json(
      { status: 'error', error: 'Webhook ID must be a valid UUID.' },
      { status: 400, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
    );
  }

  const admin = getSupabaseAdmin();
  if (!admin) {
    return NextResponse.json(
      { status: 'error', error: 'Database storage is unavailable right now. Retry shortly.' },
      { status: 503, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
    );
  }

  let body: Record<string, unknown> = {};
  try {
    const rawText = await req.text();
    if (rawText.trim()) {
      body = JSON.parse(rawText) as Record<string, unknown>;
    }
  } catch {
    return NextResponse.json(
      { status: 'error', error: 'Send a valid JSON request body.' },
      { status: 400, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
    );
  }

  const { data: dest, error: destErr } = await admin
    .from('delivery_destinations')
    .select(
      'id, tenant_id, name, target_url, payload_mode, event_types, signing_secret_encrypted, custom_headers_encrypted, config, last_delivered_cursor',
    )
    .eq('id', id)
    .eq('tenant_id', tenant.tenantId)
    .maybeSingle();

  if (destErr || !dest) {
    return NextResponse.json(
      { status: 'error', error: 'Webhook destination not found in this workspace.' },
      { status: 404, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
    );
  }

  if (!dest.target_url) {
    return NextResponse.json(
      { status: 'error', error: 'This destination does not have a target_url configured.' },
      { status: 400, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
    );
  }

  // Re-verify SSRF safety before making any outbound requests
  try {
    await assertSafeWebhookUrl(String(dest.target_url));
  } catch (err: unknown) {
    return NextResponse.json(
      {
        status: 'error',
        error: err instanceof Error ? err.message : 'Webhook target_url failed security checks.',
      },
      { status: 400, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
    );
  }

  const limit = Math.max(
    1,
    Math.min(
      MAX_REPLAY_PER_CALL,
      Number.isFinite(Number(body.limit)) ? Math.floor(Number(body.limit)) : MAX_REPLAY_PER_CALL,
    ),
  );

  const eventsToReplay: WebhookEventEnvelopeInput[] = [];
  let replayMode: 'after_cursor' | 'failed_attempts' = 'failed_attempts';
  // Maps event cursor_id -> original failed delivery_attempts row IDs so we resolve them ONLY when all batch cursors succeed
  const originalAttemptIdsByCursor = new Map<number, string[]>();
  const pendingCursorsByAttemptId = new Map<string, Set<number>>();
  const failedAttemptIds = new Set<string>();

  if (body.after_cursor !== undefined && body.after_cursor !== null) {
    replayMode = 'after_cursor';
    const afterCursor = Number(body.after_cursor);
    if (!Number.isFinite(afterCursor) || afterCursor < 0) {
      return NextResponse.json(
        { status: 'error', error: 'after_cursor must be a non-negative integer.' },
        { status: 400, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
      );
    }

    let eq = admin
      .from('sync_events')
      .select(
        'cursor_id, event_id, run_id, external_account_id, event_type, idempotency_key, payload, changed_fields, created_at',
      )
      .eq('tenant_id', tenant.tenantId)
      .gt('cursor_id', Math.floor(afterCursor))
      .order('cursor_id', { ascending: true })
      .limit(limit);

    if (Array.isArray(dest.event_types) && dest.event_types.length > 0) {
      eq = eq.in('event_type', dest.event_types);
    }

    const { data: evRows, error: evErr } = await eq;
    if (evErr) {
      return NextResponse.json(
        { status: 'error', error: 'We could not load sync events for replay.' },
        { status: 500, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
      );
    }

    for (const row of evRows || []) {
      const evPayload = (row.payload as Record<string, unknown>) || {};
      if (!isSyncEventWithinTenantScope(tenant, evPayload)) continue;
      eventsToReplay.push({
        event_id: String(row.event_id),
        event_type: String(row.event_type),
        created_at: String(row.created_at),
        tenant_id: tenant.tenantId,
        cursor_id: Number(row.cursor_id),
        run_id: row.run_id ? String(row.run_id) : null,
        idempotency_key: String(row.idempotency_key),
        payload: evPayload,
        changed_fields: (row.changed_fields as Record<string, unknown>) || {},
      });
    }
  } else {
    // Replay dead-lettered / retrying / specified attempt IDs
    const attemptIds = Array.isArray(body.attempt_ids)
      ? body.attempt_ids
          .map((item) => String(item).trim())
          .filter((item) => UUID_REGEX.test(item))
          .slice(0, MAX_REPLAY_PER_CALL)
      : null;

    const buildAttemptsQuery = (selectCols: string) => {
      let aq = admin
        .from('delivery_attempts')
        .select(selectCols)
        .eq('tenant_id', tenant.tenantId)
        .eq('destination_id', id)
        .not('event_cursor_id', 'is', null)
        .order('created_at', { ascending: true })
        .limit(limit);

      if (attemptIds && attemptIds.length > 0) {
        aq = aq.in('id', attemptIds);
      } else {
        const statusFilter =
          typeof body.status === 'string' &&
          ['dead_lettered', 'retrying', 'pending'].includes(body.status.trim())
            ? body.status.trim()
            : 'dead_lettered';
        aq = aq.eq('status', statusFilter);
      }
      return aq;
    };

    let { data: failedAttempts, error: failErr } = await buildAttemptsQuery(
      'id, event_cursor_id, batch_cursor_ids, run_id, idempotency_key',
    );
    if (failErr && (failErr.code === '42703' || String(failErr.message || '').includes('batch_cursor_ids'))) {
      const legacy = await buildAttemptsQuery('id, event_cursor_id, run_id, idempotency_key');
      failedAttempts = legacy.data;
      failErr = legacy.error;
    }
    if (failErr) {
      return NextResponse.json(
        { status: 'error', error: 'We could not load failed attempts for replay.' },
        { status: 500, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
      );
    }

    const cursorIdsSet = new Set<number>();
    for (const rawAttempt of (failedAttempts || []) as unknown as Array<Record<string, unknown>>) {
      const attemptId = String(rawAttempt.id || '');
      if (!attemptId) continue;
      const batchList = Array.isArray(rawAttempt.batch_cursor_ids)
        ? rawAttempt.batch_cursor_ids
            .map((n) => Number(n))
            .filter((n) => Number.isFinite(n) && n > 0)
        : [];
      const fallbackCid = Number(rawAttempt.event_cursor_id);
      const attemptCursors =
        batchList.length > 0
          ? batchList
          : Number.isFinite(fallbackCid) && fallbackCid > 0
            ? [fallbackCid]
            : [];

      if (attemptCursors.length === 0) continue;
      const cursorSet = pendingCursorsByAttemptId.get(attemptId) || new Set<number>();
      for (const cid of attemptCursors) {
        cursorIdsSet.add(cid);
        cursorSet.add(cid);
        const list = originalAttemptIdsByCursor.get(cid) || [];
        list.push(attemptId);
        originalAttemptIdsByCursor.set(cid, list);
      }
      pendingCursorsByAttemptId.set(attemptId, cursorSet);
    }
    const cursorIds = Array.from(cursorIdsSet).sort((a, b) => a - b);

    if (cursorIds.length > 0) {
      const { data: evRows } = await admin
        .from('sync_events')
        .select(
          'cursor_id, event_id, run_id, external_account_id, event_type, idempotency_key, payload, changed_fields, created_at',
        )
        .eq('tenant_id', tenant.tenantId)
        .in('cursor_id', cursorIds)
        .order('cursor_id', { ascending: true });

      for (const row of evRows || []) {
        const evPayload = (row.payload as Record<string, unknown>) || {};
        if (!isSyncEventWithinTenantScope(tenant, evPayload)) continue;
        eventsToReplay.push({
          event_id: String(row.event_id),
          event_type: String(row.event_type),
          created_at: String(row.created_at),
          tenant_id: tenant.tenantId,
          cursor_id: Number(row.cursor_id),
          run_id: row.run_id ? String(row.run_id) : null,
          idempotency_key: String(row.idempotency_key),
          payload: evPayload,
          changed_fields: (row.changed_fields as Record<string, unknown>) || {},
        });
      }
    }
  }

  if (eventsToReplay.length === 0) {
    return NextResponse.json(
      {
        status: 'ok',
        destination_id: id,
        replay_mode: replayMode,
        replayed_count: 0,
        succeeded_count: 0,
        failed_count: 0,
        last_replayed_cursor: null,
        results: [],
      },
      { status: 200, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
    );
  }

  let signingSecret = generateWebhookSecret();
  if (dest.signing_secret_encrypted) {
    try {
      signingSecret = decryptSecret(String(dest.signing_secret_encrypted));
    } catch {
      return NextResponse.json(
        { status: 'error', error: 'Stored signing secret could not be decrypted. Rotate the secret and retry.' },
        { status: 500, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
      );
    }
  }

  let customHeaders: Record<string, string> = {};
  if (dest.custom_headers_encrypted) {
    try {
      customHeaders = JSON.parse(decryptSecret(String(dest.custom_headers_encrypted))) as Record<
        string,
        string
      >;
    } catch {
      customHeaders = {};
    }
  }

  const payloadMode = (dest.payload_mode || 'flat_record') as WebhookPayloadMode;
  const destConfig = (dest.config as Record<string, unknown>) || {};
  const destWhiteLabel =
    destConfig.white_label && typeof destConfig.white_label === 'object'
      ? (destConfig.white_label as Record<string, unknown>)
      : {};
  const headerPrefix =
    (typeof destWhiteLabel.header_prefix === 'string' ? destWhiteLabel.header_prefix : null) ||
    tenant.whiteLabelConfig?.header_prefix ||
    'X-SalesAutonomy';
  const sourceTag =
    (typeof destWhiteLabel.source_tag === 'string' ? destWhiteLabel.source_tag : null) ||
    tenant.whiteLabelConfig?.source_tag ||
    'salesautonomy';

  const results: Array<{
    cursor_id: number | null;
    event_id: string;
    delivered: boolean;
    http_status: number | null;
    error_message: string | null;
  }> = [];
  const attemptLogs: Array<Record<string, unknown>> = [];
  const resolvedOriginalAttemptIds = new Set<string>();
  let succeededCount = 0;
  let failedCount = 0;
  // Advance cursor contiguously only — never skip over an earlier failed event in the batch
  let contiguousSucceededCursor = Number(dest.last_delivered_cursor || 0);
  let encounteredFailureInOrder = false;

  const markCursorResult = (cursorId: number | null | undefined, delivered: boolean) => {
    if (delivered) {
      if (typeof cursorId === 'number') {
        if (!encounteredFailureInOrder && cursorId > contiguousSucceededCursor) {
          contiguousSucceededCursor = cursorId;
        }
        const origIds = originalAttemptIdsByCursor.get(cursorId) || [];
        for (const origId of origIds) {
          const pending = pendingCursorsByAttemptId.get(origId);
          if (pending) {
            pending.delete(cursorId);
            if (pending.size === 0 && !failedAttemptIds.has(origId)) {
              resolvedOriginalAttemptIds.add(origId);
            }
          } else if (!failedAttemptIds.has(origId)) {
            resolvedOriginalAttemptIds.add(origId);
          }
        }
      }
    } else {
      encounteredFailureInOrder = true;
      if (typeof cursorId === 'number') {
        const origIds = originalAttemptIdsByCursor.get(cursorId) || [];
        for (const origId of origIds) {
          failedAttemptIds.add(origId);
          resolvedOriginalAttemptIds.delete(origId);
        }
      }
    }
  };

  if (payloadMode === 'envelope_batch') {
    const batchBody = formatWebhookBody('envelope_batch', eventsToReplay, {
      tenantId: tenant.tenantId,
      sourceTag,
    });
    const batchEventId = String(batchBody.batch_id || crypto.randomUUID());
    const lastEv = eventsToReplay[eventsToReplay.length - 1];
    let dispatchRes: Awaited<ReturnType<typeof dispatchSignedWebhook>>;
    try {
      dispatchRes = await dispatchSignedWebhook({
        targetUrl: String(dest.target_url),
        body: batchBody,
        signingSecret,
        eventType: 'sync.replay_batch',
        eventId: batchEventId,
        idempotencyKey: `replay_batch_${lastEv?.cursor_id ?? Date.now()}_${Date.now()}`,
        headerPrefix,
        customHeaders,
        timeoutMs: 6000,
      });
    } catch {
      dispatchRes = {
        delivered: false,
        httpStatus: null,
        responseExcerpt: null,
        errorMessage: 'Webhook target failed security verification during replay.',
      };
    }

    const deliveredAt = dispatchRes.delivered ? new Date().toISOString() : null;
    for (const ev of eventsToReplay) {
      if (dispatchRes.delivered) {
        succeededCount += 1;
      } else {
        failedCount += 1;
      }
      markCursorResult(ev.cursor_id, dispatchRes.delivered);

      results.push({
        cursor_id: ev.cursor_id ?? null,
        event_id: ev.event_id,
        delivered: dispatchRes.delivered,
        http_status: dispatchRes.httpStatus,
        error_message: dispatchRes.errorMessage,
      });

      attemptLogs.push({
        tenant_id: tenant.tenantId,
        destination_id: dest.id,
        run_id: ev.run_id ?? null,
        event_cursor_id: ev.cursor_id ?? null,
        idempotency_key: `replay_${ev.idempotency_key}_${Date.now()}`,
        status: dispatchRes.delivered ? 'succeeded' : 'dead_lettered',
        attempt_count: 1,
        max_attempts: 1,
        http_status: dispatchRes.httpStatus,
        response_excerpt: dispatchRes.responseExcerpt,
        error_message: dispatchRes.errorMessage,
        delivered_at: deliveredAt,
      });
    }
  } else {
    for (const ev of eventsToReplay) {
      if (Date.now() - startedAt > MAX_REPLAY_WALL_MS) {
        failedCount += 1;
        markCursorResult(ev.cursor_id, false);
        results.push({
          cursor_id: ev.cursor_id ?? null,
          event_id: ev.event_id,
          delivered: false,
          http_status: null,
          error_message: 'Replay time budget reached. Call replay again with the last cursor.',
        });
        continue;
      }

      const singleBody = formatWebhookBody(payloadMode, [ev], {
        tenantId: tenant.tenantId,
        sourceTag,
      });
      let dispatchRes: Awaited<ReturnType<typeof dispatchSignedWebhook>>;
      try {
        dispatchRes = await dispatchSignedWebhook({
          targetUrl: String(dest.target_url),
          body: singleBody,
          signingSecret,
          eventType: ev.event_type,
          eventId: ev.event_id,
          idempotencyKey: ev.idempotency_key,
          headerPrefix,
          customHeaders,
          timeoutMs: 5000,
        });
      } catch {
        dispatchRes = {
          delivered: false,
          httpStatus: null,
          responseExcerpt: null,
          errorMessage: 'Webhook target failed security verification during replay.',
        };
      }

      const deliveredAt = dispatchRes.delivered ? new Date().toISOString() : null;
      if (dispatchRes.delivered) {
        succeededCount += 1;
      } else {
        failedCount += 1;
      }
      markCursorResult(ev.cursor_id, dispatchRes.delivered);

      results.push({
        cursor_id: ev.cursor_id ?? null,
        event_id: ev.event_id,
        delivered: dispatchRes.delivered,
        http_status: dispatchRes.httpStatus,
        error_message: dispatchRes.errorMessage,
      });

      attemptLogs.push({
        tenant_id: tenant.tenantId,
        destination_id: dest.id,
        run_id: ev.run_id ?? null,
        event_cursor_id: ev.cursor_id ?? null,
        idempotency_key: `replay_${ev.idempotency_key}_${Date.now()}`,
        status: dispatchRes.delivered ? 'succeeded' : 'dead_lettered',
        attempt_count: 1,
        max_attempts: 1,
        http_status: dispatchRes.httpStatus,
        response_excerpt: dispatchRes.responseExcerpt,
        error_message: dispatchRes.errorMessage,
        delivered_at: deliveredAt,
      });
    }
  }

  try {
    if (attemptLogs.length > 0) {
      await admin.from('delivery_attempts').insert(attemptLogs);
    }

    // Mark replayed dead-lettered attempts as succeeded so subsequent replays never loop forever
    if (resolvedOriginalAttemptIds.size > 0) {
      await admin
        .from('delivery_attempts')
        .update({
          status: 'succeeded',
          delivered_at: new Date().toISOString(),
          error_message: null,
        })
        .in('id', Array.from(resolvedOriginalAttemptIds))
        .eq('tenant_id', tenant.tenantId)
        .eq('destination_id', dest.id);
    }

    await admin
      .from('delivery_destinations')
      .update({
        last_delivered_cursor: contiguousSucceededCursor,
        last_status:
          failedCount === 0
            ? 'replay_succeeded'
            : succeededCount > 0
              ? 'replay_partial'
              : 'replay_failed',
        ...(succeededCount > 0 ? { last_delivered_at: new Date().toISOString() } : {}),
        updated_at: new Date().toISOString(),
      })
      .eq('id', dest.id)
      .eq('tenant_id', tenant.tenantId);
  } catch {
    // Non-fatal attempt ledger failure
  }

  const lastCursor = eventsToReplay[eventsToReplay.length - 1]?.cursor_id ?? null;

  void logTenantApiUsage({
    tenant,
    endpoint: `/api/v1/webhooks/${id}/replay`,
    method: 'POST',
    statusCode: 200,
    responseMs: Date.now() - startedAt,
    metadata: {
      replay_mode: replayMode,
      replayed: eventsToReplay.length,
      succeeded: succeededCount,
      failed: failedCount,
    },
  });

  return NextResponse.json(
    {
      status: failedCount === 0 ? 'ok' : succeededCount > 0 ? 'partial' : 'failed',
      api_version: '2026.12-v1',
      destination_id: id,
      replay_mode: replayMode,
      replayed_count: eventsToReplay.length,
      succeeded_count: succeededCount,
      failed_count: failedCount,
      last_replayed_cursor: lastCursor,
      results,
    },
    { status: 200, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
  );
}
