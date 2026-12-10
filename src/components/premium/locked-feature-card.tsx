"use client";

import Link from "next/link";
import { ArrowRight, Check, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface LockedFeatureCardProps {
  badge?: string;
  title: string;
  description: string;
  highlights: string[];
  ctaLabel?: string;
}

/**
 * Editorial locked preview card used across standalone planning tools so visitors
 * get a useful starting preview while reserving detailed breakdowns, full checklists,
 * and step-by-step roadmaps for the ₦3,000 one-time Full Migration Report.
 */
export function LockedFeatureCard({
  badge = "Included in Full Migration Report",
  title,
  description,
  highlights,
  ctaLabel = "Unlock my full report for ₦3,000",
}: LockedFeatureCardProps) {
  return (
    <Card className="overflow-hidden border-navy-950/15 bg-gradient-to-br from-white via-white to-surface shadow-[var(--shadow-raised)]">
      <CardHeader className="border-b bg-surface/60">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="brand" className="gap-1.5">
            <Lock className="size-3" /> {badge}
          </Badge>
          <span className="text-xs font-medium text-muted">₦3,000 one-time · No subscription</span>
        </div>
        <CardTitle className="font-display mt-2 text-xl sm:text-2xl">{title}</CardTitle>
        <CardDescription className="text-sm text-navy-800">{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5 pt-5">
        <ul className="grid gap-2.5 sm:grid-cols-2">
          {highlights.map((item) => (
            <li key={item} className="flex items-start gap-2 text-sm text-navy-900">
              <Check className="mt-0.5 size-4 shrink-0 text-brand-600" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Button asChild size="lg" variant="brand">
            <Link href="/checkout?product=bundle">
              {ctaLabel} <ArrowRight />
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/eligibility">Start with my free report</Link>
          </Button>
        </div>
        <p className="text-xs text-muted">
          Already paid?{" "}
          <Link href="/settings" className="font-medium text-brand-700 hover:underline">
            Restore access with your payment reference
          </Link>
          .
        </p>
      </CardContent>
    </Card>
  );
}
