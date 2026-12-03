import { NextResponse } from 'next/server';

/**
 * Legacy personal resume / LinkedIn parser retired under Sales Autonomy's
 * Pure Corporate / Zero Personal PII compliance standard.
 */
export async function POST() {
  return NextResponse.json(
    {
      ok: false,
      error: 'This legacy profile parser endpoint has been retired. Sales Autonomy processes pure corporate entities only.',
    },
    { status: 410 },
  );
}

export async function GET() {
  return NextResponse.json(
    {
      ok: false,
      error: 'This legacy profile parser endpoint has been retired.',
    },
    { status: 410 },
  );
}
