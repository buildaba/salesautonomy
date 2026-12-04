import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";

export const alt =
  "sales autonomy — Enriched account data, owned in your own updating database.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const FONTS_DIR = path.join(process.cwd(), "src", "assets", "og-fonts");

async function loadOgFonts() {
  const [newsreaderDisplay, interRegular, interMedium, interSemiBold] = await Promise.all([
    readFile(path.join(FONTS_DIR, "Newsreader-Display-Medium.ttf")),
    readFile(path.join(FONTS_DIR, "Inter-Regular.ttf")),
    readFile(path.join(FONTS_DIR, "Inter-Medium.ttf")),
    readFile(path.join(FONTS_DIR, "Inter-SemiBold.ttf")),
  ]);

  return [
    { name: "Newsreader", data: newsreaderDisplay, style: "normal" as const, weight: 500 as const },
    { name: "Inter", data: interRegular, style: "normal" as const, weight: 400 as const },
    { name: "Inter", data: interMedium, style: "normal" as const, weight: 500 as const },
    { name: "Inter", data: interSemiBold, style: "normal" as const, weight: 600 as const },
  ];
}

const PROMISES = [
  "50 Free Sample Accounts",
  "5 Custom Fit Columns",
  "100% Owned Database",
  "Updated Every Monday",
];

export default async function Image() {
  const fonts = await loadOgFonts();

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#faf9f5",
          backgroundImage:
            "radial-gradient(circle at 50% -10%, rgba(46, 111, 64, 0.10) 0%, rgba(250, 249, 245, 0) 62%)",
          padding: "56px 72px 52px 72px",
          fontFamily: "Inter",
          color: "#141413",
          position: "relative",
        }}
      >
        {/* Subtle inset editorial frame so the warm paper card pops cleanly in iMessage dark & light modes */}
        <div
          style={{
            position: "absolute",
            top: "18px",
            left: "18px",
            right: "18px",
            bottom: "18px",
            border: "1px solid rgba(20, 20, 19, 0.08)",
            borderRadius: "18px",
            display: "flex",
          }}
        />

        {/* Top Header Lockup */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
            <div
              style={{
                width: "40px",
                height: "40px",
                borderRadius: "10px",
                backgroundColor: "#141413",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#faf9f5",
                fontFamily: "Newsreader",
                fontWeight: 500,
                fontSize: "23px",
                letterSpacing: "-0.04em",
                paddingBottom: "2px",
              }}
            >
              sa
            </div>
            <span
              style={{
                fontFamily: "Newsreader",
                fontWeight: 500,
                fontSize: "30px",
                letterSpacing: "-0.028em",
                color: "#141413",
              }}
            >
              sales autonomy
            </span>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              padding: "8px 16px",
              borderRadius: "999px",
              backgroundColor: "rgba(255, 255, 255, 0.85)",
              border: "1px solid rgba(20, 20, 19, 0.10)",
              fontSize: "17px",
              fontWeight: 500,
              color: "#5c5852",
            }}
          >
            <div
              style={{
                width: "8px",
                height: "8px",
                borderRadius: "999px",
                backgroundColor: "#2e6f40",
                display: "flex",
              }}
            />
            <span>salesautonomy.com</span>
          </div>
        </div>

        {/* Center Hero Block — Exact Homepage Hierarchy, Right-Sized for iPhone iMessage */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "flex-start",
            marginTop: "-4px",
          }}
        >
          {/* Editorial Eyebrow matching PremiumPill */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              fontSize: "20px",
              fontWeight: 500,
              color: "#5c5852",
              paddingBottom: "9px",
              borderBottom: "1.5px solid rgba(20, 20, 19, 0.16)",
              marginBottom: "24px",
              letterSpacing: "0.005em",
            }}
          >
            Enriched Account Databases · Live in 5–7 or 14 Days
          </div>

          {/* Primary Hero Headline in Newsreader Display Medium */}
          <div
            style={{
              fontFamily: "Newsreader",
              fontWeight: 500,
              fontSize: "68px",
              lineHeight: 1.05,
              letterSpacing: "-0.026em",
              color: "#141413",
              maxWidth: "1020px",
              marginBottom: "22px",
            }}
          >
            Enriched account data, owned in your own updating database.
          </div>

          {/* Hero Subheadline in Inter Regular */}
          <div
            style={{
              fontFamily: "Inter",
              fontWeight: 400,
              fontSize: "26px",
              lineHeight: 1.42,
              color: "#5c5852",
              maxWidth: "940px",
              letterSpacing: "-0.012em",
            }}
          >
            Built for your market, enriched with the exact facts you sell on, and updated weekly
            inside your own CRM, database, Clay, or API.
          </div>
        </div>

        {/* Bottom Promise Strip — Mirrors Homepage Hero Hairline Footer */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
            paddingTop: "24px",
            borderTop: "1.5px solid rgba(20, 20, 19, 0.10)",
          }}
        >
          {PROMISES.map((label) => (
            <div
              key={label}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                fontSize: "20px",
                fontWeight: 500,
                color: "#141413",
                letterSpacing: "-0.01em",
              }}
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 20 20"
                fill="none"
              >
                <circle cx="10" cy="10" r="10" fill="rgba(46, 111, 64, 0.12)" />
                <path
                  d="M6.2 10.3L8.7 12.8L13.9 7.4"
                  stroke="#2e6f40"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span>{label}</span>
            </div>
          ))}
        </div>
      </div>
    ),
    {
      ...size,
      fonts,
    }
  );
}
