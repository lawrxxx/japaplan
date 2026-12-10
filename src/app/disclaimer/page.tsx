import type { Metadata } from "next";
import { PageHeader, Section } from "@/components/site/page-header";
import { Prose } from "@/components/site/prose";
import { DATASET_BASIS, DATASET_COMPILED_ON, OFFICIAL_SITES } from "@/data/meta";
import { formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Disclaimer" };

export default function DisclaimerPage() {
  return (
    <>
      <PageHeader title="Disclaimer" />
      <Section>
        <Prose>
          <p>JapaPlan provides educational information and planning tools. It does <strong>not</strong>:</p>
          <ul>
            <li>issue visas;</li>
            <li>guarantee immigration approval;</li>
            <li>replace official government immigration guidance;</li>
            <li>provide regulated immigration advice or representation.</li>
          </ul>
          <h2>About our immigration information</h2>
          <p>{DATASET_BASIS} Dataset compiled {formatDate(DATASET_COMPILED_ON)}. Each requirement shows its verification status and links to its official source.</p>
          <p>Official sources:</p>
          <ul>
            <li><a href={OFFICIAL_SITES.canada} target="_blank" rel="noopener noreferrer">Immigration, Refugees and Citizenship Canada</a></li>
            <li><a href={OFFICIAL_SITES["united-kingdom"]} target="_blank" rel="noopener noreferrer">UK Visas and Immigration</a></li>
            <li><a href={OFFICIAL_SITES.australia} target="_blank" rel="noopener noreferrer">Australian Department of Home Affairs</a></li>
          </ul>
          <h2>Need advice for your situation?</h2>
          <p>For advice on a specific case, speak to a regulated adviser: in Canada a licensed RCIC or lawyer, in the UK an adviser regulated by the Immigration Advice Authority or a solicitor, and in Australia a registered migration agent or lawyer. Beware of anyone who guarantees a visa.</p>
        </Prose>
      </Section>
    </>
  );
}
