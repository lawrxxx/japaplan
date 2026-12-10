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
          <p>JapaPlan provides educational information and planning tools for people considering international relocation. It does not issue visas, guarantee immigration approval, replace official government immigration guidance, or provide regulated immigration advice or representation.</p>
          <h2>Accuracy of information</h2>
          <p>We summarise information from official government websites and link to the source. Immigration rules, fees and processing times change frequently. Information marked &ldquo;requires verification&rdquo; has not been re-checked against the official page. You are responsible for confirming every requirement on the official website before you apply or pay any fee.</p>
          <h2>Assessments and estimates</h2>
          <p>Eligibility results, points estimates, cost estimates and timelines are based only on the answers you provide and on general rules. They are not official decisions and are not guarantees.</p>
          <h2>Payments</h2>
          <ul>
            <li>Premium reports are one-time payments in Nigerian naira processed by Bachs. There are no subscriptions. You pay the payment provider&apos;s processing fee on top of the report price; the fee and the total are shown before you pay.</li>
            <li>Access is unlocked only after our server verifies your payment with Bachs.</li>
            <li>We will not charge you again for a report you already own. Regenerating a purchased report is free.</li>
            <li>If you were charged but did not receive access, use your payment reference on the Data &amp; purchases page or contact us.</li>
          </ul>
          <h2>Your data</h2>
          <p>Your plan is stored in your browser. We are not responsible for data lost because browser storage was cleared; please export backups.</p>
          <h2>Acceptable use</h2>
          <p>Do not misuse the service, attempt to bypass payment verification, or use it to provide paid immigration services to others.</p>
          <h2>Liability</h2>
          <p>To the extent allowed by law, JapaPlan is not liable for decisions you make based on the information or tools provided, including visa refusals, lost fees or travel costs.</p>
        </Prose>
      </Section>
    </>
  );
}
