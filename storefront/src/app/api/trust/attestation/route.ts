import { NextResponse } from 'next/server';
import attestation from '@/lib/trust-attestation.json';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json(attestation, {
    status: 200,
    headers: {
      'Cache-Control': 'public, max-age=300, stale-while-revalidate=600',
    },
  });
}
