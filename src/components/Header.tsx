import Link from "next/link";
import { Logo } from "./Logo";

export function Header() {
  return (
    <header className="sticky top-0 z-40 border-b border-white/5 bg-background/75 backdrop-blur-xl">
      <div className="mx-auto flex h-phi-89 max-w-6xl items-center justify-between px-phi-21 sm:px-phi-34">
        <Link href="/" className="inline-flex h-phi-55 items-center gap-phi-8">
          <Logo size={40} className="h-10 w-10 shadow-none" priority alt="" />
          <span className="font-display text-lg font-bold tracking-tight">
            ShowBuz
          </span>
        </Link>
        <nav
          className="flex items-center gap-phi-8 text-sm font-medium text-muted sm:gap-phi-13"
          aria-label="Primary"
        >
          <Link href="/guide" className="hidden h-phi-55 items-center transition hover:text-foreground sm:inline-flex">
            Guide
          </Link>
          <Link href="/#deps" className="hidden h-phi-55 items-center transition hover:text-foreground lg:inline-flex">
            For deps
          </Link>
          <Link href="/#faq" className="hidden h-phi-55 items-center transition hover:text-foreground lg:inline-flex">
            Questions
          </Link>
        </nav>
      </div>
    </header>
  );
}
