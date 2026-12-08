import { LegalScreen } from '@/components/AccountScreen';

export default function PrivacyPage() {
  return <LegalScreen title="Privacy Policy">
    <section><h2>What we collect</h2><p>We collect account details such as your name and email address, farm membership information, and the horse and care information you choose to enter.</p></section>
    <section><h2>How we use information</h2><p>We use this information to provide account access, organize your farm workspace, send essential account messages, and keep Reinwell secure and reliable.</p></section>
    <section><h2>Sharing</h2><p>We do not sell your personal information. Information is shared with members of the farm workspace according to the roles and access set by that farm’s managers, and with service providers needed to operate Reinwell.</p></section>
    <section><h2>Your choices</h2><p>You may request access to, correction of, or deletion of your account information. Contact the Reinwell team for help with these requests.</p></section>
    <section><h2>Updates</h2><p>We may update this policy as Reinwell develops. We will update the date above when changes are made.</p></section>
  </LegalScreen>;
}
