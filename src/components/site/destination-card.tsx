import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { Country, Pathway } from "@/lib/types";
import { COUNTRY_MEDIA } from "@/data/country-media";
import { DestinationStamp } from "./brand-visuals";
import { cn } from "@/lib/utils";

export function DestinationCard({
  country,
  pathways,
  featured = false,
}: {
  country: Country;
  pathways: Pathway[];
  featured?: boolean;
}) {
  const media = COUNTRY_MEDIA[country.slug];
  return (
    <Link
      href={`/countries/${country.slug}`}
      className={cn(
        "group card-interactive relative flex flex-col overflow-hidden rounded-2xl border bg-white shadow-[var(--shadow-card)]",
        featured && "md:col-span-2",
      )}
    >
      <div className={cn("relative w-full overflow-hidden bg-navy-900", featured ? "aspect-[16/9] md:aspect-[21/10]" : "aspect-[4/3]")}>
        <Image
          src={media.image}
          alt={media.alt}
          fill
          sizes={featured ? "(max-width: 768px) 100vw, 66vw" : "(max-width: 768px) 100vw, 33vw"}
          className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-navy-950/80 via-navy-950/20 to-transparent" />
        <div className="absolute left-4 top-4">
          <DestinationStamp code={country.code} coordinates={media.coordinates} />
        </div>
        <div className="absolute inset-x-4 bottom-4 flex items-end justify-between gap-3 text-white">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-accent-200">{media.city}</p>
            <h3 className="font-display mt-0.5 text-2xl font-semibold tracking-tight text-white">{country.name}</h3>
          </div>
          <span className="hidden rounded-full bg-white/15 px-3 py-1 text-xs font-medium text-white backdrop-blur-sm sm:inline-block">
            {pathways.length} visa options
          </span>
        </div>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <p className="text-sm leading-relaxed text-muted">{country.overview}</p>
        <div className="mt-4 flex flex-wrap gap-1.5">
          {pathways.slice(0, 3).map((p) => (
            <span key={p.slug} className="rounded-lg bg-surface px-2.5 py-1 text-xs font-medium text-navy-800">
              {p.shortName}
            </span>
          ))}
        </div>
        <div className="mt-5 flex items-center justify-between border-t pt-3.5 text-sm font-medium text-brand-700">
          <span>Explore {country.name}</span>
          <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-1" />
        </div>
      </div>
    </Link>
  );
}
