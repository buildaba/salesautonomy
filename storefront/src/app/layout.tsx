import type { Metadata } from "next";
import Link from "next/link";
import { NavWrapper } from "@/components/NavWrapper";
import { Header, IsometricCubesLogo } from "@/components/Header";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://salesautonomy.com"),
  title: {
    default: "Sales Autonomy — Custom Vertical Account Databases",
    template: "%s | Sales Autonomy",
  },
  description:
    "We build custom vertical account databases for markets standard contact tools miss—complete with up to 5 custom-researched fit columns, source links, and weekly Monday updates delivered to your CRM, Clay, API, or private MCP.",
  openGraph: {
    title: "Sales Autonomy — Custom Vertical Account Databases",
    description:
      "Every real buyer in your niche—researched, parent-matched, backed by source links, and updated weekly in HubSpot, Salesforce, Clay, or private MCP.",
    url: "https://salesautonomy.com",
    siteName: "Sales Autonomy",
    locale: "en_US",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="scroll-smooth">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=Inter:wght@400;500;600;700&family=Newsreader:ital,opsz,wght@0,6..72,400..600;1,6..72,400..600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-sans bg-[#faf9f5] text-[#141413] antialiased min-h-screen flex flex-col tracking-[-0.012em] selection:bg-[#d4a351]/25 selection:text-[#141413]">
        <NavWrapper>
          <Header />
        </NavWrapper>

        <main className="flex-grow">{children}</main>

        <NavWrapper>
          <footer className="bg-[#f5f2ea] border-t border-black/[0.09] pt-20 pb-12">
            <div className="max-w-6xl mx-auto px-6">
              <div className="flex flex-col md:flex-row justify-between items-start gap-12 pb-14 border-b border-black/[0.09]">
                <div className="max-w-sm">
                  <Link
                    href="/"
                    className="inline-flex items-center gap-2.5 mb-4 hover:opacity-85 transition-opacity"
                  >
                    <IsometricCubesLogo className="w-7 h-7 shrink-0" />
                    <span className="font-serif text-xl font-medium tracking-[-0.02em] text-[#141413]">
                      Sales Autonomy
                    </span>
                  </Link>
                  <p className="text-sm text-[#5c5852] leading-relaxed mb-5">
                    Custom vertical account databases built strictly to your fit rules and updated
                    every Monday. Delivered straight to HubSpot, Salesforce, Clay, CSV, API, or
                    private MCP.
                  </p>
                  <Link
                    href="/pilot"
                    className="inline-flex items-center gap-1.5 text-[11px] font-mono font-medium uppercase tracking-[0.18em] text-[#2e6f40] hover:text-[#141413] transition-colors"
                  >
                    <span>Request 50 Free Sample Accounts &rarr;</span>
                  </Link>
                </div>

                <div className="flex flex-wrap gap-14 text-sm">
                  <div>
                    <div className="text-[10px] font-mono font-semibold uppercase tracking-[0.2em] text-[#878177] mb-4">
                      Platform
                    </div>
                    <ul className="space-y-2.5 text-[#5c5852]">
                      <li>
                        <Link href="/#inside-the-engine" className="hover:text-[#141413] transition-colors">
                          Inside the Engine
                        </Link>
                      </li>
                      <li>
                        <Link href="/#what-you-get" className="hover:text-[#141413] transition-colors">
                          Before &amp; After
                        </Link>
                      </li>
                      <li>
                        <Link href="/#how-it-works" className="hover:text-[#141413] transition-colors">
                          How It Works
                        </Link>
                      </li>
                      <li>
                        <Link href="/#for-agencies" className="hover:text-[#141413] transition-colors">
                          For Agencies
                        </Link>
                      </li>
                      <li>
                        <Link href="/pricing" className="hover:text-[#141413] transition-colors">
                          Pricing
                        </Link>
                      </li>
                    </ul>
                  </div>

                  <div>
                    <div className="text-[10px] font-mono font-semibold uppercase tracking-[0.2em] text-[#878177] mb-4">
                      Start &amp; Access
                    </div>
                    <ul className="space-y-2.5 text-[#5c5852]">
                      <li>
                        <Link href="/pilot" className="hover:text-[#141413] transition-colors">
                          50 Free Sample Accounts
                        </Link>
                      </li>
                      <li>
                        <Link href="/api/mcp" className="hover:text-[#141413] transition-colors">
                          MCP &amp; API Spec
                        </Link>
                      </li>
                      <li>
                        <Link href="/terms" className="hover:text-[#141413] transition-colors">
                          Terms
                        </Link>
                      </li>
                      <li>
                        <Link href="/privacy" className="hover:text-[#141413] transition-colors">
                          Privacy
                        </Link>
                      </li>
                    </ul>
                  </div>
                </div>
              </div>

              <div className="pt-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 text-xs text-[#6b665e]">
                <p>
                  &copy; {new Date().getFullYear()} Sales Autonomy. Custom B2B Vertical Account
                  Databases &middot; Non-FCRA.
                </p>
                <p className="font-mono text-[11px] tracking-[0.06em] text-[#878177]">
                  HUBSPOT &middot; SALESFORCE &middot; CLAY &middot; API &middot; MCP
                </p>
              </div>
            </div>
          </footer>
        </NavWrapper>
      </body>
    </html>
  );
}
