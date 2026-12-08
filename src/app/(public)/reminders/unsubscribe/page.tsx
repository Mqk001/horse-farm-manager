import Link from 'next/link';
import { AccountHeading, AccountScreen } from '@/components/AccountScreen';
import { prisma } from '@/lib/prisma';
import { verifyUnsubscribeToken } from '@/lib/reminder-security';
import { singleParams } from '@/lib/input-validation';
import { unsubscribeCareReminders } from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Email reminders · Reinwell', robots: { index: false, follow: false }, referrer: 'no-referrer' };
export default async function UnsubscribePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { token, done } = singleParams(await searchParams);
  const verified = token ? verifyUnsubscribeToken(token) : null;
  const member = verified ? await prisma.farmMember.findFirst({ where: { id: verified.memberId, reminderVersion: verified.version, careReminderEnabled: true }, select: { farm: { select: { name: true } } } }) : null;
  return <AccountScreen>
    <AccountHeading title={done === '1' ? 'Reminders turned off' : 'Email reminders'}>
      {member ? <p>Turn off daily care emails for {member.farm.name}? Your account and assignments stay the same.</p> :
        <p>{done === '1' ? 'You can turn them back on from the Care page.' : 'This link is no longer valid. You can manage reminders from the Care page.'}</p>}
    </AccountHeading>
    {member && <form action={unsubscribeCareReminders} className="mt-5">
      <input type="hidden" name="token" value={token} /><button className="button-primary w-full">Turn off reminders</button>
    </form>}
    <p className="login-footer"><Link href="/care" className="text-gold underline">Go to Care</Link></p>
  </AccountScreen>;
}
