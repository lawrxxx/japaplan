import type { CountrySlug } from "@/lib/types";

export interface CountryMedia {
  slug: CountrySlug;
  image: string;
  alt: string;
  city: string;
  coordinates: string;
  region: string;
  editorialTag: string;
  languageSummary: string;
}

export const HERO_MEDIA = {
  image: "/images/hero-relocation.jpg",
  alt: "Sunlit wooden desk beside a tall window overlooking an international city skyline, with a dark green leather passport holder, open notebook, fountain pen and espresso cup",
};

export const COUNTRY_MEDIA: Record<CountrySlug, CountryMedia> = {
  canada: {
    slug: "canada",
    image: "/images/country-canada.jpg",
    alt: "Toronto skyline and CN Tower rising above Lake Ontario along a tree-lined waterfront promenade at golden hour",
    city: "Toronto & Vancouver",
    coordinates: "43.65° N · CAD",
    region: "North America",
    editorialTag: "Points-based residence & study",
    languageSummary: "English or French (IELTS General, CELPIP, TEF or TCF)",
  },
  "united-kingdom": {
    slug: "united-kingdom",
    image: "/images/country-uk.jpg",
    alt: "Georgian brick architecture beside a classic stone bridge over the River Thames with the modern London skyline in late afternoon light",
    city: "London & Manchester",
    coordinates: "51.50° N · GBP",
    region: "Europe",
    editorialTag: "Employer sponsorship & healthcare",
    languageSummary: "English (IELTS for UKVI, OET for healthcare, or approved degree)",
  },
  australia: {
    slug: "australia",
    image: "/images/country-australia.jpg",
    alt: "Sydney Harbour with turquoise water, ferries, the Opera House, Harbour Bridge and sunlit sandstone coastline",
    city: "Sydney & Melbourne",
    coordinates: "33.86° S · AUD",
    region: "Oceania",
    editorialTag: "Skilled points & employer visas",
    languageSummary: "English (IELTS, PTE Academic, TOEFL or OET)",
  },
  "new-zealand": {
    slug: "new-zealand",
    image: "/images/country-new-zealand.jpg",
    alt: "Auckland waterfront skyline and Sky Tower framed by deep blue Waitemata Harbour and lush green volcanic hills",
    city: "Auckland & Wellington",
    coordinates: "36.85° S · NZD",
    region: "Oceania",
    editorialTag: "Accredited employers & Green List",
    languageSummary: "English (IELTS 6.5 overall for main residence routes)",
  },
  germany: {
    slug: "germany",
    image: "/images/country-germany.jpg",
    alt: "Berlin riverfront promenade along the Spree showing classic European sandstone architecture alongside modern glass buildings",
    city: "Berlin & Munich",
    coordinates: "52.52° N · EUR",
    region: "European Union",
    editorialTag: "EU Blue Card & Opportunity Card",
    languageSummary: "English (B2+) or German (A1 to B1 depending on visa)",
  },
};
