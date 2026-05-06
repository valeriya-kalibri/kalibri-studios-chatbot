import { AppHeader } from "@/components/layout/app-header";
import { AppFooter } from "@/components/layout/app-footer";
import { createClient } from "@/lib/supabase/server";
import { HeroCTA } from "@/components/get-started-cta";
import { BarChart3 } from "lucide-react";

export default async function WelcomePage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  const isAuthed = !!auth.user;
  const params = await searchParams;
  const wasCancelled = params.cancelled === "1";

  return (
    <div className="min-h-screen bg-white flex flex-col">
      <AppHeader />

      {wasCancelled && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-3 text-center text-sm text-amber-800">
          Your account has been cancelled. Log back in any time to reactivate it.
        </div>
      )}

      {/* Hero — same blue as header so they merge without a seam */}
      <section className="bg-primary text-white pt-8 pb-12 px-4">
        <div className="mx-auto max-w-3xl text-center space-y-4">
          <h1 className="text-xl md:text-2xl font-bold uppercase tracking-wide leading-snug">
            Turn Website Visitors Into Leads. 24/7. Automatically.
          </h1>
          <p className="text-white/80 text-sm md:text-base max-w-lg mx-auto">
            Kali greets every visitor, answers their questions, and captures their contact info — so you never miss a potential client, day or night.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4 pt-1">
            <HeroCTA isAuthed={isAuthed} />
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-6xl px-4">
        {/* Pitch section */}
        <section className="pt-10 pb-6 text-center space-y-3 max-w-3xl mx-auto">
            <p className="text-sm text-muted-foreground">
              Most businesses lose website visitors before anyone on their team knows they existed.
            </p>
            <p className="text-sm text-muted-foreground">
              A potential client lands on your page, looks around, gets no response, and moves on.
              No call. No form submission. No trace they were ever there.
            </p>
            <p className="text-sm font-semibold text-foreground">
              Kali changes that.
            </p>
            <p className="text-sm text-muted-foreground">
              The moment a visitor arrives on your website, Kali opens a conversation — naturally,
              like a front desk assistant who&apos;s always at their desk. It answers questions about
              your business, learns what the visitor needs, and collects their contact information
              before they leave.
            </p>
            <p className="text-sm text-muted-foreground">
              When someone&apos;s ready to talk, Kali sends your team an instant alert and offers to
              book a call on the spot.
            </p>
            <p className="text-sm font-medium text-foreground">
              No forms. No hold times. No missed opportunities.
            </p>
            <p className="text-sm text-muted-foreground">
              Your website gets traffic. Kali makes sure it turns into conversations.
            </p>
        </section>

        {/* Feature card */}
        <section className="pt-4 pb-12">
          <div className="rounded-xl border bg-white p-6 shadow-sm space-y-3 max-w-lg mx-auto">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
                <BarChart3 className="h-5 w-5 text-primary" />
              </div>
              <div className="text-base font-bold text-foreground">Full Lead Capture System</div>
            </div>
            <p className="text-sm text-muted-foreground">
              Get a fully installed, branded chatbot on your website — with a real-time lead dashboard, instant alerts, and 24/7 automated intake. No tech team required.
            </p>
          </div>
        </section>

        {/* Info cards */}
        <section className="pb-20 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {/* Why this exists */}
          <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-5 shadow-sm space-y-3">
            <div className="text-xs font-bold uppercase tracking-widest text-primary">Why this exists</div>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li className="flex gap-2"><span className="text-primary/50 shrink-0">·</span>Most visitors leave without reaching out — no call, no form, no trace they were ever there</li>
              <li className="flex gap-2"><span className="text-primary/50 shrink-0">·</span>Contact forms have high abandon rates — people get distracted and never hit submit</li>
              <li className="flex gap-2"><span className="text-primary/50 shrink-0">·</span>Businesses lose leads after hours — no one is watching the inbox at midnight</li>
              <li className="flex gap-2"><span className="text-primary/50 shrink-0">·</span>Every unanswered visitor is revenue that went to a competitor who responded faster</li>
            </ul>
          </div>

          {/* Who it's for */}
          <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-5 shadow-sm space-y-3">
            <div className="text-xs font-bold uppercase tracking-widest text-primary">Who it&apos;s for</div>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li className="flex gap-2"><span className="text-primary/50 shrink-0">·</span>Service businesses that rely on inbound leads from their website</li>
              <li className="flex gap-2"><span className="text-primary/50 shrink-0">·</span>Agencies and consultants who want a smarter, always-on first touchpoint</li>
              <li className="flex gap-2"><span className="text-primary/50 shrink-0">·</span>Any business that wants to convert more of the traffic they&apos;re already getting</li>
              <li className="flex gap-2"><span className="text-primary/50 shrink-0">·</span>Teams who are tired of losing warm leads to slow or missed follow-up</li>
            </ul>
          </div>

          {/* How it works */}
          <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-5 shadow-sm space-y-3">
            <div className="text-xs font-bold uppercase tracking-widest text-primary">How it works</div>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li className="flex gap-2"><span className="text-primary/50 shrink-0">·</span>Visitor lands on your site — Kali appears immediately and opens a conversation</li>
              <li className="flex gap-2"><span className="text-primary/50 shrink-0">·</span>It answers questions about your business using your own knowledge base</li>
              <li className="flex gap-2"><span className="text-primary/50 shrink-0">·</span>It collects the visitor&apos;s name, phone, and email naturally — through conversation, not a form</li>
              <li className="flex gap-2"><span className="text-primary/50 shrink-0">·</span>You get an instant alert and everything is logged in your dashboard</li>
            </ul>
          </div>

          {/* What you get */}
          <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-5 shadow-sm space-y-3">
            <div className="text-xs font-bold uppercase tracking-widest text-primary">What you get</div>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li className="flex gap-2"><span className="text-primary/50 shrink-0">·</span>A branded AI chatbot installed on your website — no tech team required</li>
              <li className="flex gap-2"><span className="text-primary/50 shrink-0">·</span>Lead capture around the clock — weekends and after hours included</li>
              <li className="flex gap-2"><span className="text-primary/50 shrink-0">·</span>Instant SMS alerts when a visitor is ready to connect</li>
              <li className="flex gap-2"><span className="text-primary/50 shrink-0">·</span>A lead dashboard with contact info, conversation history, and follow-up tracking</li>
              <li className="flex gap-2"><span className="text-primary/50 shrink-0">·</span>More conversions from the traffic you&apos;re already paying for</li>
            </ul>
          </div>
        </section>
      </main>
      <AppFooter />
    </div>
  );
}