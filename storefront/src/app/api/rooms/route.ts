import crypto from 'crypto';
import { createClient } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { enforcePublicRateLimit } from '@/lib/security-guard';

const CreateRoomSchema = z.object({
  company_name: z.string().trim().min(1).max(200),
  prospect_name: z.string().trim().max(160).optional(),
  prospect_email: z.string().trim().email().max(200).optional(),
  prospect_title: z.string().trim().max(160).optional(),
  greeting_message: z.string().trim().max(2000).optional(),
  theme_color: z.string().trim().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  logo_url: z.string().trim().url().max(500).optional(),
  icp_type: z.string().trim().max(80).optional(),
  headcount_needed: z.number().int().min(0).max(10000).optional(),
  target_roles: z.array(z.string().trim().max(120)).max(20).optional(),
  contract_type: z.string().trim().max(80).optional(),
  estimated_value: z.number().min(0).max(100_000_000).optional(),
});

function isAuthorizedAdmin(req: NextRequest): boolean {
  const configured = process.env.SA_INTERNAL_ADMIN_TOKEN?.trim();
  if (!configured || configured.length < 16) return false;

  const authHeader = req.headers.get('authorization') || '';
  const bearer = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';
  const provided = bearer || (req.headers.get('x-admin-token') || '').trim();
  if (!provided) return false;

  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(configured, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, { auth: { persistSession: false } });
}

export async function POST(req: NextRequest) {
  const rl = await enforcePublicRateLimit(req, 'admin_rooms', 10, 15 * 60_000);
  if (!rl.ok) return rl.response;

  if (!isAuthorizedAdmin(req)) {
    return NextResponse.json(
      { success: false, error: 'Unauthorized. Valid admin token required.' },
      { status: 401 },
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid JSON body.' }, { status: 400 });
  }

  const parsed = CreateRoomSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || 'Invalid room payload.' },
      { status: 400 },
    );
  }

  const admin = getSupabaseAdmin();
  if (!admin) {
    return NextResponse.json({ success: false, error: 'Database unavailable.' }, { status: 503 });
  }

  const body = parsed.data;
  const { data, error } = await admin
    .from('discovery_rooms')
    .insert([
      {
        company_name: body.company_name,
        prospect_name: body.prospect_name,
        prospect_email: body.prospect_email,
        prospect_title: body.prospect_title,
        greeting_message: body.greeting_message,
        theme_color: body.theme_color || '#D4A853',
        logo_url: body.logo_url,
        icp_type: body.icp_type || 'growth',
        headcount_needed: body.headcount_needed,
        target_roles: body.target_roles,
        contract_type: body.contract_type || 'contract_to_hire',
        estimated_value: body.estimated_value,
      },
    ])
    .select()
    .single();

  if (error) {
    return NextResponse.json({ success: false, error: 'Could not create room.' }, { status: 400 });
  }

  return NextResponse.json({ success: true, value: data }, { status: 201 });
}

export async function GET(req: NextRequest) {
  const rl = await enforcePublicRateLimit(req, 'admin_rooms', 10, 15 * 60_000);
  if (!rl.ok) return rl.response;

  if (!isAuthorizedAdmin(req)) {
    return NextResponse.json(
      { success: false, error: 'Unauthorized. Valid admin token required.' },
      { status: 401 },
    );
  }

  const admin = getSupabaseAdmin();
  if (!admin) {
    return NextResponse.json({ success: false, error: 'Database unavailable.' }, { status: 503 });
  }

  const { data, error } = await admin
    .from('discovery_rooms')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    return NextResponse.json({ success: false, error: 'Could not list rooms.' }, { status: 500 });
  }

  return NextResponse.json({ success: true, value: data });
}
