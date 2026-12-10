import type { Metadata } from "next";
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
          <p>JapaPlan provides planning information and preliminary assessments for people considering moving abroad. It does not issue visas, guarantee visa approval, replace official government guidance or provide regulated immigration advice.</p>
          <h2>Accuracy of information</h2>
          <p>We summarise information from official government websites for Canada, the United Kingdom, Australia, New Zealand and Germany and link directly to those pages. Visa rules, fees and processing times change often. You are responsible for confirming every requirement on the official government website before you apply or pay any fee.</p>
          <h2>Assessments and estimates</h2>
          <p>Eligibility results, points estimates, cost estimates and timelines are based only on the answers you provide and on general published rules. They are planning guides, not official immigration decisions or guarantees.</p>
          <h2>Payments</h2>
          <ul>
            <li>The Free Migration Report costs ₦0 and does not require payment.</li>
            <li>The Full Migration Report costs a one-time payment of ₦3,000 in Nigerian naira processed by Bachs. Processing fees are paid by the customer and shown clearly before checkout. There are no subscriptions.</li>
            <li>Access unlocks only after our server verifies your payment with Bachs.</li>
            <li>Previously verified purchases remain honoured. Regenerating a report you own is free.</li>
            <li>If you were charged but did not receive access, enter your payment ID on the Data &amp; purchases page or contact us.</li>
          </ul>
          <h2>Acceptable use</h2>
          <p>Do not misuse the service, attempt to bypass payment verification, or use JapaPlan to sell paid immigration services to others.</p>
          <h2>Liability</h2>
          <p>To the extent allowed by law, JapaPlan is not liable for decisions you make based on the information or tools provided, including visa refusals, lost fees or travel costs.</p>
        </Prose>
      </Section>
    </>
  );
}
