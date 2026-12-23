import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const BOOT_TIME_MS = Date.now();

export async function GET() {
  return NextResponse.json(
    {
      status: 'ok',
      service: 'salesautonomy-storefront',
      data_posture: 'pure_corporate_entity_only',
      uptime_seconds: Math.floor((Date.now() - BOOT_TIME_MS) / 1000),
      checked_at: new Date().toISOString(),
      trust_center: 'https://www.salesautonomy.com/trust',
      attestation_endpoint: 'https://www.salesautonomy.com/api/trust/attestation',
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'no-store, max-age=0',
      },
    },
  );
}
