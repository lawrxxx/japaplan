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
            <li><strong>When you buy a report:</strong> your email address, the product, an anonymous device ID and a copy of your plan answers (age, education, occupation, experience, language result, budget, destination and goal — not your name) are sent to Paystack and stored with the transaction. The answers are saved so you can restore your report on another device with your payment reference. We do not see or store your card or bank details.</li>
            <li><strong>When you generate a report:</strong> your profile answers and payment references are sent to our server so it can verify your payment with Paystack and build the report. We do not keep a copy after responding.</li>
            <li><strong>When you restore purchases:</strong> the payment reference you enter is checked with Paystack, and the plan answers saved with that payment are returned to your browser. If you look up an email address, we only show which products were bought and the last 4 characters of each reference — never enough to unlock anything.</li>
          </ul>
          <h2>Payments</h2>
          <p>Payments are processed by Paystack. Paystack&apos;s own privacy policy applies to the information you give them during checkout.</p>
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
