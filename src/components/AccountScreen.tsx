import type { ReactNode } from 'react';
import Link from 'next/link';

export function PublicBrand() {
  return (
    <Link href="/" aria-label="Reinwell home" className="inline-flex w-fit items-center gap-2.5 rounded-lg text-sm font-semibold text-ink">
      <span aria-hidden="true" className="grid h-9 w-9 place-items-center rounded-lg bg-gold text-base font-bold text-gold-ink">R</span>
      Reinwell
    </Link>
  );
}

export function AccountScreen({ children, topAligned = false }: { children: ReactNode; topAligned?: boolean }) {
  return (
    <main className={`login-page relative ${topAligned ? 'workspace-picker' : ''}`}>
      <div className="absolute left-4 top-4 sm:left-8 sm:top-7"><PublicBrand /></div>
      <div className="flex w-full max-w-[66rem] justify-center lg:justify-end">
        <section className="login-card min-w-0">{children}</section>
      </div>
    </main>
  );
}

export function AccountHeading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="login-heading">
      <h1 className="break-words">{title}</h1>
      {children}
    </header>
  );
}

export function LegalScreen({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="page-shell !max-w-4xl">
      <header className="mb-7 flex flex-wrap items-center justify-between gap-3">
        <PublicBrand />
        <Link href="/signup" className="button-secondary">Back to signup</Link>
      </header>
      <article className="premium-card legal-copy rounded-3xl p-6 sm:p-10">
        <header className="border-b border-line pb-5">
          <h1 className="font-display text-3xl sm:text-5xl">{title}</h1>
          <p className="text-sm text-muted">Last updated: September 7, 2026</p>
        </header>
        <div className="max-w-prose text-sm leading-7 text-muted sm:text-base">{children}</div>
      </article>
    </main>
  );
}
