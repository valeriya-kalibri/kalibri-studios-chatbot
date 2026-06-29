import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import {
    BarChart3, Users, TrendingUp, Zap,
    Building2, Layers, Calendar, PhoneCall, MessageCircle, MinusCircle, MessageSquare, CheckCircle2,
} from "lucide-react";

type PageProps = {
    searchParams?: Promise<{ range?: string; intent?: string }>;
};

function clampRange(raw: string | undefined) {
    if (raw === "7d")  return { key: "7d",  days: 7,  label: "Last 7 days" };
    if (raw === "90d") return { key: "90d", days: 90, label: "Last 90 days" };
    return                    { key: "30d", days: 30, label: "Last 30 days" };
}

const RANGES = [
    { key: "7d",  label: "7 days" },
    { key: "30d", label: "30 days" },
    { key: "90d", label: "90 days" },
];

const INTENT_OPTS = [
    { key: "all",              label: "All" },
    { key: "about_company",    label: "About Us" },
    { key: "service_inquiry",  label: "Service Inquiry" },
    { key: "booking",          label: "Booking" },
    { key: "talk_to_human",    label: "Talk to Human" },
    { key: "general_question", label: "General" },
    { key: "off_topic",        label: "Off Topic" },
];

const ALLOWED_INTENTS = new Set(["all", "about_company", "service_inquiry", "booking", "talk_to_human", "general_question", "off_topic"]);

export default async function AnalyticsPage({ searchParams }: PageProps) {
    const sp = (await searchParams) ?? {};
    const range = clampRange(sp.range);
    const rawIntent = (sp.intent ?? "all").toLowerCase();
    const intentFilter = ALLOWED_INTENTS.has(rawIntent) ? rawIntent : "all";

    const supabase = await createClient();
    const { data: userData } = await supabase.auth.getUser();

    if (!userData?.user) {
        return (
            <div className="space-y-2">
                <h1 className="text-lg font-semibold">Analytics</h1>
                <p className="text-sm text-muted-foreground">Please log in.</p>
            </div>
        );
    }

    const since = new Date(Date.now() - range.days * 24 * 60 * 60 * 1000).toISOString();

    let q = supabase
        .from("chat_sessions")
        .select("id, created_at, inquiry_type, service_topic, outcome, action_outcome, lead_name")
        .gte("created_at", since)
        .order("created_at", { ascending: false })
        .limit(5000);

    if (intentFilter !== "all") {
        q = q.eq("inquiry_type", intentFilter);
    }

    const { data, error } = await q;

    if (error) {
        return (
            <div className="space-y-2">
                <h1 className="text-lg font-semibold">Analytics</h1>
                <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
                    Error loading analytics: {error.message}
                </div>
            </div>
        );
    }

    const sessions = Array.isArray(data) ? data : [];
    const total = sessions.length;

    // Outcomes
    const contactsCaptured  = sessions.filter((s) => !!s.lead_name).length;
    const bookingLinkSent   = sessions.filter((s) => s.outcome === "booking_link_sent").length;
    const bookingConfirmed  = sessions.filter((s) => s.outcome === "booking_confirmed").length;
    const callbackRequested = sessions.filter((s) => s.action_outcome === "callback_requested").length;
    const abandoned         = sessions.filter((s) => s.outcome === "abandoned").length;

    // Conversion = any session where contact was captured
    const conversionRate = total > 0 ? (contactsCaptured / total) * 100 : 0;

    // Intent breakdown
    const intentCounts: Record<string, number> = {
        about_company:    0,
        service_inquiry:  0,
        booking:          0,
        talk_to_human:    0,
        general_question: 0,
        off_topic:        0,
    };
    for (const s of sessions) {
        const k = s.inquiry_type ?? "";
        if (k in intentCounts) intentCounts[k]++;
    }

    // Build per-service counts from matched service_topic values — all intents, same as chat logs
    const serviceTopicCounts: Record<string, number> = {};
    for (const s of sessions) {
        if (s.service_topic) {
            serviceTopicCounts[s.service_topic] = (serviceTopicCounts[s.service_topic] ?? 0) + 1;
        }
    }
    const serviceTopicEntries = Object.entries(serviceTopicCounts).sort((a, b) => b[1] - a[1]);

    // Intent breakdown rows (no service topic sub-rows — topics get their own section)
    type BreakdownRow = { key: string; label: string; count: number; icon: typeof Building2; color: string };
    const breakdownRows: BreakdownRow[] = [
        { key: "about_company",    label: "About Us",        count: intentCounts["about_company"]    ?? 0, icon: Building2,     color: "bg-indigo-400" },
        { key: "service_inquiry",  label: "Service Inquiry", count: intentCounts["service_inquiry"]  ?? 0, icon: Layers,        color: "bg-blue-500" },
        { key: "booking",          label: "Booking",         count: intentCounts["booking"]          ?? 0, icon: Calendar,      color: "bg-emerald-500" },
        { key: "talk_to_human",    label: "Talk to Human",   count: intentCounts["talk_to_human"]    ?? 0, icon: PhoneCall,     color: "bg-purple-500" },
        { key: "general_question", label: "General Question",count: intentCounts["general_question"] ?? 0, icon: MessageCircle, color: "bg-slate-400" },
        { key: "off_topic",        label: "Off Topic",       count: intentCounts["off_topic"]        ?? 0, icon: MessageSquare, color: "bg-amber-400" },
    ];

    function pct(n: number) {
        return total > 0 ? ((n / total) * 100).toFixed(1) : "0.0";
    }

    const outcomeCards = [
        { label: "Contact Captured",   value: contactsCaptured,  icon: Zap,          color: "text-emerald-600", bg: "bg-emerald-50", border: "border-emerald-100" },
        { label: "Booking Opened",     value: bookingConfirmed,  icon: CheckCircle2, color: "text-teal-600",    bg: "bg-teal-50",    border: "border-teal-100" },
        { label: "Link Sent, Not Clicked",  value: bookingLinkSent,   icon: Calendar,     color: "text-blue-600",    bg: "bg-blue-50",    border: "border-blue-100" },
        { label: "Callback Requested", value: callbackRequested, icon: PhoneCall,    color: "text-purple-600",  bg: "bg-purple-50",  border: "border-purple-100" },
        { label: "Abandoned",          value: abandoned,          icon: MinusCircle,  color: "text-red-500",     bg: "bg-red-50",     border: "border-red-100" },
    ];


    return (
        <div className="space-y-5">
            {/* Header */}
            <div className="rounded-xl bg-primary px-6 py-5 text-white flex items-center justify-between">
                <div>
                    <p className="text-xs font-semibold tracking-widest text-white/60 uppercase mb-1">Performance</p>
                    <h1 className="text-2xl font-bold tracking-tight">Analytics</h1>
                    <p className="mt-1 text-sm text-white/70">
                        {range.label}{intentFilter !== "all" ? ` · ${INTENT_OPTS.find(o => o.key === intentFilter)?.label}` : ""}
                    </p>
                </div>
                <div className="hidden sm:flex h-12 w-12 items-center justify-center rounded-xl bg-white/10">
                    <BarChart3 className="h-6 w-6 text-white" />
                </div>
            </div>

            {/* Filters */}
            <div className="rounded-xl border bg-indigo-50 px-4 py-3 flex flex-wrap gap-6">
                <div className="space-y-1.5">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Range</p>
                    <div className="flex gap-1.5">
                        {RANGES.map((r) => (
                            <Link
                                key={r.key}
                                href={`/dashboard/analytics?range=${r.key}&intent=${intentFilter}`}
                                className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                                    r.key === range.key
                                        ? "border-primary bg-primary text-white"
                                        : "border-border bg-white text-muted-foreground hover:border-primary/40 hover:text-foreground"
                                }`}
                            >
                                {r.label}
                            </Link>
                        ))}
                    </div>
                </div>

                <div className="space-y-1.5">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Intent type</p>
                    <div className="flex flex-wrap gap-1.5">
                        {INTENT_OPTS.map((opt) => (
                            <Link
                                key={opt.key}
                                href={`/dashboard/analytics?range=${range.key}&intent=${opt.key}`}
                                className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                                    opt.key === intentFilter
                                        ? "border-primary bg-primary text-white"
                                        : "border-border bg-white text-muted-foreground hover:border-primary/40 hover:text-foreground"
                                }`}
                            >
                                {opt.label}
                            </Link>
                        ))}
                    </div>
                </div>
            </div>

            {/* Top stat cards */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {[
                    { label: "Total Sessions",   value: total,                      sub: "Conversations started",        icon: Users,       fmt: String(total) },
                    { label: "Contacts Captured",value: contactsCaptured,            sub: "Lead info collected",          icon: Zap,         fmt: String(contactsCaptured) },
                    { label: "Conversion Rate",  value: conversionRate,             sub: "Contacts captured / sessions", icon: TrendingUp,  fmt: conversionRate.toFixed(1) + "%" },
                ].map(({ label, icon: Icon, sub, fmt }) => (
                    <div key={label} className="rounded-xl border-2 border-primary/20 bg-indigo-50 p-4 shadow-sm space-y-3">
                        <div className="flex items-center justify-between">
                            <span className="text-base font-bold uppercase tracking-wider text-primary/80">{label}</span>
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
                                <Icon className="h-4 w-4 text-primary" />
                            </div>
                        </div>
                        <div className="text-4xl font-semibold text-primary text-center">{fmt}</div>
                        <div className="text-xs text-muted-foreground">{sub}</div>
                    </div>
                ))}
            </div>

            {/* Outcome breakdown */}
            <div className="rounded-xl border bg-white p-5 shadow-sm space-y-4">
                <div>
                    <h2 className="text-sm font-bold text-foreground">Outcome breakdown</h2>
                    <p className="text-xs text-muted-foreground mt-0.5">How conversations ended across the selected period.</p>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                    {outcomeCards.map(({ label, value, icon: Icon, color, bg, border }) => (
                        <div key={label} className={`rounded-xl border ${border} ${bg} p-3 space-y-2`}>
                            <Icon className={`h-4 w-4 ${color}`} />
                            <div className="text-xl font-bold text-foreground">{value}</div>
                            <div className="text-[10px] font-medium text-muted-foreground leading-tight">{label}</div>
                            <div className={`text-xs font-semibold ${color}`}>{pct(value)}%</div>
                        </div>
                    ))}
                </div>
            </div>

            {/* Topics discussed */}
            {serviceTopicEntries.length > 0 && (
                <div className="rounded-xl border bg-white p-5 shadow-sm space-y-4">
                    <div>
                        <h2 className="text-sm font-bold text-foreground">Service Inquiries</h2>
                        <p className="text-xs text-muted-foreground mt-0.5">Which services visitors asked about, across all conversation types.</p>
                    </div>
                    <div className="space-y-3">
                        {serviceTopicEntries.map(([topic, count]) => {
                            const p = total > 0 ? (count / total) * 100 : 0;
                            return (
                                <div key={topic} className="space-y-1.5">
                                    <div className="flex items-center justify-between gap-4">
                                        <div className="flex items-center gap-2">
                                            <Layers className="h-3.5 w-3.5 shrink-0 text-blue-400" />
                                            <span className="text-sm font-medium text-foreground">{topic}</span>
                                        </div>
                                        <span className="text-xs text-muted-foreground shrink-0">
                                            {count} session{count !== 1 ? "s" : ""} · {p.toFixed(1)}%
                                        </span>
                                    </div>
                                    <div className="h-2 w-full overflow-hidden rounded-full bg-indigo-50">
                                        <div className="h-2 rounded-full bg-blue-500" style={{ width: `${Math.min(100, p)}%` }} />
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* Intent breakdown */}
            <div className="rounded-xl border bg-white p-5 shadow-sm space-y-4">
                <div>
                    <h2 className="text-sm font-bold text-foreground">Intent breakdown</h2>
                    <p className="text-xs text-muted-foreground mt-0.5">What visitors were asking about.</p>
                </div>

                {total === 0 ? (
                    <p className="text-sm text-muted-foreground">No sessions yet.</p>
                ) : (
                    <div className="space-y-3">
                        {breakdownRows.map(({ key, label, count, icon: Icon, color }) => {
                            const p = total > 0 ? (count / total) * 100 : 0;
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
                                        <div className={`h-2 rounded-full ${color}`} style={{ width: `${Math.min(100, p)}%` }} />
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
}