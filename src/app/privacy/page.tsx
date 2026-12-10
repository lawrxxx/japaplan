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
          <p>JapaPlan is designed to collect as little personal information as possible. This policy explains what we handle and why.</p>
          <h2>Information stored on your device</h2>
          <p>Your migration profile, preferences, progress, saved calculations, document statuses and generated reports are stored in your browser (localStorage and IndexedDB). They are not sent to our servers except as described below. Clearing your browser data deletes them. You can export, import or reset this data on the Data &amp; purchases page.</p>
          <p>Do not enter passport numbers or upload identity documents. JapaPlan does not ask for them and does not store document files.</p>
          <h2>Information sent to our servers</h2>
          <ul>
            <li><strong>When you buy a report:</strong> your email address, the product, an anonymous device ID and a copy of your plan answers (age, education, occupation, experience, language result, budget, destination and goal — not your name) are sent to Bachs and stored with the checkout session. The answers are saved so you can restore your report on another device with your payment ID. We do not see or store your card or bank details.</li>
            <li><strong>When you generate a report:</strong> your profile answers and payment IDs are sent to our server so it can verify your payment with Bachs and build the report. We do not keep a copy after responding.</li>
            <li><strong>When you restore purchases:</strong> the payment ID you enter is checked with Bachs, and the plan answers saved with that payment are returned to your browser.</li>
          </ul>
          <h2>Payments</h2>
          <p>Payments are processed by Bachs. Bachs&apos;s own privacy policy applies to the information you give them during checkout. Earlier purchases made before we moved to Bachs were processed by Paystack and remain subject to Paystack&apos;s privacy policy.</p>
          <h2>Hosting and logs</h2>
          <p>Our hosting provider may keep standard technical logs (such as IP address and request time) for security and reliability.</p>
          <h2>Your choices</h2>
          <p>You can use every free tool without giving us any personal information. You can delete all locally stored data at any time from the Data &amp; purchases page.</p>
          <h2>Contact</h2>
          <p>See our contact page for how to reach us about privacy.</p>
        </Prose>
      </Section>
    </>
  );
}
