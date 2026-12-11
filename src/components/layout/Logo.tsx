import Link from "next/link";
import { TrendingUp } from "lucide-react";

export default function Logo() {
  return (
    <Link href="/" className="flex items-center gap-3 px-2 py-5" aria-label="CryptoTracker home">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-ink shadow-sm">
        <TrendingUp size={20} strokeWidth={2.5} aria-hidden="true" />
      </span>
      <span className="text-[15px] font-semibold tracking-[-0.02em] text-text">
        CryptoTracker
      </span>
    </Link>
  );
}
