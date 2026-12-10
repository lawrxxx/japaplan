import type { Metadata } from "next";
import { PageHeader, Section } from "@/components/site/page-header";
import { Prose } from "@/components/site/prose";
import { formatDate } from "@/lib/utils";
import { DATASET_COMPILED_ON } from "@/data/meta";

export const metadata: Metadata = { title: "Privacy policy" };

export default function PrivacyPage() {
  return (
    <>
      <PageHeader title="Privacy policy" description={`Last updated ${formatDate(DATASET_COMPILED_ON)}`} />
      <Section>
        <Prose>
          <p>JapaPlan collects only the information needed to generate your report, send you your saved report link and process optional purchases. This page explains what we collect and how you stay in control.</p>
          <h2>Information stored on your device</h2>
          <p>Your migration answers, cost calculations, document statuses and saved reports are stored in your browser (localStorage and IndexedDB) so your progress stays ready when you come back. Clearing your browser data deletes local copies. You can export, import or reset local data on the Data &amp; purchases page.</p>
          <p>Do not upload passport scans or identity documents. JapaPlan does not ask for them and does not store document files.</p>
          <h2>Information saved on our server</h2>
          <ul>
            <li><strong>When you request your free report:</strong> we save your first name, email address, optional WhatsApp number, your assessment answers, your marketing consent choices and your generated report link so you can open your report again on any device.</li>
            <li><strong>Report delivery email:</strong> we send a service email with your saved report link right after you submit your details.</li>
            <li><strong>Optional marketing tips (only if you opt in):</strong> we only send follow-up migration tips by email or WhatsApp if you explicitly tick the separate consent box for that channel. You can unsubscribe from emails in one click at any time, or reply STOP on WhatsApp. Promotional follow-ups stop automatically if you buy the Full Migration Report.</li>
            <li><strong>When you buy the Full Migration Report:</strong> your email address, product choice and a copy of your plan answers (not your name) are sent to Bachs so we can verify your payment and restore your report on another device. We never see or store your card or bank login details.</li>
          </ul>
          <h2>Payments</h2>
          <p>Payments are processed by Bachs. Bachs&apos;s own privacy policy applies to checkout details. Earlier purchases made before we moved to Bachs were processed by Paystack and remain subject to Paystack&apos;s privacy policy.</p>
          <h2>Security and access</h2>
          <p>Customer contact details are never publicly accessible. Internal lead management is protected behind admin authentication and all API credentials stay server-side.</p>
          <h2>Your choices</h2>
          <p>You can receive your Free Migration Report without agreeing to marketing messages. You can unsubscribe at any time, or delete your locally stored data from the Data &amp; purchases page.</p>
          <h2>Contact</h2>
          <p>See our contact page if you want your saved record deleted or have any privacy question.</p>
        </Prose>
      </Section>
    </>
  );
}
