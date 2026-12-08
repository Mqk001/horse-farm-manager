import type { ReactNode } from 'react';
import { Navbar } from '@/components/Navbar';
import { TaskReconciliationProvider } from '@/components/OptimisticTaskRow';
import { RouteTransition } from '@/components/RouteTransition';

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return <TaskReconciliationProvider>
    <a href="#workspace-content" className="skip-link">Skip to workspace</a>
    <Navbar />
    <div id="workspace-content" className="app-content"><RouteTransition>{children}</RouteTransition></div>
  </TaskReconciliationProvider>;
}
