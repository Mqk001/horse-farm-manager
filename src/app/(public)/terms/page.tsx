import { LegalScreen } from '@/components/AccountScreen';

export default function TermsPage() {
  return <LegalScreen title="Terms and Conditions">
    <section><h2>Using Reinwell</h2><p>Reinwell helps farms organize horse profiles, care schedules, activity, and team access. You are responsible for the accuracy of information entered into your workspace.</p></section>
    <section><h2>Your account</h2><p>Keep your login credentials private and notify us if you believe your account has been accessed without permission. You may only create an account for yourself and must provide accurate information.</p></section>
    <section><h2>Farm data and team access</h2><p>Farm managers are responsible for inviting appropriate team members and assigning roles carefully. Do not use Reinwell as a substitute for veterinary, medical, or emergency advice.</p></section>
    <section><h2>Acceptable use</h2><p>Do not misuse the service, attempt unauthorized access, upload harmful content, or use Reinwell in a way that violates applicable law.</p></section>
  </LegalScreen>;
}
