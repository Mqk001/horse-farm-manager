import type { ReactNode } from 'react';
import { RouteTransition } from '@/components/RouteTransition';

export default function PublicLayout({ children }: { children: ReactNode }) {
  return <RouteTransition>{children}</RouteTransition>;
}
