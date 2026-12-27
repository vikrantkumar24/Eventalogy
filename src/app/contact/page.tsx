"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
} from "lucide-react";
import { COMPANY_INFO } from "@/data/legacySiteData";
import PageHero from "@/components/PageHero";

const WHATSAPP_NUMBER = "918000093812";

export default function ContactPage() {
  const [submitted, setSubmitted] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    phone: "",
    eventType: "Wedding",
    city: "",
    message: "",
  });

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const cleanName = formData.name.trim();
    const cleanEmail = formData.email.trim();
    const cleanPhone = formData.phone.trim();
    const cleanCity = formData.city.trim();
    const cleanMessage = formData.message.trim().slice(0, 1000);

    if (cleanName.length < 2) {
      setFormError("Please enter your name (at least 2 characters).");
      return;
    }
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setFormError("Please enter a valid email address.");
      return;
    }
    if (cleanPhone) {
      const digits = cleanPhone.replace(/\D/g, "");
      if (!/^[+\d\s().-]+$/.test(cleanPhone) || digits.length < 7 || digits.length > 15) {
        setFormError("Please enter a valid phone number (7–15 digits).");
        return;
      }
    }
    setFormError(null);

    const lines = [
      "Hi Eventalogy! I'd like help planning an event.",
      `Name: ${cleanName}`,
      cleanEmail ? `Email: ${cleanEmail}` : "",
      cleanPhone ? `Phone: ${cleanPhone}` : "",
      `Event type: ${formData.eventType}`,
      cleanCity ? `City: ${cleanCity}` : "",
      cleanMessage ? `Details: ${cleanMessage}` : "",
    ].filter(Boolean);
    const text = encodeURIComponent(lines.join("\n"));
    window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${text}`, "_blank", "noopener,noreferrer");
    setSubmitted(true);
  };

  const inputClass =
    "w-full rounded-xl border border-borderLight bg-background px-3.5 py-2.5 text-sm text-textPrimary placeholder:text-textMuted focus:border-brand-gold focus:bg-surface focus:outline-none";
  const labelClass = "mb-1.5 block text-sm font-semibold text-textPrimary";

  return (
    <div className="bg-background text-textPrimary">
      <PageHero
        eyebrow="Contact"
        title="Talk to the Eventalogy team"
        subtitle="Planning an event, listing a venue, or already have a booking? Send us a message on WhatsApp and we'll reply there."
      />

      <section className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-20">
        <div className="space-y-5 lg:col-span-5">
          <div className="rounded-2xl border border-borderLight bg-surface p-6">
            <h2 className="text-lg font-bold text-textPrimary">Eventalogy</h2>
            <div className="mt-4 space-y-4 text-sm text-textSecondary">
              <div className="flex items-start gap-3">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-goldDark" />
                <span>{COMPANY_INFO.address}</span>
              </div>
              <div className="flex items-center gap-3">
                <Phone className="h-4 w-4 shrink-0 text-brand-goldDark" />
                <a
                  href={`https://wa.me/${WHATSAPP_NUMBER}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-textPrimary hover:text-brand-goldDark"
                >
                  +91 80000 93812 (WhatsApp)
                </a>
              </div>
              <div className="flex items-center gap-3">
                <Mail className="h-4 w-4 shrink-0 text-brand-goldDark" />
                <a
                  href="mailto:contact@eventalogy.com"
                  className="font-semibold text-textPrimary hover:text-brand-goldDark"
                >
                  contact@eventalogy.com
                </a>
              </div>
              <div className="flex items-center gap-3">
                <Mail className="h-4 w-4 shrink-0 text-brand-goldDark" />
                <a
                  href="mailto:support@eventalogy.com"
                  className="font-semibold text-textPrimary hover:text-brand-goldDark"
                >
                  support@eventalogy.com
                </a>
              </div>
              <div className="flex items-center gap-3">
                <Mail className="h-4 w-4 shrink-0 text-brand-goldDark" />
                <a
                  href="mailto:partners@eventalogy.com"
                  className="font-semibold text-textPrimary hover:text-brand-goldDark"
                >
                  partners@eventalogy.com
                </a>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-borderLight bg-surface p-6">
            <h2 className="text-base font-bold text-textPrimary">Prefer to start planning now?</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-textSecondary">
              Start with a quick brief or open the planning studio and review venue and vendor
              options at your own pace.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link
                href="/#quick-brief"
                className="inline-flex items-center gap-2 rounded-full bg-ink px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-accent-dark"
              >
                <span>Plan your event</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/app"
                className="inline-flex items-center gap-2 rounded-full border border-ink/15 bg-white px-5 py-2.5 text-sm font-bold text-textPrimary transition-colors hover:border-ink/35"
              >
                <span>Open the studio</span>
              </Link>
            </div>
          </div>

          <div className="rounded-2xl border border-borderLight bg-surface p-6 text-sm leading-relaxed text-textSecondary">
            We use your details only to reply to this enquiry. See our{" "}
            <Link href="/privacy" className="font-semibold text-brand-goldDark hover:underline">
              privacy policy
            </Link>
            .
          </div>
        </div>

        <div className="lg:col-span-7">
          <div className="rounded-2xl border border-borderLight bg-surface p-6 shadow-sm sm:p-8">
            {submitted ? (
              <div className="space-y-4 py-10 text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
                  <CheckCircle2 className="h-7 w-7" />
                </div>
                <h2 className="font-display text-2xl font-bold tracking-tight text-textPrimary">
                  Almost there — press send in WhatsApp
                </h2>
                <p className="mx-auto max-w-md text-sm leading-relaxed text-textSecondary">
                  WhatsApp should have opened in a new tab with your details filled in. Nothing is
                  sent until you press send there.
                </p>
                <button
                  type="button"
                  onClick={() => setSubmitted(false)}
                  className="rounded-xl border border-borderLight bg-background px-5 py-2.5 text-sm font-semibold text-textPrimary hover:border-brand-gold"
                >
                  Write another message
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                <div>
                  <h2 className="text-xl font-bold text-textPrimary">Send us a message</h2>
                  <p className="mt-1 text-sm text-textSecondary">
                    We&apos;ll open WhatsApp with your message ready to send.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="contact-name" className={labelClass}>
                      Your name
                    </label>
                    <input
                      id="contact-name"
                      type="text"
                      required
                      placeholder="e.g. Rohan Sharma"
                      value={formData.name}
                      onChange={(event) =>
                        setFormData({ ...formData, name: event.target.value })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="contact-phone" className={labelClass}>
                      Phone / WhatsApp
                    </label>
                    <input
                      id="contact-phone"
                      type="tel"
                      placeholder="+91 98765 43210"
                      value={formData.phone}
                      onChange={(event) =>
                        setFormData({ ...formData, phone: event.target.value })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="contact-email" className={labelClass}>
                      Email
                    </label>
                    <input
                      id="contact-email"
                      type="email"
                      placeholder="you@example.com"
                      value={formData.email}
                      onChange={(event) =>
                        setFormData({ ...formData, email: event.target.value })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="contact-city" className={labelClass}>
                      City
                    </label>
                    <input
                      id="contact-city"
                      type="text"
                      placeholder="e.g. Raipur"
                      value={formData.city}
                      onChange={(event) =>
                        setFormData({ ...formData, city: event.target.value })
                      }
                      className={inputClass}
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="contact-event-type" className={labelClass}>
                    Event type
                  </label>
                  <select
                    id="contact-event-type"
                    value={formData.eventType}
                    onChange={(event) =>
                      setFormData({ ...formData, eventType: event.target.value })
                    }
                    className={inputClass}
                  >
                    <option>Wedding</option>
                    <option>Corporate event</option>
                    <option>Concert or show</option>
                    <option>Birthday or private party</option>
                    <option>Other</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="contact-message" className={labelClass}>
                    Tell us about your event
                  </label>
                  <textarea
                    id="contact-message"
                    rows={4}
                    maxLength={1000}
                    placeholder="Date, number of guests, budget range, and anything else we should know."
                    value={formData.message}
                    onChange={(event) =>
                      setFormData({ ...formData, message: event.target.value })
                    }
                    className={inputClass}
                  />
                </div>

                {formError && (
                  <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                    {formError}
                  </p>
                )}

                <button
                  type="submit"
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-textPrimary px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-brand-goldDark"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>Continue in WhatsApp</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
