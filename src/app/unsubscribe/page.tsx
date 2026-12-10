"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { PageHeader, Section } from "@/components/site/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

function UnsubscribeBody() {
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const [status, setStatus] = useState<"loading" | "done" | "error">(token ? "loading" : "error");
  const [message, setMessage] = useState(token ? "" : "Missing unsubscribe link token.");

  useEffect(() => {
    if (!token) return;
    fetch("/api/leads/unsubscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    })
      .then(async (res) => {
        const body = (await res.json()) as { ok?: boolean; message?: string; error?: string };
        if (res.ok && body.ok) {
          setStatus("done");
          setMessage(body.message || "You have been unsubscribed from JapaPlan marketing updates.");
        } else {
          setStatus("error");
          setMessage(body.error || "Could not process this unsubscribe link.");
        }
      })
      .catch(() => {
        setStatus("error");
        setMessage("Network error. Please refresh and try again.");
      });
  }, [token]);

  return (
    <Card className="mx-auto max-w-lg text-center">
      <CardHeader>
        <div className="mx-auto mb-2 grid size-12 place-items-center rounded-full bg-surface">
          {status === "loading" && <Loader2 className="size-6 animate-spin text-brand-600" />}
          {status === "done" && <CheckCircle2 className="size-6 text-brand-600" />}
          {status === "error" && <XCircle className="size-6 text-danger-600" />}
        </div>
        <CardTitle>
          {status === "loading" && "Updating your preferences..."}
          {status === "done" && "You are unsubscribed"}
          {status === "error" && "Could not update preferences"}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm leading-relaxed text-muted">{message}</p>
        <Button asChild variant="outline">
          <Link href="/">Return to JapaPlan</Link>
        </Button>
      </CardContent>
    </Card>
  );
}

export default function UnsubscribePage() {
  return (
    <>
      <PageHeader
        eyebrow="Communication preferences"
        eyebrowAccent="none"
        title="Manage your JapaPlan updates"
        description="Stop marketing emails or WhatsApp messages at any time."
      />
      <Section>
        <Suspense fallback={<div className="mx-auto h-52 max-w-lg animate-pulse rounded-2xl bg-surface" />}>
          <UnsubscribeBody />
        </Suspense>
      </Section>
    </>
  );
}
