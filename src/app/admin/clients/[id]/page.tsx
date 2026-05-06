import Link from "next/link";
import { redirect } from "next/navigation";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
    Building2, MessageSquare, Users, Zap, TrendingUp,
    Calendar, PhoneCall, MinusCircle, MessageCircle,
    Layers, CheckCircle2, WifiOff,
} from "lucide-react";

type Session = {
    created_at: string;
    outcome: string | null;
    action_outcome: string | null;
    lead_phone: string | null;
    inquiry_type: string | null;
};

function pct(n: number, total: number) {
    return total > 0 ? ((n / total) * 100).toFixed(1) : "0.0";
}

function StatCard({
    label, value, sub, icon: Icon, accent = false,
}: {
    label: string; value: string; sub: string;
    icon: React.ComponentType<{ className?: string }>;
    accent?: boolean;
}) {
    return (
        <div className={`rounded-xl border-2 p-4 shadow-sm space-y-3 ${accent ? "border-primary/20 bg-indigo-50" : "border-border bg-white"}`}>
            <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-primary/80">{label}</span>
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10">
                    <Icon className="h-3.5 w-3.5 text-primary" />
                </div>
            </div>
            <div className="text-4xl font-semibold text-primary text-center">{value}</div>
            <div className="text-xs text-muted-foreground">{sub}</div>
        </div>
    );
}

const INTENT_COLORS: Record<string, string> = {
    about_company:    "bg-indigo-400",
    service_inquiry:  "bg-blue-500",
    booking:          "bg-emerald-500",
    talk_to_human:    "bg-purple-500",
    general_question: "bg-slate-400",
    off_topic:        "bg-amber-400",
};

const INTENT_LABELS: Record<string, string> = {
    about_company:    "About Us",
    service_inquiry:  "Service Inquiry",
    booking:          "Booking",
    talk_to_human:    "Talk to Human",
    general_question: "General Question",
    off_topic:        "Off Topic",
};

export default async function AdminClientDetailPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = await params;
    const supabase = await createClient();

    const { data: auth, error: authErr } = await supabase.auth.getUser();
    if (authErr || !auth?.user) redirect("/");

    const { data: me, error: meErr } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", auth.user.id)
        .single();

    if (meErr || me?.role !== "admin") redirect("/dashboard");

    const { data: profile, error: profileErr } = await supabase
        .from("profiles")
        .select("id,business_name,widget_key,widget_enabled,account_status,business_phone,website_url,created_at")
        .eq("id", id)
        .maybeSingle();

    if (profileErr) {
        return (
            <div className="space-y-3">
                <h1 className="text-xl font-semibold text-primary">Client</h1>
                <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
                    Failed to load client: {profileErr.message}
                </div>
            </div>
        );
    }

    if (!profile) notFound();

    const since30 = new Date(Date.now() - 30 * 86400000).toISOString();
    const since7  = new Date(Date.now() -  7 * 86400000).toISOString();

    const { data: sessionsData, error: sessionsErr } = await supabase
        .from("chat_sessions")
        .select("created_at,outcome,action_outcome,lead_phone,inquiry_type")
        .eq("client_id", id)
        .gte("created_at", since30)
        .order("created_at", { ascending: false });

    if (sessionsErr) {
        return (
            <div className="space-y-3">
                <h1 className="text-xl font-semibold text-primary">{profile.business_name ?? "Client"}</h1>
                <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
                    Failed to load sessions: {sessionsErr.message}
                </div>
            </div>
        );
    }

    const sessions: Session[] = (sessionsData ?? []) as Session[];

    // Metrics
    let s7 = 0, l7 = 0, s30 = 0, l30 = 0;
    let contactCaptured = 0, bookingLinkSent = 0, bookingConfirmed = 0, callbackRequested = 0, abandoned = 0;
    const intentCounts: Record<string, number> = {};

    for (const s of sessions) {
        s30++;
        if (s.lead_phone) l30++;
        if (s.created_at >= since7) { s7++; if (s.lead_phone) l7++; }

        if (s.outcome === "contact_captured")   contactCaptured++;
        if (s.outcome === "booking_link_sent")  bookingLinkSent++;
        if (s.outcome === "booking_confirmed")  bookingConfirmed++;
        if (s.action_outcome === "callback_requested") callbackRequested++;
        if (s.outcome === "abandoned")          abandoned++;

        const k = s.inquiry_type ?? "other";
        intentCounts[k] = (intentCounts[k] ?? 0) + 1;
    }

    const rate30 = s30 > 0 ? ((l30 / s30) * 100).toFixed(1) + "%" : "—";
    const rate7  = s7  > 0 ? ((l7  / s7)  * 100).toFixed(0) + "%" : "—";

    const widgetOn = profile.widget_enabled !== false && !!profile.widget_key;
    const active   = profile.account_status !== "cancelled";

    const outcomeCards = [
        { label: "Contact Captured",   value: contactCaptured,   icon: Zap,          color: "text-emerald-600", bg: "bg-emerald-50", border: "border-emerald-100" },
        { label: "Booking Confirmed",  value: bookingConfirmed,  icon: CheckCircle2, color: "text-teal-600",    bg: "bg-teal-50",    border: "border-teal-100" },
        { label: "Booking Link Sent",  value: bookingLinkSent,   icon: Calendar,     color: "text-blue-600",    bg: "bg-blue-50",    border: "border-blue-100" },
        { label: "Callback Requested", value: callbackRequested, icon: PhoneCall,    color: "text-purple-600",  bg: "bg-purple-50",  border: "border-purple-100" },
        { label: "Abandoned",          value: abandoned,         icon: MinusCircle,  color: "text-red-500",     bg: "bg-red-50",     border: "border-red-100" },
    ];

    const intentRows = Object.entries(intentCounts).sort((a, b) => b[1] - a[1]);

    return (
        <div className="space-y-5">
            {/* Banner */}
            <div className="rounded-xl bg-primary px-6 py-5 text-white flex items-center justify-between">
                <div>
                    <p className="text-xs font-semibold tracking-widest text-white/60 uppercase mb-1">Admin · Clients</p>
                    <h1 className="text-2xl font-bold tracking-tight">{profile.business_name ?? "Unnamed business"}</h1>
                    <p className="mt-1 text-sm text-white/70">
                        Client since {new Date(profile.created_at).toLocaleDateString(undefined, { month: "long", year: "numeric" })}
                    </p>
                </div>
                <div className="hidden sm:flex h-12 w-12 items-center justify-center rounded-xl bg-white/10">
                    <Building2 className="h-6 w-6 text-white" />
                </div>
            </div>

            {/* Back + status */}
            <div className="flex items-center justify-between">
                <Link
                    href="/admin/clients"
                    className="text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
                >
                    ← Back to Clients
                </Link>
                <div className="flex gap-2">
                    {active ? (
                        <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">Active</span>
                    ) : (
                        <span className="inline-flex items-center rounded-full border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-600">Cancelled</span>
                    )}
                    {widgetOn ? (
                        <span className="inline-flex items-center rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">Widget on</span>
                    ) : (
                        <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground">
                            <WifiOff className="h-3 w-3" /> Widget off
                        </span>
                    )}
                </div>
            </div>

            {/* Top 3 stats — 30d */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <StatCard accent label="Sessions" value={String(s30)} sub="Conversations — last 30 days" icon={MessageSquare} />
                <StatCard accent label="Leads captured" value={String(l30)} sub="Visitors who left contact info" icon={Users} />
                <StatCard accent label="Lead rate" value={rate30} sub="Leads ÷ sessions" icon={TrendingUp} />
            </div>

            {/* 7-day comparison row */}
            <div className="rounded-xl border bg-white shadow-sm overflow-hidden">
                <div className="px-5 py-3 border-b bg-muted/30">
                    <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Last 7 days</span>
                </div>
                <div className="grid grid-cols-3 divide-x">
                    {[
                        { label: "Sessions", value: s7, icon: MessageSquare },
                        { label: "Leads",    value: l7, icon: Users },
                        { label: "Rate",     value: rate7, icon: Zap },
                    ].map(({ label, value, icon: Icon }) => (
                        <div key={label} className="px-5 py-4 text-center space-y-1">
                            <div className="flex items-center justify-center gap-1 text-muted-foreground">
                                <Icon className="h-3 w-3" />
                                <span className="text-[10px] font-semibold uppercase tracking-wider">{label}</span>
                            </div>
                            <div className="text-2xl font-bold text-foreground">{value}</div>
                        </div>
                    ))}
                </div>
            </div>

            {/* Outcome breakdown */}
            <div className="rounded-xl border bg-white p-5 shadow-sm space-y-4">
                <div>
                    <h2 className="text-sm font-bold text-foreground">Outcome breakdown</h2>
                    <p className="text-xs text-muted-foreground mt-0.5">How conversations ended — last 30 days.</p>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                    {outcomeCards.map(({ label, value, icon: Icon, color, bg, border }) => (
                        <div key={label} className={`rounded-xl border ${border} ${bg} p-3 space-y-2`}>
                            <Icon className={`h-4 w-4 ${color}`} />
                            <div className="text-xl font-bold text-foreground">{value}</div>
                            <div className="text-[10px] font-medium text-muted-foreground leading-tight">{label}</div>
                            <div className={`text-xs font-semibold ${color}`}>{pct(value, s30)}%</div>
                        </div>
                    ))}
                </div>
            </div>

            {/* Intent breakdown */}
            <div className="rounded-xl border bg-white p-5 shadow-sm space-y-4">
                <div>
                    <h2 className="text-sm font-bold text-foreground">Intent breakdown</h2>
                    <p className="text-xs text-muted-foreground mt-0.5">What visitors were asking about — last 30 days.</p>
                </div>
                {intentRows.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No sessions yet.</p>
                ) : (
                    <div className="space-y-3">
                        {intentRows.map(([key, count]) => {
                            const p = s30 > 0 ? (count / s30) * 100 : 0;
                            const bar = INTENT_COLORS[key] ?? "bg-slate-300";
                            const label = INTENT_LABELS[key] ?? key.replace(/_/g, " ");
                            const Icon = key === "about_company" ? Building2
                                : key === "service_inquiry"  ? Layers
                                : key === "booking"          ? Calendar
                                : key === "talk_to_human"    ? PhoneCall
                                : key === "general_question" ? MessageCircle
                                : MessageSquare;
                            return (
                                <div key={key} className="space-y-1.5">
                                    <div className="flex items-center justify-between gap-4">
                                        <div className="flex items-center gap-2">
                                            <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                                            <span className="text-sm font-medium text-foreground">{label}</span>
                                        </div>
                                        <span className="text-xs text-muted-foreground shrink-0">
                                            {count} session{count !== 1 ? "s" : ""} · {p.toFixed(1)}%
                                        </span>
                                    </div>
                                    <div className="h-2 w-full overflow-hidden rounded-full bg-indigo-50">
                                        <div className={`h-2 rounded-full ${bar}`} style={{ width: `${Math.min(100, p)}%` }} />
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Widget & account info */}
            <div className="rounded-xl border bg-white shadow-sm overflow-hidden">
                <div className="px-5 py-3 border-b bg-muted/30">
                    <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Account info</span>
                </div>
                <div className="grid grid-cols-1 gap-4 px-5 py-4 sm:grid-cols-2">
                    {[
                        { label: "Business phone", value: profile.business_phone },
                        { label: "Website", value: profile.website_url },
                        { label: "Account status", value: profile.account_status ?? "active" },
                        { label: "Widget key", value: profile.widget_key },
                    ].map(({ label, value }) => (
                        <div key={label} className="space-y-1">
                            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
                            <p className="text-sm text-foreground font-mono break-all">{value ?? "—"}</p>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
