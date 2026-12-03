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
          salesautonomy.com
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
            Get every real buyer in your niche—not another stale lead list.
          </div>
          <div
            style={{
              fontSize: "28px",
              lineHeight: 1.4,
              color: "#5c5852",
              maxWidth: "900px",
            }}
          >
            Custom vertical account databases built to your exact fit rules—backed by source links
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
          <span>CRM, Clay &amp; API Ready</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
