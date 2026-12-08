'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ArrowLeftRight, Building2, CalendarDays, ChevronRight, Fence, Home, Loader2, LogOut, Map, Menu, PanelLeft, Plus, Users, X } from 'lucide-react';
import { canManageFarm } from '@/lib/permissions';
import { readWorkspaceSnapshot, invalidateWorkspaceSnapshot, subscribeWorkspaceSnapshot } from '@/lib/workspace-client-cache';
import { WorkspacePrefetch } from './WorkspacePrefetch';
import { WorkspaceLink } from './WorkspaceLink';

const navigation = [
  { href: '/dashboard', label: 'Overview', icon: Home },
  { href: '/horses', label: 'Horses', icon: Fence },
  { href: '/care', label: 'Care schedule', icon: CalendarDays },
  { href: '/team', label: 'Team', icon: Users, manager: true },
];

type SidebarProps = {
  pathname: string;
  manager: boolean;
  close: () => void;
  signOut: () => void;
  navigate: (href: string, label: string) => void;
};

function SidebarContents({ pathname, manager, close, signOut, navigate }: SidebarProps) {
  return <>
    <nav aria-label="Workspace" className="workspace-links">
      {navigation.filter(item => !item.manager || manager).map(({ href, label, icon: Icon }) => {
        const active = pathname === href || pathname.startsWith(href + '/');
        return <WorkspaceLink key={href} href={href} title={label} onClick={close}
          onNavigate={() => navigate(href, label)} aria-current={active ? 'page' : undefined} className="workspace-nav-link">
          <Icon size={19} aria-hidden="true" /><span className="workspace-link-text">{label}</span>
          {active && <ChevronRight size={14} className="workspace-link-chevron" aria-hidden="true" />}
        </WorkspaceLink>;
      })}
      {manager && <>
        <WorkspaceLink href="/horses/new" onClick={close} onNavigate={() => navigate('/horses/new', 'Add a horse')} title="Add a horse" className="workspace-nav-link">
          <Plus size={19} aria-hidden="true" /><span className="workspace-link-text">Add a horse</span>
        </WorkspaceLink>
        <WorkspaceLink href="/farm-map" onClick={close} onNavigate={() => navigate('/farm-map', 'Map editor')} title="Map editor" className="workspace-nav-link" aria-current={pathname === '/farm-map' ? 'page' : undefined}>
          <Map size={19} aria-hidden="true" /><span className="workspace-link-text">Map editor</span>
        </WorkspaceLink>
      </>}
    </nav>
    <div className="workspace-account">
      <WorkspaceLink href="/onboarding" onClick={close} onNavigate={() => navigate('/onboarding', 'Switch farm')} title="Switch farm" className="workspace-nav-link">
        <ArrowLeftRight size={18} aria-hidden="true" /><span className="workspace-link-text">Switch farm</span>
      </WorkspaceLink>
      <button type="button" onClick={signOut} title="Sign out" className="workspace-nav-link">
        <LogOut size={18} aria-hidden="true" /><span className="workspace-link-text">Sign out</span>
      </button>
    </div>
  </>;
}

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [farmName, setFarmName] = useState('');
  const [manager, setManager] = useState(false);
  const workspaceScope = useRef('');
  const mobileDialog = useRef<HTMLDialogElement>(null);
  const mobileTrigger = useRef<HTMLButtonElement>(null);
  const [prefetchScope, setPrefetchScope] = useState('');
  const [navError, setNavError] = useState('');
  const [navigationTarget, setNavigationTarget] = useState<{ href: string; label: string; from: string } | null>(null);
  const [slowTarget, setSlowTarget] = useState<typeof navigationTarget>(null);
  const pending = navigationTarget?.from === pathname ? navigationTarget : null;

  useEffect(() => {
    let stopped = false;
    let latest = 0;
    const load = () => {
      const current = ++latest;
      readWorkspaceSnapshot().then(data => {
        if (stopped || current !== latest) return;
        const scope = `${data.user.email}:${data.farm?.id ?? ''}:${data.farm?.role ?? ''}`;
        if (workspaceScope.current && workspaceScope.current !== scope) router.refresh();
        workspaceScope.current = scope;
        setPrefetchScope(data.farm ? scope : '');
        setFarmName(data.farm?.name ?? '');
        setManager(canManageFarm(data.farm?.role));
      }).catch(() => {
        if (stopped || current !== latest) return;
        setFarmName('');
        setManager(false);
        setPrefetchScope('');
      });
    };
    load();
    const unsubscribe = subscribeWorkspaceSnapshot(load);
    return () => { stopped = true; unsubscribe(); };
  }, [router]);

  useEffect(() => {
    if (!pending) return;
    const timer = window.setTimeout(() => setSlowTarget(pending), 8000);
    return () => window.clearTimeout(timer);
  }, [pending]);

  useEffect(() => {
    if (navigationTarget && navigationTarget.from !== pathname) setNavigationTarget(null);
  }, [pathname, navigationTarget]);

  useEffect(() => {
    if (!open) return;
    const dialog = mobileDialog.current;
    dialog?.showModal();
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const desktop = window.matchMedia('(min-width: 1024px)');
    const closeOnDesktop = (event: MediaQueryListEvent) => { if (event.matches) setOpen(false); };
    desktop.addEventListener('change', closeOnDesktop);
    return () => {
      dialog?.close();
      document.body.style.overflow = previous;
      desktop.removeEventListener('change', closeOnDesktop);
      mobileTrigger.current?.focus();
    };
  }, [open]);

  function navigate(href: string, label: string) {
    setOpen(false);
    setExpanded(false);
    setNavError('');
    setSlowTarget(null);
    setNavigationTarget(href === pathname ? null : { href, label, from: pathname });
  }

  async function signOut() {
    try {
      const response = await fetch('/api/auth/logout', { method: 'POST' });
      if (!response.ok) throw new Error();
      invalidateWorkspaceSnapshot();
      setOpen(false);
      router.push('/login');
      router.refresh();
    } catch { setOpen(false); setNavError('Could not sign out. Please try again.'); }
  }

  const props = { pathname, manager, close: () => setOpen(false), signOut, navigate };
  return <>
    <WorkspacePrefetch scope={prefetchScope} pathname={pathname} manager={manager} />
    <header className="workspace-topbar" data-reference={pathname === '/dashboard'}>
      <WorkspaceLink href="/dashboard" onNavigate={() => navigate('/dashboard', 'Overview')} className="stable-wordmark"><span className="stable-brand-mark" aria-hidden="true">R</span> Reinwell</WorkspaceLink>
      {farmName && <div className="workspace-identity"><Building2 size={17} aria-hidden="true" /><span title={farmName}>{farmName}</span></div>}
      <button ref={mobileTrigger} type="button" onClick={() => setOpen(true)} aria-label="Open navigation" aria-expanded={open} className="stable-icon-button"><Menu size={19} /></button>
    </header>
    <aside className="workspace-nav-panel" data-reference={pathname === '/dashboard'} data-expanded={expanded} onKeyDown={event => {
      if (event.key === 'Escape') {
        setExpanded(false);
        event.currentTarget.querySelector<HTMLButtonElement>('[data-rail-toggle]')?.focus();
      }
    }}>
      <div className="workspace-nav-head">
        <WorkspaceLink href="/dashboard" onNavigate={() => navigate('/dashboard', 'Overview')} className="stable-wordmark" aria-label="Reinwell">
          <span className="stable-brand-mark" aria-hidden="true">R</span><span className="workspace-link-text" aria-hidden="true">Reinwell</span>
        </WorkspaceLink>
        <button type="button" data-rail-toggle aria-label={expanded ? 'Collapse navigation' : 'Expand navigation'} aria-expanded={expanded}
          onClick={() => setExpanded(value => !value)} className="stable-icon-button"><PanelLeft size={18} /></button>
      </div>
      <SidebarContents {...props} />
    </aside>
    {open && <dialog ref={mobileDialog} aria-label="Workspace navigation" className="workspace-drawer" onCancel={event => { event.preventDefault(); setOpen(false); }}>
      <div className="workspace-drawer-inner">
        <div className="workspace-drawer-header"><span className="stable-wordmark"><span className="stable-brand-mark">R</span> Reinwell</span>
          <button type="button" autoFocus onClick={() => setOpen(false)} aria-label="Close navigation" className="stable-icon-button"><X size={19} /></button></div>
        <SidebarContents {...props} />
      </div>
    </dialog>}
    {pending && <div role="status" className="workspace-status">
      <p className="flex items-center gap-2"><Loader2 aria-hidden="true" className="h-4 w-4 motion-safe:animate-spin" /> Opening {pending.label}…</p>
      {slowTarget === pending && <p className="mt-2">Taking longer than usual. <a href={pending.href} className="font-semibold underline">Open this page directly</a></p>}
    </div>}
    {navError && <p role="alert" className="workspace-status form-error">{navError}</p>}
  </>;
}
