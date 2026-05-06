import type { ComponentType } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
    Activity, Users, Zap, TrendingUp,
    AlertTriangle, WifiOff, MessageSquare,
    CheckCircle2, XCircle, Database, Bug,
} from "lucide-react";
import { ClientFilter } from "./_components/client-filter";

type PageProps = {
    searchParams?: Promise<{ client?: string }>;
};

type ClientRow = {
    id: string;
    business_name: string | null;
    account_status: string | null;
    widget_enabled: boolean | null;
    widget_key: string | null;
    onboarding_completed: boolean;
};

type ClientMetrics = {
    sessions: number;
    leads: number;
    abandoned: number;
    lastSession: string | null;
};

function StatCard({
    label, value, sub, icon: Icon, highlight = false,
}: {
    label: string; value: string; sub: string;
    icon: ComponentType<{ className?: string }>;
    highlight?: boolean;
}) {
    return (
        <div className={`rounded-xl border-2 p-4 shadow-sm space-y-3 ${highlight ? "border-primary/20 bg-indigo-50" : "border-border bg-white"}`}>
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

export default async function AdminMonitoringPage({ searchParams }: PageProps) {
    const sp = (await searchParams) ?? {};
    const selectedClientId = sp.client ?? null;

    const supabase = await createClient();

    const { data: auth, error: authErr } = await supabase.auth.getUser();
    if (authErr || !auth?.user) redirect("/");

    const { data: me, error: meErr } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", auth.user.id)
        .single();

    if (meErr || me?.role !== "admin") redirect("/dashboard");

    // Load all clients (unfiltered — needed for the dropdown)
    const { data: clients, error: clientsErr } = await supabase
        .from("profiles")
        .select("id,business_name,account_status,widget_enabled,widget_key,onboarding_completed")
        .order("business_name", { ascending: true });

    if (clientsErr) {
        return (
            <div className="space-y-3">
                <h1 className="text-xl font-semibold text-primary">Monitoring</h1>
                <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
                    Failed to load clients: {clientsErr.message}
                </div>
            </div>
        );
    }

    const rows: ClientRow[] = (clients ?? []) as ClientRow[];
    const allClientIds = rows.map((c) => c.id);

    // IDs to use in queries — either the selected one or all
    const filterIds = selectedClientId ? [selectedClientId] : allClientIds;

    // Client name lookup map
    const clientNames = new Map<string, string>();
    for (const c of rows) clientNames.set(c.id, c.business_name ?? c.id);

    const since30 = new Date(Date.now() - 30 * 86400000).toISOString();

    // --- Parallel data fetches ---
    const [
        { data: sessions, error: sessErr },
        { data: errorEvents, error: errorEventsErr },
        { data: ragFailures, error: ragErr },
        { data: abandonedSessions, error: abandonedErr },
    ] = await Promise.all([
        // Sessions
        supabase
            .from("chat_sessions")
            .select("id,client_id,outcome,action_outcome,lead_phone,inquiry_type,created_at")
            .gte("created_at", since30)
            .in("client_id", filterIds),

        // Error events — event_type = 'error' written by the agent on exceptions
        supabase
            .from("chat_events")
            .select("client_id,session_id,event_type,value,created_at")
            .gte("created_at", since30)
            .in("client_id", filterIds)
            .eq("event_type", "error")
            .order("created_at", { ascending: false })
            .limit(20),

        // RAG failures — knowledge queries that returned 0 results, filtered by client directly
        supabase
            .from("knowledge_queries")
            .select("client_id,session_id,query,created_at")
            .eq("result_count", 0)
            .gte("created_at", since30)
            .in("client_id", filterIds)
            .order("created_at", { ascending: false })
            .limit(20),

        // Recent abandoned sessions
        supabase
            .from("chat_sessions")
            .select("id,client_id,inquiry_type,created_at")
            .eq("outcome", "abandoned")
            .gte("created_at", since30)
            .in("client_id", filterIds)
            .order("created_at", { ascending: false })
            .limit(15),
    ]);

    // --- Aggregate per client ---
    const byClient = new Map<string, ClientMetrics>();
    for (const c of rows) {
        byClient.set(c.id, { sessions: 0, leads: 0, abandoned: 0, lastSession: null });
    }

    let totalSessions = 0, totalLeads = 0;
    let outcomeContactCaptured = 0, outcomeBookingLinkSent = 0;
    let outcomeBookingConfirmed = 0, outcomeCallbackRequested = 0, outcomeAbandoned = 0;

    for (const s of sessions ?? []) {
        const cid = s.client_id as string;
        const m = byClient.get(cid);
        if (!m) continue;

        m.sessions++;
        totalSessions++;

        if (s.lead_phone) { m.leads++; totalLeads++; }
        if (s.outcome === "abandoned") m.abandoned++;
        if (!m.lastSession || (s.created_at as string) > m.lastSession) m.lastSession = s.created_at as string;

        if (s.outcome === "contact_captured")          outcomeContactCaptured++;
        if (s.outcome === "booking_link_sent")         outcomeBookingLinkSent++;
        if (s.outcome === "booking_confirmed")         outcomeBookingConfirmed++;
        if (s.action_outcome === "callback_requested") outcomeCallbackRequested++;
        if (s.outcome === "abandoned")                 outcomeAbandoned++;
    }

    const nonSmsErrors = errorEvents ?? [];
    const filteredRagFailures = ragFailures ?? [];

    const leadRate = totalSessions > 0 ? ((totalLeads / totalSessions) * 100).toFixed(1) + "%" : "—";
    const activeClients = rows.filter((c) => c.account_status !== "cancelled" && c.onboarding_completed).length;

    // Config issues
    const configIssues = rows
        .filter((c) => c.account_status !== "cancelled" && c.onboarding_completed)
        .filter((c) => !selectedClientId || c.id === selectedClientId)
        .filter((c) => c.widget_enabled === false || !c.widget_key)
        .map((c) => ({
            c,
            reasons: [
                c.widget_enabled === false && "Widget disabled",
                !c.widget_key && "No widget key",
            ].filter(Boolean) as string[],
        }));

    // Silent clients
    const silentClients = rows.filter((c) => {
        if (c.account_status === "cancelled") return false;
        if (!c.onboarding_completed) return false;
        if (c.widget_enabled === false || !c.widget_key) return false;
        if (selectedClientId && c.id !== selectedClientId) return false;
        const m = byClient.get(c.id);
        return !m || m.sessions === 0;
    });

    // Not onboarded
    const notOnboarded = rows.filter(
        (c) => c.account_status !== "cancelled" && !c.onboarding_completed
            && (!selectedClientId || c.id === selectedClientId)
    );

    const totalIssues = configIssues.length + silentClients.length + notOnboarded.length;

    // Client performance
    const clientPerf = rows
        .filter((c) => c.account_status !== "cancelled")
        .filter((c) => !selectedClientId || c.id === selectedClientId)
        .map((c) => ({ c, m: byClient.get(c.id) ?? { sessions: 0, leads: 0, abandoned: 0, lastSession: null } }))
        .sort((a, b) => b.m.sessions - a.m.sessions);

    const selectedName = selectedClientId ? (clientNames.get(selectedClientId) ?? "Unknown") : null;

    return (
        <div className="space-y-5">
            {/* Banner */}
            <div className="rounded-xl bg-primary px-6 py-5 text-white flex items-center justify-between">
                <div>
                    <p className="text-xs font-semibold tracking-widest text-white/60 uppercase mb-1">Admin</p>
                    <h1 className="text-2xl font-bold tracking-tight">Monitoring</h1>
                    <p className="mt-1 text-sm text-white/70">
                        {selectedName ? `Filtered: ${selectedName}` : "Platform health"} — last 30 days.
                        {totalIssues > 0 && (
                            <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-red-400/30 px-2 py-0.5 text-xs font-semibold text-white">
                                <AlertTriangle className="h-3 w-3" /> {totalIssues} issue{totalIssues !== 1 ? "s" : ""}
                            </span>
                        )}
                    </p>
                </div>
                <div className="hidden sm:flex h-12 w-12 items-center justify-center rounded-xl bg-white/10">
                    <Activity className="h-6 w-6 text-white" />
                </div>
            </div>

            {/* Company filter */}
            <div className="flex items-center gap-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Filter by client</span>
                <ClientFilter
                    clients={rows.map((c) => ({ id: c.id, business_name: c.business_name }))}
                    selected={selectedClientId}
                />
                {selectedClientId && (
                    <Link
                        href="/admin/monitoring"
                        className="text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
                    >
                        ✕ Clear
                    </Link>
                )}
            </div>

            {/* Load errors */}
            {sessErr && (
                <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
                    Sessions load error: {sessErr.message}
                </div>
            )}

            {/* Platform stats */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <StatCard highlight label="Sessions"       value={String(totalSessions)} sub="Conversations — 30d"        icon={MessageSquare} />
                <StatCard highlight label="Leads"          value={String(totalLeads)}    sub="Contact info captured"      icon={Users} />
                <StatCard highlight label="Lead rate"      value={leadRate}              sub="Leads ÷ sessions"           icon={TrendingUp} />
                <StatCard highlight label="Active clients" value={String(activeClients)} sub="Onboarded & not cancelled"  icon={Zap} />
            </div>

            {/* ── DEBUG SECTIONS ── */}

            {/* Agent errors */}
            <div className="rounded-xl border bg-white shadow-sm overflow-hidden">
                <div className="px-5 py-3 border-b bg-muted/30 flex items-center gap-2">
                    <Bug className="h-3.5 w-3.5 text-red-500" />
                    <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Agent errors — 30d</span>
                    {errorEventsErr && (
                        <span className="ml-auto text-xs text-destructive">Load error: {errorEventsErr.message}</span>
                    )}
                    {nonSmsErrors.length > 0 && (
                        <span className="ml-auto rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-600">
                            {nonSmsErrors.length}
                        </span>
                    )}
                </div>
                {nonSmsErrors.length === 0 ? (
                    <div className="flex items-center gap-2 px-5 py-4 text-sm text-emerald-600">
                        <CheckCircle2 className="h-4 w-4" />
                        No agent errors recorded.
                    </div>
                ) : (
                    <div className="divide-y">
                        {nonSmsErrors.map((e, i) => (
                            <div key={i} className="flex items-start justify-between gap-4 px-5 py-3">
                                <div className="min-w-0 space-y-0.5">
                                    <div className="flex items-center gap-2">
                                        <span className="inline-flex items-center rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-600">
                                            {String(e.event_type)}
                                        </span>
                                        <span className="text-[10px] text-muted-foreground">
                                            {clientNames.get(e.client_id as string) ?? e.client_id}
                                        </span>
                                    </div>
                                    {e.value && (
                                        <p className="text-xs text-muted-foreground truncate max-w-lg">{String(e.value)}</p>
                                    )}
                                </div>
                                <div className="flex shrink-0 items-center gap-3">
                                    <span className="text-[10px] text-muted-foreground whitespace-nowrap">
                                        {new Date(e.created_at as string).toLocaleString()}
                                    </span>
                                    {e.session_id && (
                                        <Link
                                            href={`/dashboard/chat/${e.session_id}`}
                                            className="rounded-lg border border-primary/30 bg-primary/5 px-2.5 py-1 text-[10px] font-semibold text-primary hover:bg-primary hover:text-white transition-colors"
                                        >
                                            Session →
                                        </Link>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* RAG failures */}
            <div className="rounded-xl border bg-white shadow-sm overflow-hidden">
                <div className="px-5 py-3 border-b bg-muted/30 flex items-center gap-2">
                    <Database className="h-3.5 w-3.5 text-amber-500" />
                    <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Knowledge base — zero-result queries — 30d</span>
                    {ragErr && (
                        <span className="ml-auto text-xs text-destructive">Load error: {ragErr.message}</span>
                    )}
                    {filteredRagFailures.length > 0 && (
                        <span className="ml-auto rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-600">
                            {filteredRagFailures.length}
                        </span>
                    )}
                </div>
                {filteredRagFailures.length === 0 ? (
                    <div className="flex items-center gap-2 px-5 py-4 text-sm text-emerald-600">
                        <CheckCircle2 className="h-4 w-4" />
                        No zero-result RAG queries.
                    </div>
                ) : (
                    <div className="divide-y">
                        {filteredRagFailures.map((r, i) => (
                            <div key={i} className="flex items-start justify-between gap-4 px-5 py-3">
                                <div className="min-w-0 space-y-0.5">
                                    <p className="text-sm text-foreground truncate max-w-lg">
                                        &ldquo;{String(r.query ?? "—")}&rdquo;
                                    </p>
                                    <p className="text-[10px] text-muted-foreground">
                                        {clientNames.get(r.client_id as string) ?? "Unknown client"}
                                    </p>
                                </div>
                                <div className="flex shrink-0 items-center gap-3">
                                    <span className="text-[10px] text-muted-foreground whitespace-nowrap">
                                        {new Date(r.created_at as string).toLocaleString()}
                                    </span>
                                    {r.session_id && (
                                        <Link
                                            href={`/dashboard/chat/${r.session_id}`}
                                            className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[10px] font-semibold text-amber-700 hover:bg-amber-200 transition-colors"
                                        >
                                            Session →
                                        </Link>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* Recent abandoned sessions */}
            <div className="rounded-xl border bg-white shadow-sm overflow-hidden">
                <div className="px-5 py-3 border-b bg-muted/30 flex items-center gap-2">
                    <XCircle className="h-3.5 w-3.5 text-red-400" />
                    <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Recent abandoned sessions — 30d</span>
                    {abandonedErr && (
                        <span className="ml-auto text-xs text-destructive">Load error: {abandonedErr.message}</span>
                    )}
                    {(abandonedSessions ?? []).length > 0 && (
                        <span className="ml-auto rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-500">
                            {(abandonedSessions ?? []).length}
                        </span>
                    )}
                </div>
                {(abandonedSessions ?? []).length === 0 ? (
                    <div className="flex items-center gap-2 px-5 py-4 text-sm text-emerald-600">
                        <CheckCircle2 className="h-4 w-4" />
                        No abandoned sessions.
                    </div>
                ) : (
                    <div className="divide-y">
                        {(abandonedSessions ?? []).map((s) => (
                            <div key={s.id as string} className="flex items-center justify-between gap-4 px-5 py-3">
                                <div className="space-y-0.5">
                                    <span className="text-sm font-medium text-foreground">
                                        {clientNames.get(s.client_id as string) ?? "Unknown"}
                                    </span>
                                    {s.inquiry_type && (
                                        <p className="text-[10px] text-muted-foreground">
                                            Intent: {String(s.inquiry_type).replace(/_/g, " ")}
                                        </p>
                                    )}
                                </div>
                                <div className="flex shrink-0 items-center gap-3">
                                    <span className="text-[10px] text-muted-foreground">
                                        {new Date(s.created_at as string).toLocaleString()}
                                    </span>
                                    <Link
                                        href={`/dashboard/chat/${s.id}`}
                                        className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-[10px] font-semibold text-red-600 hover:bg-red-100 transition-colors"
                                    >
                                        View →
                                    </Link>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* ── OUTCOME BREAKDOWN ── */}
            <div className="rounded-xl border bg-white shadow-sm overflow-hidden">
                <div className="px-5 py-3 border-b bg-muted/30">
                    <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Outcome breakdown — 30d</span>
                </div>
                <div className="grid grid-cols-1 divide-y sm:grid-cols-5 sm:divide-x sm:divide-y-0">
                    {[
                        { label: "Contact captured",   value: outcomeContactCaptured,   bar: "bg-emerald-500", text: "text-emerald-600" },
                        { label: "Callback requested", value: outcomeCallbackRequested,  bar: "bg-purple-500",  text: "text-purple-600" },
                        { label: "Booking link sent",  value: outcomeBookingLinkSent,    bar: "bg-blue-500",    text: "text-blue-600" },
                        { label: "Booking confirmed",  value: outcomeBookingConfirmed,   bar: "bg-teal-500",    text: "text-teal-600" },
                        { label: "Abandoned",          value: outcomeAbandoned,          bar: "bg-red-400",     text: "text-red-500" },
                    ].map(({ label, value, bar, text }) => {
                        const pct = totalSessions > 0 ? Math.round((value / totalSessions) * 100) : 0;
                        return (
                            <div key={label} className="px-5 py-4 space-y-2">
                                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
                                <p className={`text-2xl font-bold ${text}`}>{value}</p>
                                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                                    <div className={`h-1.5 rounded-full ${bar}`} style={{ width: `${pct}%` }} />
                                </div>
                                <p className="text-[10px] text-muted-foreground">{pct}% of sessions</p>
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* Config issues */}
            {totalIssues > 0 && (
                <div className="space-y-3">
                    <div className="flex items-center gap-2">
                        <AlertTriangle className="h-4 w-4 text-amber-500" />
                        <span className="text-sm font-bold text-foreground">Action required</span>
                    </div>

                    {configIssues.length > 0 && (
                        <div className="rounded-xl border border-amber-200 bg-amber-50 overflow-hidden">
                            <div className="px-5 py-3 border-b border-amber-200 flex items-center gap-2">
                                <WifiOff className="h-3.5 w-3.5 text-amber-600" />
                                <span className="text-xs font-semibold uppercase tracking-wider text-amber-700">Widget config issues ({configIssues.length})</span>
                            </div>
                            <div className="divide-y divide-amber-100">
                                {configIssues.map(({ c, reasons }) => (
                                    <div key={c.id} className="flex items-center justify-between px-5 py-3">
                                        <div>
                                            <span className="text-sm font-medium text-foreground">{c.business_name ?? "—"}</span>
                                            <div className="flex gap-1.5 mt-1">
                                                {reasons.map((r) => (
                                                    <span key={r} className="inline-flex items-center rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-700">{r}</span>
                                                ))}
                                            </div>
                                        </div>
                                        <Link href={`/admin/clients/${c.id}`} className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-700 hover:bg-amber-100 transition-colors">
                                            Fix →
                                        </Link>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {silentClients.length > 0 && (
                        <div className="rounded-xl border border-blue-200 bg-blue-50 overflow-hidden">
                            <div className="px-5 py-3 border-b border-blue-200 flex items-center gap-2">
                                <MessageSquare className="h-3.5 w-3.5 text-blue-600" />
                                <span className="text-xs font-semibold uppercase tracking-wider text-blue-700">No activity in 30 days — widget may not be installed ({silentClients.length})</span>
                            </div>
                            <div className="divide-y divide-blue-100">
                                {silentClients.map((c) => (
                                    <div key={c.id} className="flex items-center justify-between px-5 py-3">
                                        <span className="text-sm font-medium text-foreground">{c.business_name ?? "—"}</span>
                                        <Link href={`/admin/clients/${c.id}`} className="rounded-lg border border-blue-300 bg-white px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 transition-colors">
                                            View →
                                        </Link>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {notOnboarded.length > 0 && (
                        <div className="rounded-xl border border-slate-200 bg-slate-50 overflow-hidden">
                            <div className="px-5 py-3 border-b border-slate-200 flex items-center gap-2">
                                <AlertTriangle className="h-3.5 w-3.5 text-slate-500" />
                                <span className="text-xs font-semibold uppercase tracking-wider text-slate-600">Onboarding incomplete ({notOnboarded.length})</span>
                            </div>
                            <div className="divide-y divide-slate-100">
                                {notOnboarded.map((c) => (
                                    <div key={c.id} className="flex items-center justify-between px-5 py-3">
                                        <span className="text-sm font-medium text-foreground">{c.business_name ?? c.id}</span>
                                        <Link href={`/admin/users/${c.id}`} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors">
                                            View →
                                        </Link>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* Client performance table */}
            <div className="rounded-xl border bg-white shadow-sm overflow-hidden">
                <div className="px-5 py-3 border-b bg-muted/30 flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Client performance — 30d</span>
                    <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">{clientPerf.length}</span>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="border-b bg-muted/20 text-xs font-semibold uppercase tracking-wider text-muted-foreground [&>th]:px-5 [&>th]:py-3 [&>th]:text-left">
                                <th>Business</th>
                                <th>Sessions</th>
                                <th>Leads</th>
                                <th>Rate</th>
                                <th>Last session</th>
                                <th className="w-[1%]"></th>
                            </tr>
                        </thead>
                        <tbody className="divide-y">
                            {clientPerf.map(({ c, m }) => {
                                const rate = m.sessions > 0 ? Math.round((m.leads / m.sessions) * 100) + "%" : "—";
                                const lastSeen = m.lastSession
                                    ? new Date(m.lastSession).toLocaleDateString()
                                    : <span className="text-muted-foreground/60">Never</span>;
                                return (
                                    <tr key={c.id} className="hover:bg-muted/20 transition-colors [&>td]:px-5 [&>td]:py-3 align-middle">
                                        <td className="font-medium text-foreground">{c.business_name ?? "—"}</td>
                                        <td className="text-muted-foreground">{m.sessions}</td>
                                        <td>
                                            <span className={m.leads > 0 ? "font-semibold text-emerald-600" : "text-muted-foreground"}>
                                                {m.leads}
                                            </span>
                                        </td>
                                        <td>
                                            <span className={
                                                m.sessions === 0 ? "text-muted-foreground" :
                                                m.leads / m.sessions >= 0.3 ? "font-semibold text-emerald-600" :
                                                m.leads / m.sessions >= 0.1 ? "text-amber-600" :
                                                "text-red-500"
                                            }>
                                                {rate}
                                            </span>
                                        </td>
                                        <td className="text-xs text-muted-foreground">{lastSeen}</td>
                                        <td>
                                            <Link
                                                href={`/admin/clients/${c.id}`}
                                                className="rounded-lg border border-primary/30 bg-primary/5 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary hover:text-white transition-colors"
                                            >
                                                View
                                            </Link>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
