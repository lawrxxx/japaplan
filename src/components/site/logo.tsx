import Link from "next/link";

export function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight text-navy-950" aria-label="JapaPlan home">
      <span className="grid size-7 place-items-center rounded-lg bg-navy-950 text-white">
        <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M4 17 L10 11 L14 15 L20 7" />
          <path d="M15 7h5v5" />
        </svg>
      </span>
      <span className="text-[17px]">
        Japa<span className="text-brand-600">Plan</span>
      </span>
    </Link>
  );
}
