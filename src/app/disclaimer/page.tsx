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
          <p>JapaPlan provides planning information and preliminary assessments. It does <strong>not</strong>:</p>
          <ul>
            <li>issue visas or submit applications</li>
            <li>guarantee visa approval or job offers</li>
            <li>replace official government immigration websites</li>
            <li>provide regulated immigration advice or legal representation</li>
          </ul>
          <h2>Official government sources</h2>
          <p>{DATASET_BASIS} Last reviewed {formatDate(DATASET_COMPILED_ON)}. Always confirm current requirements and fees on these official websites before applying:</p>
          <ul>
            <li><a href={OFFICIAL_SITES.canada} target="_blank" rel="noopener noreferrer">Canada: Immigration, Refugees and Citizenship Canada (IRCC)</a></li>
            <li><a href={OFFICIAL_SITES["united-kingdom"]} target="_blank" rel="noopener noreferrer">United Kingdom: GOV.UK Visas and Immigration</a></li>
            <li><a href={OFFICIAL_SITES.australia} target="_blank" rel="noopener noreferrer">Australia: Department of Home Affairs</a></li>
            <li><a href={OFFICIAL_SITES["new-zealand"]} target="_blank" rel="noopener noreferrer">New Zealand: Immigration New Zealand</a></li>
            <li><a href={OFFICIAL_SITES.germany} target="_blank" rel="noopener noreferrer">Germany: Make it in Germany (Federal Government)</a></li>
          </ul>
          <h2>Need personal legal advice?</h2>
          <p>For advice on a specific visa application, speak to a regulated adviser in your destination country, such as a licensed RCIC or lawyer in Canada, an Immigration Advice Authority adviser or solicitor in the UK, a MARA registered migration agent in Australia, an IAA licensed adviser in New Zealand, or a German immigration lawyer. Be careful of anyone who promises a guaranteed visa or charges money for a job offer.</p>
        </Prose>
      </Section>
    </>
  );
}
