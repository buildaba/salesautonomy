import type { Metadata } from "next";
import { WorkingSessionForm } from "@/components/WorkingSessionForm";

export const metadata: Metadata = {
  title: "Book a Working Session",
  description:
    "Tell us what feels stuck across inbound, target market data, outbound, or AI workflows. We will review your setup and come back with a clear 90-day plan.",
};

export default function PilotPage() {
  return <WorkingSessionForm />;
}
