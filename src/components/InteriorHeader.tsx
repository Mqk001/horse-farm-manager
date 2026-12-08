import type { ReactNode } from 'react';

export function InteriorHeader({ title, description, icon, actions }: {
  title: string;
  description?: string;
  icon: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-x-8 gap-y-4 border-b border-line pb-5 sm:mb-8">
      <div className="flex min-w-0 items-start gap-3.5 sm:gap-4">
        <span aria-hidden="true" className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-line bg-control text-gold sm:h-12 sm:w-12">
          {icon}
        </span>
        <div className="min-w-0">
          <h1 className="break-words font-display text-3xl sm:text-5xl">{title}</h1>
          {description && <p className="mt-2 max-w-xl text-sm leading-6 text-muted">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex max-w-full flex-wrap items-center gap-2.5">{actions}</div>}
    </header>
  );
}
