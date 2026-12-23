import type { Metadata } from "next";
import { TrafficRadarDashboard } from "@/components/TrafficRadarDashboard";

export const metadata: Metadata = {
  title: "Traffic Radar | Private Founder View",
  description: "First-party visitor telemetry and quiz funnel analytics for salesautonomy.com.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function TrafficRadarPage() {
  return <TrafficRadarDashboard />;
}
