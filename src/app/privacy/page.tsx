import type { Metadata } from "next";
import Link from "next/link";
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
          <p>
            JapaPlan collects only the information needed to generate your migration report, link your report to you and verify optional purchases. JapaPlan does not send emails; reports are delivered as PDF downloads. This page explains what we collect, which services process it and how you stay in control.
          </p>

          <h2>Information stored on your device</h2>
          <p>
            Your migration answers, cost calculations, document statuses, roadmap progress and saved reports are stored locally in your browser (localStorage and IndexedDB) so your progress stays ready when you return. Clearing your browser data deletes local copies. You can export, import or reset local data on the <Link href="/settings">Data &amp; purchases</Link> page.
          </p>
          <p>
            Do not upload passport scans, bank statements or identity documents. JapaPlan does not ask for them and does not store identity files.
          </p>

          <h2>Information saved on our server</h2>
          <ul>
            <li>
              <strong>When you request your Free Migration Report:</strong> we save your first name, email address, optional WhatsApp number, assessment answers, marketing consent choices and generated report link in our PostgreSQL database (hosted on Neon) so you can open your saved report again on any device.
            </li>
            <li>
              <strong>Report delivery:</strong> your reports are delivered as PDF downloads on the site. We no longer send report emails. Records of emails sent before this change (such as delivery status) are kept with your report.
            </li>
            <li>
              <strong>Optional marketing tips (only if you opt in):</strong> we only send follow-up migration tips by WhatsApp if you explicitly tick the consent box. Reply STOP on WhatsApp at any time. Unsubscribe links in emails sent before we stopped sending email still work. Promotional follow-ups stop automatically once you purchase the Full Migration Report.
            </li>
            <li>
              <strong>Support enquiries:</strong> messages submitted through our <Link href="/contact">Contact page</Link> are used solely to respond to your support, payment, refund or data request.
            </li>
          </ul>

          <h2>Payments and third-party processors</h2>
          <p>
            When you purchase the Full Migration Report, we send your email address, product choice and a snapshot of your plan answers (not your name) to the payment provider you select so we can verify your payment and let you restore your report on another device. JapaPlan never sees or stores your card number, bank login details or crypto wallet private keys.
          </p>
          <ul>
            <li>
              <strong>Paystack:</strong> processes Nigerian naira card, bank transfer and USSD payments. Paystack&apos;s privacy policy applies to checkout details entered on Paystack.
            </li>
            <li>
              <strong>Bachs:</strong> processes Nigerian naira bank transfer and card payments. Bachs&apos;s privacy policy applies to checkout details entered on Bachs.
            </li>
            <li>
              <strong>Crypto payments ($2.50 USDC/USDT):</strong> when you pay with USDC or USDT on Ethereum, Solana, Base or BNB Chain, we record your order reference, network, token and public transaction hash so our server can verify confirmation on-chain. Public blockchain transactions are permanently visible on public ledgers. JapaPlan never asks for recovery phrases, private keys or wallet passwords.
            </li>
          </ul>

          <h2>Security and access</h2>
          <p>
            Customer contact details and assessment records are never publicly listed. Report links use unguessable secure tokens, internal lead and payment tools stay behind server-side admin authentication, and all database, email and payment credentials stay strictly server-side.
          </p>

          <h2>Your choices and data deletion</h2>
          <p>
            You can receive your Free Migration Report without agreeing to marketing messages. You can unsubscribe from optional updates at any time, delete locally stored browser data from the <Link href="/settings">Data &amp; purchases</Link> page, or submit a data deletion request through our <Link href="/contact">Contact page</Link>.
          </p>
          <p>
            See also our <Link href="/about">About page</Link>, <Link href="/terms">Terms of service</Link> and <Link href="/refund-policy">Refund policy</Link>.
          </p>
        </Prose>
      </Section>
    </>
  );
}
