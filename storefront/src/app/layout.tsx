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
    "We build custom vertical account databases for markets standard contact tools miss—verified, parent-matched, and refreshed every Monday straight into your CRM or Clay.",
  openGraph: {
    title: "Sales Autonomy — Custom Vertical Account Databases",
    description:
      "Every real buyer in your niche—researched, parent-matched, backed by source links, and updated weekly in HubSpot, Salesforce, or Clay.",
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
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Newsreader:ital,opsz,wght@0,6..72,400..600;1,6..72,400..600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-sans bg-[#faf9f5] text-[#141413] antialiased min-h-screen flex flex-col tracking-[-0.012em] selection:bg-[#e5e2d9] selection:text-[#141413]">
        <NavWrapper>
          <Header />
        </NavWrapper>

        <main className="flex-grow">{children}</main>

        <NavWrapper>
          <footer className="bg-[#faf9f5] border-t border-black/10 pt-14 pb-10">
            <div className="max-w-6xl mx-auto px-6">
              <div className="flex flex-col md:flex-row justify-between gap-10 pb-10 border-b border-black/10">
                <div className="max-w-sm">
                  <Link
                    href="/"
                    className="inline-flex items-center gap-2.5 mb-3 hover:opacity-85 transition-opacity"
                  >
                    <IsometricCubesLogo className="w-6 h-6 shrink-0" />
                    <span className="text-[16px] font-medium text-[#141413]">
                      salesautonomy.com
                    </span>
                  </Link>
                  <p className="text-sm text-[#5c5852] leading-relaxed">
                    Custom vertical account databases built to your exact buyer rules and updated
                    every Monday. Delivered straight to HubSpot, Salesforce, Clay, CSV, or API.
                  </p>
                </div>

                <div className="flex flex-wrap gap-12 text-sm">
                  <div>
                    <div className="text-xs font-semibold text-[#141413] mb-3">Explore</div>
                    <ul className="space-y-2 text-[#5c5852]">
                      <li>
                        <Link href="/#what-you-get" className="hover:text-[#141413]">
                          What You Get
                        </Link>
                      </li>
                      <li>
                        <Link href="/#how-it-works" className="hover:text-[#141413]">
                          How It Works
                        </Link>
                      </li>
                      <li>
                        <Link href="/#for-agencies" className="hover:text-[#141413]">
                          For Agencies
                        </Link>
                      </li>
                      <li>
                        <Link href="/pricing" className="hover:text-[#141413]">
                          Pricing
                        </Link>
                      </li>
                    </ul>
                  </div>

                  <div>
                    <div className="text-xs font-semibold text-[#141413] mb-3">Get Started</div>
                    <ul className="space-y-2 text-[#5c5852]">
                      <li>
                        <Link href="/pilot" className="hover:text-[#141413]">
                          Get 50 Free Sample Accounts
                        </Link>
                      </li>
                      <li>
                        <Link href="/terms" className="hover:text-[#141413]">
                          Terms
                        </Link>
                      </li>
                      <li>
                        <Link href="/privacy" className="hover:text-[#141413]">
                          Privacy
                        </Link>
                      </li>
                    </ul>
                  </div>
                </div>
              </div>

              <div className="pt-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 text-xs text-[#6b665e]">
                <p>
                  &copy; {new Date().getFullYear()} Sales Autonomy. Custom B2B Vertical Account
                  Databases · Non-FCRA.
                </p>
                <p>Built to plug straight into HubSpot, Salesforce, Clay, CSV, and APIs.</p>
              </div>
            </div>
          </footer>
        </NavWrapper>
      </body>
    </html>
  );
}
