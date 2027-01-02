"use client";

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Mail,
  UserCheck,
} from "lucide-react";

const TIMELINE_PHASES = [
  {
    id: "brief",
    window: "Early planning",
    title: "Brief & Shortlist",
    owner: "You + Studio",
    startPct: 0,
    widthPct: 24,
    handles: "Structures date, city, guest count, budget split & matching venues.",
    approval: "Approve your top venue & service preferences.",
  },
  {
    id: "quotes",
    window: "Quote review",
    title: "Quotes & Review",
    owner: "Eventalogy Team",
    startPct: 20,
    widthPct: 24,
    handles: "Single approval gate checks capacity, scope & tax-clear quotes side by side.",
    approval: "Approve your clear plan & choose how to pay.",
  },
  {
    id: "prod",
    window: "Production prep",
    title: "Production & Layout",
    owner: "Production Partners",
    startPct: 42,
    widthPct: 26,
    handles: "Exit widths, stage rigging, power backup, decor mockups & tech rider.",
    approval: "Release the production milestone once setup looks right.",
  },
  {
    id: "dday",
    window: "Event day",
    title: "Live Execution",
    owner: "Coordinator",
    startPct: 66,
    widthPct: 18,
    handles: "Vendor load-in, sound check, guest entry flow & live event-day checklist.",
    approval: "Enjoy the event while your coordinator runs cues.",
  },
  {
    id: "wrap",
    window: "Wrap-up",
    title: "Wrap & Settlement",
    owner: "You + milestone ledger",
    startPct: 82,
    widthPct: 18,
    handles: "Completion checklist, invoices & clean closeout inside one workspace.",
    approval: "Confirm completion to settle any remaining balance.",
  },
];

const FAQS = [
  {
    q: "What payment models does Eventalogy support?",
    a: "You can choose from 4 flexible payment schedules at checkout: 80-20 (80% booking, 20% completion), 30-50-20 (30% booking, 50% production, 20% completion), 50-50 (50% booking, 50% completion), or 100% at once.",
  },
  {
    q: "Will I get spam calls from random vendors after sharing a brief?",
    a: "No. Your brief stays inside your account and only goes to venues or vendors after you approve the plan and the review gate passes. You compare quotes inside one workspace instead of sharing your phone number across directories.",
  },
  {
    q: "Are venue and partner details checked before I pay?",
    a: "Listings are added from details shared by venues and partners. A verified badge means our admin team reviewed submitted documents at that time — it is not a government certificate or a guarantee of quality or safety. Availability, pricing, documents and terms can change, so confirm them directly with the venue or partner and get written quotes before paying any advance.",
  },
  {
    q: "Can I book just a venue or a single vendor instead of a full package?",
    a: "Yes. Use the catalog to browse and shortlist individual venues, decor studios, photographers, or production crews — or open the planning studio when you want the whole event stitched together.",
  },
  {
    q: "Who handles issues or delays on event day?",
    a: "A dedicated on-ground coordinator oversees load-in, sound and lighting checks, guest entry flow, and vendor timelines from one live checklist so you aren't firefighting calls.",
  },
];

export function PlanningRoadmap({ onOpenOutreach }: { onOpenOutreach: () => void }) {
  const [phaseIdx, setPhaseIdx] = useState(0);
  const currentPhase = TIMELINE_PHASES[phaseIdx];

  return (
    <section className="border-t border-ink/10 bg-surface py-11 sm:py-16 lg:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div className="max-w-2xl space-y-4">
            <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.18em] text-accent-dark">
              <CalendarClock className="h-3.5 w-3.5" />
              How it works
            </p>
            <h2 className="font-display text-3xl font-extrabold tracking-[-0.035em] text-textPrimary sm:text-4xl lg:text-[2.75rem] lg:leading-[1.08]">
              From first brief to event day
            </h2>
            <p className="text-sm text-textSecondary sm:text-base">
              A typical timeline — click any stage to see what we handle and what you approve.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenOutreach}
            className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-full border border-ink/15 bg-background px-5 py-2.5 text-xs font-bold text-textPrimary transition hover:border-accent md:self-auto"
          >
            <Mail className="h-3.5 w-3.5 text-accent-dark" />
            <span>Read sample outreach</span>
          </button>
        </div>

        {/* Open-canvas Gantt Timeline (no outer box wrapper) */}
        <div className="mt-14">
          <div className="space-y-2.5 sm:space-y-4">
            {TIMELINE_PHASES.map((phase, idx) => {
              const active = idx === phaseIdx;
              return (
                <button
                  key={phase.id}
                  type="button"
                  onClick={() => setPhaseIdx(idx)}
                  className={`group grid w-full grid-cols-1 items-center gap-1.5 rounded-xl px-3 py-2 text-left transition sm:grid-cols-12 sm:gap-4 ${
                    active ? "bg-white shadow-sm ring-1 ring-accent/50" : "hover:bg-white/60"
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2 sm:col-span-3 sm:block">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-accent-dark">
                      {phase.window}
                    </span>
                    <p className="text-xs font-bold text-textPrimary sm:text-sm">{phase.title}</p>
                  </div>
                  <div className="relative h-4 rounded-full bg-surfaceElevated sm:col-span-7 sm:h-7">
                    <motion.div
                      initial={{ scaleX: 0 }}
                      whileInView={{ scaleX: 1 }}
                      viewport={{ once: true, amount: 0.4 }}
                      transition={{ duration: 0.65, delay: idx * 0.08, ease: [0.22, 1, 0.36, 1] }}
                      style={{
                        left: `${phase.startPct}%`,
                        width: `${phase.widthPct}%`,
                        transformOrigin: "left",
                      }}
                      className={`absolute bottom-1 top-1 flex items-center justify-center rounded-full px-2 text-[10px] font-bold transition ${
                        active
                          ? "bg-ink text-accent shadow-sm"
                          : "bg-accent/80 text-white group-hover:bg-ink"
                      }`}
                    >
                      <span className="hidden truncate md:inline">{phase.owner}</span>
                    </motion.div>
                  </div>
                  <div className="hidden text-right text-[11px] font-semibold text-textMuted sm:col-span-2 sm:block">
                    {active ? <span className="text-emerald-700">Selected</span> : phase.owner}
                  </div>
                </button>
              );
            })}
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={currentPhase.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.25 }}
              className="mt-6 grid grid-cols-1 gap-4 rounded-2xl bg-ink p-5 text-white md:grid-cols-2"
            >
              <div>
                <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-accent">
                  <UserCheck className="h-3.5 w-3.5" />
                  What Eventalogy handles ({currentPhase.window})
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-white/85">
                  {currentPhase.handles}
                </p>
              </div>
              <div className="border-t border-white/10 pt-4 md:border-l md:border-t-0 md:pl-5 md:pt-0">
                <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Your approval
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-white/85">
                  {currentPhase.approval}
                </p>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}

export function TrustFaq() {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <section className="border-t border-ink/10 bg-surface py-11 sm:py-16 lg:py-24">
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-7 px-4 sm:gap-10 sm:px-6 lg:grid-cols-12 lg:gap-16 lg:px-8">
        <div className="lg:col-span-4">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent-dark">
            Common questions
          </p>
          <h2 className="mt-2 font-display text-3xl font-extrabold tracking-[-0.035em] text-textPrimary sm:text-4xl">
            Clear answers before you start
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-textSecondary">
            Straight details on the 4 payment models, partner listings, spam protection and event-day support.
          </p>
          <Link
            href="/support#faqs"
            className="mt-5 inline-flex items-center gap-1.5 text-sm font-bold text-accent-dark hover:text-textPrimary"
          >
            View all FAQs <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="divide-y divide-borderLight overflow-hidden rounded-[1.6rem] border border-ink/10 bg-background lg:col-span-8">
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q} className="bg-white">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left transition hover:bg-background/60"
                >
                  <span className="font-display text-sm font-bold text-textPrimary sm:text-base">
                    {item.q}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-accent-dark transition-transform duration-300 ${
                      isOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.25, ease: "easeOut" }}
                      className="overflow-hidden"
                    >
                      <p className="px-6 pb-5 text-sm leading-relaxed text-textSecondary">
                        {item.a}
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
