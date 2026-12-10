import { CheckCircle2, Compass, FileText, Flag, MapPin, Route, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";

export type SectionAccent =
  | "dot"
  | "number"
  | "destinations"
  | "location"
  | "pathway"
  | "cost"
  | "eligibility"
  | "document"
  | "roadmap"
  | "none";

const ACCENT_ICON: Partial<Record<SectionAccent, React.ComponentType<{ className?: string }>>> = {
  destinations: Compass,
  location: MapPin,
  pathway: Route,
  cost: Wallet,
  eligibility: CheckCircle2,
  document: FileText,
  roadmap: Flag,
};

/**
 * Editorial section label with a small, content-matched visual accent.
 * Varies naturally by section meaning (compass, route, wallet, check-circle, file, flag,
 * small green/terracotta dot, monospace number marker, or pure typography).
 */
export function SectionEyebrow({
  children,
  tone = "accent",
  accent = "dot",
  marker,
  className,
}: {
  children: React.ReactNode;
  tone?: "accent" | "brand" | "light";
  accent?: SectionAccent;
  marker?: string;
  className?: string;
}) {
  const dotColor =
    tone === "light" ? "bg-accent-200" : tone === "brand" ? "bg-brand-600" : "bg-accent-500";
  const textColor =
    tone === "light" ? "text-accent-100" : tone === "brand" ? "text-brand-700" : "text-accent-600";
  const iconColor =
    tone === "light" ? "text-accent-200" : tone === "brand" ? "text-brand-600" : "text-accent-600";
  const Icon = ACCENT_ICON[accent];

  return (
    <p className={cn("inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.13em]", textColor, className)}>
      {accent === "dot" && <span className={cn("size-1.5 shrink-0 rounded-full", dotColor)} aria-hidden />}
      {accent === "number" && marker && (
        <span className={cn("font-mono text-[11px] font-semibold tracking-normal opacity-80", iconColor)} aria-hidden>
          {marker}
        </span>
      )}
      {Icon && <Icon className={cn("size-3.5 shrink-0", iconColor)} aria-hidden />}
      <span>{children}</span>
    </p>
  );
}

/** Refined passport/coordinate identifier stamp for destination cards and guides. */
export function DestinationStamp({
  code,
  coordinates,
  className,
}: {
  code: string;
  coordinates?: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border border-white/25 bg-navy-950/75 px-2.5 py-1 font-mono text-[11px] font-medium tracking-wider text-white backdrop-blur-sm",
        className,
      )}
    >
      <MapPin className="size-3 text-accent-200" />
      <span>{code}</span>
      {coordinates && <span className="text-white/70">{coordinates}</span>}
    </span>
  );
}

/**
 * Subtle editorial relocation route graphic connecting West Africa to the 5 supported destinations.
 * Pure SVG, crisp at every density, respects the restrained editorial palette.
 */
export function RouteArcGraphic({ className }: { className?: string }) {
  return (
    <div className={cn("relative overflow-hidden rounded-2xl border bg-navy-950 p-5 text-white", className)}>
      <div className="mb-3 flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-white/60">
        <span className="inline-flex items-center gap-1.5">
          <Compass className="size-3.5 text-accent-200" /> 5 Destination Corridors
        </span>
        <span>CA · UK · AU · NZ · DE</span>
      </div>
      <svg viewBox="0 0 560 150" className="h-auto w-full" fill="none" role="img" aria-label="Relocation route lines connecting to Canada, the United Kingdom, Germany, Australia and New Zealand">
        {/* Subtle latitude guides */}
        <line x1="0" y1="38" x2="560" y2="38" stroke="rgba(255,255,255,0.07)" strokeDasharray="3 5" />
        <line x1="0" y1="78" x2="560" y2="78" stroke="rgba(255,255,255,0.07)" strokeDasharray="3 5" />
        <line x1="0" y1="118" x2="560" y2="118" stroke="rgba(255,255,255,0.07)" strokeDasharray="3 5" />

        {/* Arcs from origin (255, 114) to CA (75, 42), UK (238, 34), DE (295, 38), AU (455, 108), NZ (515, 122) */}
        <path d="M255 114 Q155 48 75 42" stroke="#A5DCC3" strokeWidth="1.5" strokeDasharray="4 4" />
        <path d="M255 114 Q236 70 238 34" stroke="#EEC2AA" strokeWidth="1.7" strokeDasharray="4 4" />
        <path d="M255 114 Q282 70 295 38" stroke="#A5DCC3" strokeWidth="1.5" strokeDasharray="4 4" />
        <path d="M255 114 Q360 58 455 108" stroke="#EEC2AA" strokeWidth="1.5" strokeDasharray="4 4" />
        <path d="M255 114 Q395 40 515 122" stroke="#A5DCC3" strokeWidth="1.4" strokeDasharray="4 4" />

        {/* Origin marker */}
        <circle cx="255" cy="114" r="5" fill="#C86432" />
        <circle cx="255" cy="114" r="10" stroke="#C86432" strokeOpacity="0.4" strokeWidth="1.5" />
        <text x="255" y="138" textAnchor="middle" fill="rgba(255,255,255,0.75)" fontSize="10" fontFamily="monospace">START</text>

        {/* Destination pins */}
        {[
          { x: 75, y: 42, code: "CANADA", dx: 0, dy: -12 },
          { x: 238, y: 34, code: "UK", dx: 0, dy: -12 },
          { x: 295, y: 38, code: "GERMANY", dx: 18, dy: -12 },
          { x: 455, y: 108, code: "AUSTRALIA", dx: 0, dy: -12 },
          { x: 515, y: 122, code: "NZ", dx: 0, dy: 18 },
        ].map((pin) => (
          <g key={pin.code}>
            <circle cx={pin.x} cy={pin.y} r="4" fill="#FFFFFF" />
            <circle cx={pin.x} cy={pin.y} r="7.5" stroke="#158262" strokeWidth="1.5" />
            <text
              x={pin.x + pin.dx}
              y={pin.y + pin.dy}
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="9.5"
              fontWeight="600"
              fontFamily="monospace"
              letterSpacing="0.08em"
            >
              {pin.code}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
