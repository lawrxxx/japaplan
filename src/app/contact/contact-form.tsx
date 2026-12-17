"use client";

import { useState } from "react";
import { CheckCircle2, Loader2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert } from "@/components/ui/alert";

type Topic = "payment" | "refund" | "report" | "data-error" | "privacy" | "other";

export function ContactForm() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [topic, setTopic] = useState<Topic>("payment");
  const [reference, setReference] = useState("");
  const [message, setMessage] = useState("");
  const [website, setWebsite] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (name.trim().length < 2) {
      setError("Please enter your name.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      setError("Please enter a valid email address so we can reply to you.");
      return;
    }
    if (message.trim().length < 10) {
      setError("Please write a short description of your question or issue (at least 10 characters).");
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim().toLowerCase(),
          topic,
          reference: reference.trim(),
          message: message.trim(),
          website,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string; error?: string };
      if (!res.ok || !body.ok) {
        setError(body.error || "Could not send your message right now. Please try again shortly.");
      } else {
        setSuccess(body.message || "Your message has been received. We will reply within 1 to 2 business days.");
        setMessage("");
        setReference("");
      }
    } catch {
      setError("Network error while sending your message. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {/* Hidden honeypot for spam bots */}
      <div className="hidden" aria-hidden="true">
        <Label htmlFor="contact-website">Website</Label>
        <Input
          id="contact-website"
          tabIndex={-1}
          autoComplete="off"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="contact-name">Your name</Label>
          <Input
            id="contact-name"
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Tunde Adeyemi"
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="contact-email">Your email address</Label>
          <Input
            id="contact-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            required
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="contact-topic">What is this about?</Label>
          <NativeSelect id="contact-topic" value={topic} onChange={(e) => setTopic(e.target.value as Topic)}>
            <option value="payment">Payment or report unlock issue</option>
            <option value="refund">Refund request</option>
            <option value="report">Report link or email delivery</option>
            <option value="data-error">Outdated immigration fee or rule</option>
            <option value="privacy">Privacy or data deletion request</option>
            <option value="other">General question</option>
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="contact-ref">Payment or report reference (optional)</Label>
          <Input
            id="contact-ref"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder="e.g. jp-ps-..., chk_..., jp-cry-..."
            maxLength={120}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="contact-message">How can we help?</Label>
        <textarea
          id="contact-message"
          rows={5}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Tell us what happened. Never share passwords, card numbers, wallet seed phrases or passport scans."
          maxLength={2000}
          required
          className="w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-navy-950 placeholder:text-muted/70 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20"
        />
      </div>

      {error && (
        <Alert variant="danger" role="alert">
          <p>{error}</p>
        </Alert>
      )}
      {success && (
        <Alert variant="success" role="status">
          <p className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
            <span>{success}</span>
          </p>
        </Alert>
      )}

      <Button type="submit" variant="brand" size="lg" disabled={busy} className="w-full sm:w-auto">
        {busy ? (
          <>
            <Loader2 className="animate-spin" /> Sending message...
          </>
        ) : (
          <>
            <Send /> Send support message
          </>
        )}
      </Button>
    </form>
  );
}
