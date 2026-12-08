import './globals.css';
import './stable.css';
import './green-theme.css';

export const metadata = {
  title: 'Reinwell | Stable management',
  description: 'Manage horses, daily care, and your team in one stable workspace.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
