import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { verifyQuizToken } from "@/lib/quiz-token";
import { QualifiedBookingView } from "@/components/QualifiedBookingView";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Book Your 25-Minute Working Session",
  description: "Pick a time inside the next 72 hours for your Acquisition Working Session.",
  robots: { index: false, follow: false },
};

const DEFAULT_CALCOM_URL = "https://cal.com/salesautonomy/working-session";

export default async function QualifiedBookPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  const verified = verifyQuizToken(token);

  // Strict split-pixel protection: never render qualified booking view without a signed qualified token
  if (!verified || !verified.qualified || !token) {
    redirect("/start");
  }

  const calcomBaseUrl =
    process.env.NEXT_PUBLIC_CALCOM_BOOKING_URL?.trim() || DEFAULT_CALCOM_URL;

  return (
    <QualifiedBookingView
      token={token}
      rid={verified.rid}
      name={verified.name}
      email={verified.email}
      website={verified.website}
      model={verified.model}
      leak={verified.leak}
      revenueBand={verified.revenueBand}
      recommendedOffer={verified.recommendedOffer}
      calcomBaseUrl={calcomBaseUrl}
    />
  );
}
