import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Building2, MessageSquare, Users, Zap, WifiOff } from "lucide-react";

function isUuid(x: unknown) {
    return typeof x === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(x);
}

type Metrics = { s30: number; l30: number };

export default async function AdminClientsPage() {
    const supabase = await createClient();

    const { data: auth, error: authErr } = await supabase.auth.getUser();
    if (authErr || !auth?.user) redirect("/");

    const { data: me, error: meErr } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", auth.user.id)
        .single();

    if (meErr || me?.role !== "admin") redirect("/dashboard");

    const { data: profiles, error: profilesErr } = await supabase
        .from("profiles")
        .select("id,business_name,account_status,widget_enabled,widget_key,created_at")
        .order("business_name", { ascending: true });

    if (profilesErr) {
        return (
            <div className="space-y-3">
                <h1 className="text-xl font-semibold text-primary">Clients</h1>
                <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
                    Failed to load profiles: {profilesErr.message}
                </div>
            </div>
        );
    }

    const rows = (profiles ?? []).filter((p) => isUuid(p?.id));
    const clientIds = rows.map((p) => p.id);

    const since30 = new Date(Date.now() - 30 * 86400000).toISOString();

    const { data: sessions } = await supabase
        .from("chat_sessions")
        .select("client_id,lead_phone")
        .gte("created_at", since30)
        .in("client_id", clientIds);

    const metrics = new Map<string, Metrics>();
    for (const p of rows) {
        metrics.set(p.id, { s30: 0, l30: 0 });
    }
    for (const s of sessions ?? []) {
        const m = metrics.get(s.client_id);
        if (!m) continue;
        m.s30++;
        if (s.lead_phone) m.l30++;
    }

    const activeCount = rows.filter((p) => p.account_status !== "cancelled").length;

    return (
        <div className="space-y-5">
            {/* Banner */}
            <div className="rounded-xl bg-primary px-6 py-5 text-white flex items-center justify-between">
                <div>
                    <p className="text-xs font-semibold tracking-widest text-white/60 uppercase mb-1">Admin</p>
                    <h1 className="text-2xl font-bold tracking-tight">Clients</h1>
                    <p className="mt-1 text-sm text-white/70">
                        {activeCount} active · {rows.length} total — 30-day snapshot.
                    </p>
                </div>
                <div className="hidden sm:flex h-12 w-12 items-center justify-center rounded-xl bg-white/10">
                    <Building2 className="h-6 w-6 text-white" />
                </div>
            </div>

            {rows.length === 0 ? (
                <div className="rounded-xl border border-dashed bg-muted/20 px-6 py-10 text-center space-y-2">
                    <Building2 className="mx-auto h-8 w-8 text-muted-foreground/40" />
                    <p className="text-sm font-medium text-muted-foreground">No clients yet.</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {rows.map((p) => {
                        const m = metrics.get(p.id) ?? { s30: 0, l30: 0 };
                        const rate = m.s30 > 0 ? ((m.l30 / m.s30) * 100).toFixed(0) : "0";
                        const active = p.account_status !== "cancelled";
                        const widgetOn = p.widget_enabled !== false && !!p.widget_key;

                        return (
                            <div
                                key={p.id}
                                className="rounded-xl border bg-white shadow-sm overflow-hidden flex flex-col"
                            >
                                {/* Card header */}
                                <div className="px-5 pt-4 pb-3 border-b bg-indigo-50 flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                        <h2 className="text-sm font-bold text-foreground truncate">
                                            {p.business_name ?? "Unnamed business"}
                                        </h2>
                                        <p className="text-[10px] text-muted-foreground mt-0.5">
                                            {new Date(p.created_at).toLocaleDateString(undefined, { month: "short", year: "numeric" })}
                                        </p>
                                    </div>
                                    <div className="flex shrink-0 gap-1.5 flex-wrap justify-end">
                                        {active ? (
                                            <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">Active</span>
                                        ) : (
                                            <span className="inline-flex items-center rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-600">Cancelled</span>
                                        )}
                                        {widgetOn ? (
                                            <span className="inline-flex items-center rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">Widget on</span>
                                        ) : (
                                            <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                                                <WifiOff className="h-2.5 w-2.5" /> Widget off
                                            </span>
                                        )}
                                    </div>
                                </div>

                                {/* Metrics */}
                                <div className="grid grid-cols-3 divide-x flex-1">
                                    <div className="px-4 py-3 space-y-0.5 text-center">
                                        <div className="flex items-center justify-center gap-1 text-muted-foreground">
                                            <MessageSquare className="h-3 w-3" />
                                            <span className="text-[10px] font-semibold uppercase tracking-wider">Sessions</span>
                                        </div>
                                        <div className="text-2xl font-bold text-foreground">{m.s30}</div>
                                        <div className="text-[10px] text-muted-foreground">30 days</div>
                                    </div>
                                    <div className="px-4 py-3 space-y-0.5 text-center">
                                        <div className="flex items-center justify-center gap-1 text-muted-foreground">
                                            <Users className="h-3 w-3" />
                                            <span className="text-[10px] font-semibold uppercase tracking-wider">Leads</span>
                                        </div>
                                        <div className="text-2xl font-bold text-emerald-600">{m.l30}</div>
                                        <div className="text-[10px] text-muted-foreground">30 days</div>
                                    </div>
                                    <div className="px-4 py-3 space-y-0.5 text-center">
                                        <div className="flex items-center justify-center gap-1 text-muted-foreground">
                                            <Zap className="h-3 w-3" />
                                            <span className="text-[10px] font-semibold uppercase tracking-wider">Rate</span>
                                        </div>
                                        <div className="text-2xl font-bold text-primary">{rate}%</div>
                                        <div className="text-[10px] text-muted-foreground">lead rate</div>
                                    </div>
                                </div>

                                {/* Footer */}
                                <div className="border-t px-5 py-3 bg-muted/20 flex justify-end">
                                    <Link
                                        href={`/admin/clients/${p.id}`}
                                        className="rounded-lg border border-primary/30 bg-primary/5 px-4 py-1.5 text-xs font-semibold text-primary hover:bg-primary hover:text-white transition-colors"
                                    >
                                        View details →
                                    </Link>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
