import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="min-h-[80vh] flex flex-col items-center justify-center bg-[#faf9f5] text-[#141413] px-6 text-center">
      <p className="text-xs font-medium text-[#2e6f40] mb-3">Page Not Found</p>
      <h1 className="text-5xl sm:text-6xl font-serif font-medium tracking-tight mb-4">
        We couldn&apos;t find that page.
      </h1>
      <p className="text-base text-[#5c5852] max-w-md mb-8 leading-relaxed">
        The link may have moved or expired. Head back home or request 50 free sample accounts.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/"
          className="min-h-[46px] px-6 py-3 rounded-xl bg-[#141413] hover:bg-[#2a2927] text-[#faf9f5] text-sm font-medium inline-flex items-center gap-2 transition-colors"
        >
          <span>Back to Home</span>
        </Link>
        <Link
          href="/pilot"
          className="min-h-[46px] px-6 py-3 rounded-xl bg-white border border-black/14 hover:bg-[#f0eee6] text-[#141413] text-sm font-medium inline-flex items-center gap-2 transition-colors"
        >
          <span>Get 50 Free Accounts</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    </div>
  );
}
