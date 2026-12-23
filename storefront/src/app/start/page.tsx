import type { Metadata } from "next";
import { AdaptiveQuizFunnel } from "@/components/AdaptiveQuizFunnel";

export const metadata: Metadata = {
  title: "60-Second Fit Check",
  description:
    "Answer five quick questions about your offer and buyer stage. Qualified B2B teams unlock a 25-minute working session inside the next 72 hours.",
};

export default function StartPage() {
  return <AdaptiveQuizFunnel />;
}
