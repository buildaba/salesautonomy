import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt =
  "Sales Autonomy — Custom Vertical Account Databases";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          background: "#faf9f5",
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px 84px",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "16px",
            fontSize: "28px",
            fontWeight: 600,
            color: "#141413",
            letterSpacing: "-0.02em",
          }}
        >
          <svg width="42" height="42" viewBox="0 0 100 100" fill="none">
            <path
              fill="#141413"
              d="M22 10 C38 27 57 41 78 51 C76.5 55 75.5 58 75 61 C51 52 31 35 22 10 Z"
            />
            <path
              fill="#141413"
              d="M19 29 C35 45 54 57 75 65 C75.5 68.5 76.5 71.5 77.5 74.5 C51 69 28 53 19 29 Z"
            />
            <path
              fill="#141413"
              d="M27 50 C43 64 59 73 79 78 C80.5 81 82 83.5 83.5 86 C56 84 36 71 27 50 Z"
            />
            <path
              fill="#141413"
              d="M44 72 C57 81 70 86.5 85 89.5 C86.8 91.8 88.5 93.8 90 95.5 C69 94.5 53 86 44 72 Z"
            />
          </svg>
          <span>salesautonomy.com</span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          <div
            style={{
              fontSize: "66px",
              lineHeight: 1.08,
              color: "#141413",
              fontWeight: 600,
              letterSpacing: "-0.03em",
              maxWidth: "980px",
            }}
          >
            Get every real company in your niche—not another stale lead list.
          </div>
          <div
            style={{
              fontSize: "28px",
              lineHeight: 1.4,
              color: "#5c5852",
              maxWidth: "900px",
            }}
          >
            Pure vertical account databases built to your exact fit rules—backed by source links
            and updated every Monday.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "28px",
            fontSize: "22px",
            color: "#2e6f40",
            fontWeight: 600,
          }}
        >
          <span>50 Free Sample Accounts</span>
          <span>·</span>
          <span>Live in 14 Days</span>
          <span>·</span>
          <span>No New Dashboard</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
