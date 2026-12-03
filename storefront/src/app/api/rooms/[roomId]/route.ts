import crypto from 'crypto';
import { createClient } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { enforcePublicRateLimit } from '@/lib/security-guard';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const PatchRoomSchema = z
  .object({
    company_name: z.string().trim().min(1).max(200).optional(),
    greeting_message: z.string().trim().max(2000).optional(),
    theme_color: z.string().trim().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
    status: z.string().trim().max(60).optional(),
    selected_plan: z.string().trim().max(120).optional(),
    notes: z.string().trim().max(4000).optional(),
    estimated_value: z.number().min(0).max(100_000_000).optional(),
  })
  .strict();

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

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ roomId: string }> },
) {
  const rl = await enforcePublicRateLimit(req, 'admin_rooms', 10, 15 * 60_000);
  if (!rl.ok) return rl.response;

  if (!isAuthorizedAdmin(req)) {
    return NextResponse.json(
      { success: false, error: 'Unauthorized. Valid admin token required.' },
      { status: 401 },
    );
  }

  const { roomId } = await params;
  if (!UUID_RE.test(roomId)) {
    return NextResponse.json({ success: false, error: 'Invalid room ID.' }, { status: 400 });
  }

  const admin = getSupabaseAdmin();
  if (!admin) {
    return NextResponse.json({ success: false, error: 'Database unavailable.' }, { status: 503 });
  }

  const { data, error } = await admin
    .from('discovery_rooms')
    .select('*')
    .eq('id', roomId)
    .single();

  if (error || !data) {
    return NextResponse.json({ success: false, error: 'Room not found.' }, { status: 404 });
  }

  return NextResponse.json({ success: true, value: data });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ roomId: string }> },
) {
  const rl = await enforcePublicRateLimit(req, 'admin_rooms', 10, 15 * 60_000);
  if (!rl.ok) return rl.response;

  if (!isAuthorizedAdmin(req)) {
    return NextResponse.json(
      { success: false, error: 'Unauthorized. Valid admin token required.' },
      { status: 401 },
    );
  }

  const { roomId } = await params;
  if (!UUID_RE.test(roomId)) {
    return NextResponse.json({ success: false, error: 'Invalid room ID.' }, { status: 400 });
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid JSON body.' }, { status: 400 });
  }

  const parsed = PatchRoomSchema.safeParse(rawBody);
  if (!parsed.success || Object.keys(parsed.data).length === 0) {
    return NextResponse.json(
      { success: false, error: 'Provide at least one allowed field to update.' },
      { status: 400 },
    );
  }

  const admin = getSupabaseAdmin();
  if (!admin) {
    return NextResponse.json({ success: false, error: 'Database unavailable.' }, { status: 503 });
  }

  const { error } = await admin
    .from('discovery_rooms')
    .update(parsed.data)
    .eq('id', roomId);

  if (error) {
    return NextResponse.json({ success: false, error: 'Could not update room.' }, { status: 400 });
  }

  return NextResponse.json({ success: true });
}
