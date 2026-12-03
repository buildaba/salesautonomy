import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  getSupabaseAdmin,
  hashApiKey,
  resolvePublicOrigin,
} from '@/lib/tenant-auth';
import {
  checkDistributedRateLimit,
  getRestrictedCorsHeaders,
  getTrustedClientIp,
  shortSha256,
  verifyTurnstileRequest,
} from '@/lib/security-guard';

export const dynamic = 'force-dynamic';

const SANDBOX_MONTHLY_LIMIT = 50;
const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const MAX_KEYS_PER_IP = 3;
const MAX_KEYS_PER_EMAIL = 2;

const SandboxKeyRequestSchema = z.object({
  email: z
    .string({ error: 'Enter a valid email address to generate your sandbox key.' })
    .trim()
    .email('Enter a valid email address to generate your sandbox key.')
    .max(200),
  company_name: z.string().trim().max(160).optional(),
  companyName: z.string().trim().max(160).optional(),
  use_case: z.string().trim().max(500).optional(),
  useCase: z.string().trim().max(500).optional(),
});

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: getRestrictedCorsHeaders(req) });
}

function getClientIp(req: NextRequest): string {
  return getTrustedClientIp(req);
}

async function checkRateLimit(
  namespace: string,
  key: string,
  limit: number,
  nowMs = Date.now(),
): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const res = await checkDistributedRateLimit({
    key: `${namespace}:${key}`,
    limit,
    windowMs: RATE_LIMIT_WINDOW_MS,
    nowMs,
  });
  return { allowed: res.allowed, retryAfterSeconds: res.retryAfterSeconds };
}

function deriveCompanyLabel(email: string, companyName?: string): string {
  if (companyName && companyName.trim()) {
    return companyName.trim().slice(0, 160);
  }
  const domain = email.split('@')[1] || '';
  const freeDomains = new Set([
    'gmail.com',
    'yahoo.com',
    'outlook.com',
    'hotmail.com',
    'icloud.com',
    'proton.me',
    'protonmail.com',
  ]);
  if (domain && !freeDomains.has(domain.toLowerCase())) {
    return domain.toLowerCase();
  }
  const local = email.split('@')[0] || 'Developer';
  return `${local} Sandbox`;
}

function buildSnippets(origin: string, apiKey: string) {
  return {
    curl_enrich: `curl -s -X POST "${origin}/api/v1/accounts/enrich" \\\n  -H "Content-Type: application/json" \\\n  -H "x-api-key: ${apiKey}" \\\n  -d '{"domain":"gdbiw.com"}'`,
    clay_endpoint: `${origin}/api/v1/accounts/enrich`,
    usage_endpoint: `${origin}/api/v1/usage`,
    mcp_endpoint: `${origin}/api/mcp`,
  };
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function sendResendSandboxAlert(payload: {
  email: string;
  companyLabel: string;
  useCase: string | null;
  keyPrefix: string;
  tenantId: string;
}): Promise<void> {
  const resendKey = process.env.RESEND_API_KEY;
  if (!resendKey) return;

  const toEmail = process.env.FOUNDER_ALERT_EMAIL || 'ops@salesautonomy.com';
  const fromEmail =
    process.env.RESEND_FROM_EMAIL || 'Sales Autonomy <alerts@salesautonomy.com>';

  try {
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(4000),
      body: JSON.stringify({
        from: fromEmail,
        to: [toEmail],
        reply_to: payload.email,
        subject: `[Sandbox Key Issued] ${payload.companyLabel}`,
        html: `
          <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 560px; color: #141413; line-height: 1.55;">
            <p style="font-size: 12px; color: #2e6f40; font-weight: 600; margin: 0 0 8px;">NEW SELF-SERVE SANDBOX KEY</p>
            <h2 style="margin: 0 0 14px; font-size: 20px;">${escapeHtml(payload.companyLabel)}</h2>
            <p style="margin: 0 0 6px; font-size: 14px;"><strong>Email:</strong> ${escapeHtml(payload.email)}</p>
            <p style="margin: 0 0 6px; font-size: 14px;"><strong>Key Prefix:</strong> <code>${escapeHtml(payload.keyPrefix)}</code></p>
            <p style="margin: 0 0 6px; font-size: 14px;"><strong>Tenant ID:</strong> <code>${escapeHtml(payload.tenantId)}</code></p>
            ${payload.useCase ? `<p style="margin: 0 0 6px; font-size: 14px;"><strong>Use Case:</strong> ${escapeHtml(payload.useCase)}</p>` : ''}
          </div>
        `,
      }),
    });
  } catch {
    // Non-blocking alert failure
  }
}

export async function POST(req: NextRequest) {
  const corsHeaders = getRestrictedCorsHeaders(req);
  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json(
      {
        status: 'error',
        error: 'Send a valid JSON body with your email address.',
      },
      { status: 400, headers: corsHeaders },
    );
  }

  const parsed = SandboxKeyRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    const message =
      parsed.error.issues[0]?.message ||
      'Enter a valid email address to generate your sandbox key.';
    return NextResponse.json(
      { status: 'error', error: message },
      { status: 400, headers: corsHeaders },
    );
  }

  const normalizedEmail = parsed.data.email.toLowerCase();
  const companyName = parsed.data.company_name || parsed.data.companyName || '';
  const useCase = parsed.data.use_case || parsed.data.useCase || null;
  const companyLabel = deriveCompanyLabel(normalizedEmail, companyName);
  const origin = resolvePublicOrigin(req);

  // Shared Supabase distributed rate limiting per trusted client IP and per normalized email
  const clientIp = getClientIp(req);
  const ipLimit = await checkRateLimit('sandbox_key_ip', clientIp, MAX_KEYS_PER_IP);
  if (!ipLimit.allowed) {
    return NextResponse.json(
      {
        status: 'error',
        error: 'Too many sandbox key requests from this network. Wait before trying again.',
        retry_after_seconds: ipLimit.retryAfterSeconds,
      },
      {
        status: 429,
        headers: getRestrictedCorsHeaders(req, {
          'Retry-After': String(ipLimit.retryAfterSeconds),
        }),
      },
    );
  }

  const emailLimit = await checkRateLimit(
    'sandbox_key_email',
    normalizedEmail,
    MAX_KEYS_PER_EMAIL,
  );
  if (!emailLimit.allowed) {
    return NextResponse.json(
      {
        status: 'error',
        error: 'You already created sandbox keys for this email recently. Wait before trying again.',
        retry_after_seconds: emailLimit.retryAfterSeconds,
      },
      {
        status: 429,
        headers: getRestrictedCorsHeaders(req, {
          'Retry-After': String(emailLimit.retryAfterSeconds),
        }),
      },
    );
  }

  const turnstile = await verifyTurnstileRequest({
    req,
    body: rawBody as Record<string, unknown>,
    expectedAction: 'sandbox_key',
    headers: corsHeaders,
  });
  if (!turnstile.ok) return turnstile.response;

  const buildLocalPreviewResponse = () => {
    const previewKey = 'sa_sandbox_preview_local';
    return NextResponse.json(
      {
        api_key: previewKey,
        key_prefix: 'sa_sandbox_prev',
        tenant_id: 'sandbox_preview',
        tier: 'sandbox',
        monthly_limit: SANDBOX_MONTHLY_LIMIT,
        persisted: false,
        notice: 'Local preview mode active. Connect Supabase to issue persisted keys.',
        snippets: buildSnippets(origin, previewKey),
      },
      { status: 200, headers: corsHeaders },
    );
  };

  const admin = getSupabaseAdmin();
  if (!admin) {
    return buildLocalPreviewResponse();
  }

  const rawKey = `sa_sandbox_${crypto.randomBytes(16).toString('hex')}`;
  const keyHash = hashApiKey(rawKey);
  const keyPrefix = rawKey.slice(0, 15);
  const issuedAt = new Date().toISOString();

  try {
    // 1. Check for existing customer record. NEVER attach an unverified sandbox key to
    // a paying/live customer account, NEVER overwrite plan_tier, and NEVER leak internal UUIDs.
    const { data: existingCustomer, error: lookupErr } = await admin
      .from('customers')
      .select('id, plan_tier')
      .eq('email', normalizedEmail)
      .maybeSingle();

    if (lookupErr) {
      console.warn('[sandbox-keys] Customer lookup failed; falling back to local preview:', lookupErr.message);
      return buildLocalPreviewResponse();
    }

    if (existingCustomer && existingCustomer.plan_tier && existingCustomer.plan_tier !== 'sandbox') {
      return NextResponse.json(
        {
          status: 'error',
          error:
            'An active workspace already exists for this email. Use your API key on /dashboard or email support@salesautonomy.com.',
        },
        { status: 409, headers: corsHeaders },
      );
    }

    let customerId: string | null = existingCustomer?.id ? String(existingCustomer.id) : null;

    if (!customerId) {
      // Never auto-confirm unverified emails (`email_confirm: false`) to prevent auth hijack.
      const { data: createdAuth, error: authErr } = await admin.auth.admin.createUser({
        email: normalizedEmail,
        email_confirm: false,
        user_metadata: {
          full_name: companyLabel,
          company_name: companyName || null,
          source: 'salesautonomy_sandbox_key',
        },
      });

      if (authErr || !createdAuth?.user?.id) {
        return NextResponse.json(
          {
            status: 'error',
            error:
              'An account already exists for this email. Use your API key on /dashboard or email support@salesautonomy.com.',
          },
          { status: 409, headers: corsHeaders },
        );
      }

      const authUserId = createdAuth.user.id;
      const { data: insertedCustomer, error: custErr } = await admin
        .from('customers')
        .insert([
          {
            id: authUserId,
            email: normalizedEmail,
            full_name: companyLabel,
            company_name: companyName || null,
            plan_tier: 'sandbox',
            metadata: {
              source: 'salesautonomy_sandbox_key',
              use_case: useCase,
              allowed_verticals: ['ALL'],
              allowed_states: ['ALL'],
            },
          },
        ])
        .select('id')
        .single();

      if (custErr || !insertedCustomer?.id) {
        console.warn('[sandbox-keys] Customer insert failed; falling back to local preview:', custErr?.message);
        return buildLocalPreviewResponse();
      }

      customerId = String(insertedCustomer.id);
    }

    const opaqueSandboxTenant = `sandbox_${shortSha256(customerId)}`;

    // 2. Insert hashed sandbox key into production `api_keys` table
    const { error: keyErr } = await admin.from('api_keys').insert([
      {
        customer_id: customerId,
        name: `${companyLabel} (Sandbox)`,
        key_hash: keyHash,
        prefix: keyPrefix,
        scopes: {
          verticals: ['ALL'],
          states: ['ALL'],
          mcp: true,
          rest: true,
        },
        environment: 'sandbox',
        is_active: true,
        rate_limit: 40,
        daily_limit: SANDBOX_MONTHLY_LIMIT,
        monthly_limit: SANDBOX_MONTHLY_LIMIT,
        allowed_cidrs: [],
        metadata: {
          tenant_id: opaqueSandboxTenant,
          organization_name: companyLabel,
          plan_tier: 'sandbox',
          allowed_verticals: ['ALL'],
          allowed_states: ['ALL'],
          use_case: useCase,
          self_serve: true,
          issued_at: issuedAt,
        },
      },
    ]);

    if (keyErr) {
      console.warn('[sandbox-keys] api_keys insert failed; falling back to local preview:', keyErr.message);
      return buildLocalPreviewResponse();
    }

    // 3. Non-blocking developer lead capture into `leads`
    try {
      await admin.from('leads').insert([
        {
          company_name: companyLabel,
          contact_email: normalizedEmail,
          source: 'salesautonomy_sandbox_key',
          status: 'prospect',
          next_action: 'Follow up after developer tests sandbox API or n8n/Clay workflow',
          notes: [
            `Sandbox Key Prefix: ${keyPrefix}`,
            companyName ? `Company: ${companyName}` : null,
            useCase ? `Use Case: ${useCase}` : null,
          ]
            .filter(Boolean)
            .join('\n'),
          metadata: {
            key_prefix: keyPrefix,
            tenant_id: opaqueSandboxTenant,
            tier: 'sandbox',
            monthly_limit: SANDBOX_MONTHLY_LIMIT,
            use_case: useCase,
            issued_at: issuedAt,
          },
        },
      ]);
    } catch {
      // Non-blocking lead capture
    }

    // 4. Optional non-blocking Resend founder alert
    void sendResendSandboxAlert({
      email: normalizedEmail,
      companyLabel,
      useCase,
      keyPrefix,
      tenantId: opaqueSandboxTenant,
    });

    // Non-PII operational audit event (never log plaintext email)
    console.log(
      JSON.stringify({
        event: 'sandbox_key_issued',
        tenant_id: opaqueSandboxTenant,
        key_prefix: keyPrefix,
        email_sha256_prefix: shortSha256(normalizedEmail),
        persisted: true,
        issued_at: issuedAt,
      }),
    );

    return NextResponse.json(
      {
        api_key: rawKey,
        key_prefix: keyPrefix,
        tenant_id: opaqueSandboxTenant,
        tier: 'sandbox',
        monthly_limit: SANDBOX_MONTHLY_LIMIT,
        persisted: true,
        snippets: buildSnippets(origin, rawKey),
      },
      { status: 201, headers: corsHeaders },
    );
  } catch (err) {
    console.warn(
      '[sandbox-keys] Supabase unreachable; returning local preview key:',
      err instanceof Error ? err.message : String(err),
    );
    return buildLocalPreviewResponse();
  }
}
