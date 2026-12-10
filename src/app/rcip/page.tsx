import { redirect } from "next/navigation";
import { RCIP_PATHWAY_SLUG } from "@/data/rcip";

/** Short, shareable address for the Rural Community Immigration Program page. */
export default function RcipShortcut() {
  redirect(`/countries/canada/${RCIP_PATHWAY_SLUG}`);
}
