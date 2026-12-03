import type { Metadata } from "next";
import Link from "next/link";
import { NavWrapper } from "@/components/NavWrapper";
import { Header } from "@/components/Header";
import { ExitIntentModal } from "@/components/ExitIntentModal";
import { SalesAutonomyWordmark } from "@/components/AutonomyWingLogo";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://salesautonomy.com"),
  title: {
    default: "sales autonomy — Custom Account Data",
    template: "%s | sales autonomy",
  },
  description:
    "Own the custom account data other providers miss. Built from scratch for your market, continuously enriched, and synced weekly to your source of truth.",
  openGraph: {
    title: "sales autonomy — Custom Account Data",
    description:
      "Own the custom account data other providers miss. Built from scratch for your market, continuously enriched, and synced weekly to your source of truth.",
    url: "https://salesautonomy.com",
    siteName: "sales autonomy",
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
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Newsreader:ital,opsz,wght@0,6..72,400..600;1,6..72,400..600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-sans bg-[#faf9f5] text-[#141413] antialiased min-h-screen flex flex-col tracking-[-0.012em] selection:bg-[#e5e2d9] selection:text-[#141413]">
        <NavWrapper>
          <Header />
          <ExitIntentModal />
        </NavWrapper>

        <main className="flex-grow">{children}</main>

        <NavWrapper>
          <footer className="bg-[#f5f2ea] border-t border-black/[0.09] pt-20 pb-12">
            <div className="max-w-6xl mx-auto px-6">
              <div className="flex flex-col md:flex-row justify-between items-start gap-12 pb-14 border-b border-black/[0.09]">
                <div className="max-w-sm">
                  <Link
                    href="/"
                    className="inline-flex items-center mb-4 hover:opacity-75 transition-opacity"
                  >
                    <SalesAutonomyWordmark className="text-[22px]" />
                  </Link>
                  <p className="text-sm text-[#5c5852] leading-relaxed mb-5">
                    Custom account databases built from scratch for your market, continuously
                    enriched, and synced weekly straight to HubSpot, Salesforce, Clay, CSV, or API.
                  </p>
                  <Link
                    href="/pilot"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2e6f40] hover:text-[#141413] transition-colors"
                  >
                    <span>Request 50 free sample accounts &rarr;</span>
                  </Link>
                </div>

                <div className="flex flex-wrap gap-12 text-sm">
                  <div>
                    <div className="text-xs font-semibold text-[#141413] mb-3.5">Explore</div>
                    <ul className="space-y-2.5 text-[#5c5852]">
                      <li>
                        <Link href="/use-cases" className="hover:text-[#141413] transition-colors">
                          Use Cases
                        </Link>
                      </li>
                      <li>
                        <Link href="/how-it-works" className="hover:text-[#141413] transition-colors">
                          How It Works
                        </Link>
                      </li>
                      <li>
                        <Link href="/sample" className="hover:text-[#141413] transition-colors">
                          Live Corporate Sample
                        </Link>
                      </li>
                      <li>
                        <Link href="/accuracy" className="hover:text-[#141413] transition-colors">
                          Data Accuracy
                        </Link>
                      </li>
                      <li>
                        <Link href="/partners" className="hover:text-[#141413] transition-colors">
                          Partners &amp; Bounties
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
                    <div className="text-xs font-semibold text-[#141413] mb-3.5">Get Started</div>
                    <ul className="space-y-2.5 text-[#5c5852]">
                      <li>
                        <Link href="/pilot" className="hover:text-[#141413] transition-colors">
                          Get 50 Free Sample Accounts
                        </Link>
                      </li>
                      <li>
                        <Link href="/dashboard" className="hover:text-[#141413] transition-colors">
                          Free Sandbox API Key
                        </Link>
                      </li>
                      <li>
                        <Link href="/api/mcp" className="hover:text-[#141413] transition-colors">
                          API &amp; MCP Spec
                        </Link>
                      </li>
                      <li>
                        <Link href="/api/health" className="hover:text-[#141413] transition-colors">
                          System Status
                        </Link>
                      </li>
                    </ul>
                  </div>

                  <div>
                    <div className="text-xs font-semibold text-[#141413] mb-3.5">
                      Trust &amp; Legal
                    </div>
                    <ul className="space-y-2.5 text-[#5c5852]">
                      <li>
                        <Link href="/trust" className="hover:text-[#141413] transition-colors">
                          Trust &amp; Security Center
                        </Link>
                      </li>
                      <li>
                        <Link
                          href="/privacy#opt-out"
                          className="hover:text-[#141413] transition-colors"
                        >
                          Your Privacy Choices / Opt-Out
                        </Link>
                      </li>
                      <li>
                        <Link href="/legal/dpa" className="hover:text-[#141413] transition-colors">
                          Data Processing Addendum
                        </Link>
                      </li>
                      <li>
                        <Link href="/legal/aup" className="hover:text-[#141413] transition-colors">
                          Acceptable Use Policy
                        </Link>
                      </li>
                      <li>
                        <Link
                          href="/legal/refund"
                          className="hover:text-[#141413] transition-colors"
                        >
                          Refund &amp; Delivery Guarantee
                        </Link>
                      </li>
                      <li>
                        <Link href="/terms" className="hover:text-[#141413] transition-colors">
                          Terms
                        </Link>
                      </li>
                      <li>
                        <Link href="/privacy" className="hover:text-[#141413] transition-colors">
                          Privacy Policy
                        </Link>
                      </li>
                    </ul>
                  </div>
                </div>
              </div>

              <div className="pt-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 text-xs text-[#6b665e]">
                <p>
                  &copy; {new Date().getFullYear()} sales autonomy &middot; Custom B2B Account Data
                  &middot; Non-FCRA.
                </p>
                <p>Built to plug straight into HubSpot, Salesforce, Clay, CSV, API, and MCP.</p>
              </div>
            </div>
          </footer>
        </NavWrapper>
      </body>
    </html>
  );
}
