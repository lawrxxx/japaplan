import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader, Section } from "@/components/site/page-header";
import { Prose } from "@/components/site/prose";
import { formatDate } from "@/lib/utils";
import { DATASET_COMPILED_ON } from "@/data/meta";

export const metadata: Metadata = { title: "Terms of service" };

export default function TermsPage() {
  return (
    <>
      <PageHeader title="Terms of service" description={`Last updated ${formatDate(DATASET_COMPILED_ON)}`} />
      <Section>
        <Prose>
          <h2>What JapaPlan is</h2>
          <p>
            JapaPlan provides planning information and preliminary assessments for people considering moving abroad. It does not issue visas, guarantee visa approval, replace official government guidance or provide regulated immigration advice. Learn more on our <Link href="/about">About page</Link>.
          </p>
          <h2>Accuracy of information</h2>
          <p>
            We summarise information from official government websites for Canada, the United Kingdom, Australia, New Zealand and Germany and link directly to those pages. Visa rules, fees and processing times change often. You are responsible for confirming every requirement on the official government website before you apply or pay any fee.
          </p>
          <h2>Assessments and estimates</h2>
          <p>
            Eligibility results, points estimates, cost estimates and timelines are based only on the answers you provide and on general published rules. They are planning guides, not official immigration decisions or guarantees.
          </p>
          <h2>Payments and refunds</h2>
          <ul>
            <li>The Free Migration Report costs ₦0 and does not require payment.</li>
            <li>
              The Full Migration Report costs a one-time payment of <strong>₦3,000</strong> via Paystack (no extra processing fee added) or Bachs (where Bachs&apos;s published processing fee is shown clearly before you pay), or <strong>$2.50</strong> in USDC/USDT via supported mainnet crypto networks. There are no subscriptions.
            </li>
            <li>Access unlocks only after our server verifies your payment with Paystack, Bachs or on-chain blockchain records.</li>
            <li>Previously verified purchases remain honoured. Updating your answers and regenerating a report you own is free.</li>
            <li>
              If you were charged but did not receive access, enter your payment reference on the <Link href="/settings">Data &amp; purchases</Link> page or contact us. See our <Link href="/refund-policy">Refund policy</Link> for rules on duplicate payments and failed unlocks.
            </li>
          </ul>
          <h2>Acceptable use</h2>
          <p>
            Do not misuse the service, attempt to bypass payment verification, or use JapaPlan to sell paid immigration services to others.
          </p>
          <h2>Liability</h2>
          <p>
            To the extent allowed by law, JapaPlan is not liable for decisions you make based on the information or tools provided, including visa refusals, lost fees or travel costs.
          </p>
          <h2>Questions</h2>
          <p>
            Read our <Link href="/privacy">Privacy policy</Link>, <Link href="/refund-policy">Refund policy</Link> or <Link href="/contact">Contact support</Link> if you have questions about these terms.
          </p>
        </Prose>
      </Section>
    </>
  );
}
