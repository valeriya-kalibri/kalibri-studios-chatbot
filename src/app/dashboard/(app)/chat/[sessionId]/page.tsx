import { createClient } from "@/lib/supabase/server";
import {
    User, Phone, Mail, FileText, Activity, MessageSquare, Tag,
    Building2, Layers, Calendar, PhoneCall, MessageCircle, MinusCircle,
} from "lucide-react";

import { BackButton } from "./_components/back-button";
import { FollowUpPanel } from "./_components/follow-up-panel";

type PageProps = {
    params: Promise<{ sessionId?: string }>;
};

type SessionRow = {
    id: string;
    created_at: string;
    inquiry_type: string | null;
    service_topic: string | null;
    last_step_id: string | null;
    lead_status: string | null;
    action_outcome: string | null;
    outcome: string | null;
    lead_name: string | null;
    lead_phone: string | null;
    lead_email: string | null;
    inquiry_message: string | null;
    callback_preference: string | null;
    follow_up_status: string | null;
    notes: string | null;
};

type MessageRow = {
    id: string;
    created_at: string;
    role: string;
    content: string | null;
};

function fmtInquiry(v: string | null) {
    switch (v) {
        case "about_company":    return { label: "About Us",         className: "bg-indigo-50 text-indigo-700 border-indigo-200",   icon: Building2 };
        case "service_inquiry":  return { label: "Service Inquiry",  className: "bg-blue-50 text-blue-700 border-blue-200",          icon: Layers };
        case "booking":          return { label: "Booking",          className: "bg-emerald-50 text-emerald-700 border-emerald-200", icon: Calendar };
        case "talk_to_human":    return { label: "Talk to Human",    className: "bg-purple-50 text-purple-700 border-purple-200",   icon: PhoneCall };
        case "general_question": return { label: "General Question", className: "bg-slate-50 text-slate-700 border-slate-200",     icon: MessageCircle };
        case "off_topic":        return { label: "Off Topic",        className: "bg-muted text-muted-foreground border-border",    icon: MinusCircle };
        default:                 return { label: v ? v.replace(/_/g, " ") : "—", className: "bg-muted text-muted-foreground border-border", icon: MessageSquare };
    }
}

function fmtLeadStatus(v: string | null) {
    switch (v) {
        case "new":       return { label: "New",       className: "bg-amber-50 text-amber-700 border-amber-200" };
        case "contacted": return { label: "Contacted", className: "bg-blue-50 text-blue-700 border-blue-200" };
        case "closed":    return { label: "Closed",    className: "bg-slate-50 text-slate-600 border-slate-200" };
        case "lost":      return { label: "Lost",      className: "bg-red-50 text-red-600 border-red-200" };
        default:          return { label: v ? v.replace(/_/g, " ") : "—", className: "bg-muted text-muted-foreground border-border" };
    }
}

function fmtOutcome(v: string | null) {
    switch (v) {
        case "booking_link_sent":  return { label: "Booking link sent",  className: "bg-emerald-50 text-emerald-700 border-emerald-200" };
        case "booking_confirmed":  return { label: "Booking opened",     className: "bg-emerald-50 text-emerald-700 border-emerald-200" };
        case "callback_requested": return { label: "Callback requested", className: "bg-blue-50 text-blue-700 border-blue-200" };
        case "contact_captured":   return { label: "Contact captured",   className: "bg-purple-50 text-purple-700 border-purple-200" };
        case "abandoned":          return { label: "Abandoned",          className: "bg-slate-50 text-slate-500 border-slate-200" };
        default:                   return null;
    }
}

function buildSummary(s: SessionRow | null): string {
    if (!s) return "No session summary available.";
    const parts: string[] = [];
    if (s.inquiry_type) parts.push(`Intent: ${fmtInquiry(s.inquiry_type).label}.`);
    if (s.outcome === "contact_captured")   parts.push("Contact information was captured.");
    if (s.outcome === "booking_confirmed")  parts.push("Visitor opened the booking page.");
    if (s.outcome === "booking_link_sent")  parts.push("Booking link was provided.");
    if (s.action_outcome === "callback_requested") parts.push("Callback was requested.");
    if (s.lead_name) parts.push(`Lead: ${s.lead_name}.`);
    return parts.length > 0 ? parts.join(" ") : "No summary available.";
}

export default async function SessionDetailsPage({ params }: PageProps) {
    const { sessionId } = await params;

    if (!sessionId || sessionId === "undefined") {
        return (
            <div className="space-y-2">
                <h1 className="text-lg font-bold text-primary">Session Details</h1>
                <p className="text-sm text-muted-foreground">Session not found.</p>
            </div>
        );
    }

    const supabase = await createClient();
    const { data: userData } = await supabase.auth.getUser();
    if (!userData?.user) {
        return (
            <div className="space-y-2">
                <h1 className="text-lg font-bold text-primary">Session Details</h1>
                <p className="text-sm text-muted-foreground">Please log in.</p>
            </div>
        );
    }

    const [{ data: session }, { data: messages }] =
        await Promise.all([
            supabase
                .from("chat_sessions")
                .select("id,created_at,inquiry_type,service_topic,lead_status,action_outcome,outcome,lead_name,lead_phone,lead_email,inquiry_message,callback_preference,follow_up_status,notes")
                .eq("id", sessionId)
                .single<SessionRow>(),
            supabase
                .from("chat_messages")
                .select("id,created_at,role,content")
                .eq("session_id", sessionId)
                .order("created_at", { ascending: true }),
        ]);

    const transcript = (messages ?? []) as MessageRow[];

    const inquiry    = fmtInquiry(session?.inquiry_type ?? null);
    const leadStatus = fmtLeadStatus(session?.lead_status ?? null);
    const outcome    = fmtOutcome(session?.outcome ?? null);
    const InquiryIcon = inquiry.icon;

    return (
        <div className="space-y-5">
            {/* Back + Banner */}
            <div className="space-y-3">
                <BackButton />

                <div className="rounded-xl bg-primary px-6 py-5 text-white">
                    <p className="text-xs font-semibold tracking-widest text-white/60 uppercase mb-1">Session Details</p>
                    <h1 className="text-2xl font-bold tracking-tight">
                        {session?.lead_name ?? "Unknown Visitor"}
                    </h1>
                    <p className="mt-0.5 text-xs text-white/50 font-mono">Session ID: {sessionId}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                        {session?.inquiry_type && (
                            <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${inquiry.className}`}>
                                <InquiryIcon className="h-3 w-3" /> {inquiry.label}
                            </span>
                        )}
                        {session?.service_topic && (
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700">
                                <Tag className="h-3 w-3" /> {session.service_topic}
                            </span>
                        )}
                        {session?.lead_status && (
                            <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${leadStatus.className}`}>
                                {leadStatus.label}
                            </span>
                        )}
                        {outcome && (
                            <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${outcome.className}`}>
                                {outcome.label}
                            </span>
                        )}
                        <span className="text-xs text-white/50">
                            {session ? new Date(session.created_at).toLocaleString() : ""}
                        </span>
                    </div>
                </div>
            </div>

            {/* Lead info */}
            <div className="rounded-xl border bg-indigo-50 p-5">
                <div className="flex items-center gap-2 mb-4">
                    <User className="h-4 w-4 text-primary" />
                    <h2 className="text-sm font-bold tracking-widest uppercase text-foreground">Lead Information</h2>
                </div>

                {session?.lead_phone ? (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        {[
                            { icon: User,  label: "Name",  value: session.lead_name  ?? "—" },
                            { icon: Phone, label: "Phone", value: session.lead_phone },
                            { icon: Mail,  label: "Email", value: session.lead_email ?? "—" },
                        ].map(({ icon: Icon, label, value }) => (
                            <div key={label} className="rounded-xl border bg-white px-4 py-3 flex items-start gap-3">
                                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 mt-0.5">
                                    <Icon className="h-3.5 w-3.5 text-primary" />
                                </div>
                                <div>
                                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</div>
                                    <div className="text-sm font-medium text-foreground mt-0.5">{value}</div>
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <p className="text-sm text-muted-foreground">No contact information was submitted in this session.</p>
                )}
            </div>

            {/* Summary + Visitor inquiry */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-xl border bg-indigo-50 p-5">
                    <div className="flex items-center gap-2 mb-3">
                        <FileText className="h-4 w-4 text-primary" />
                        <h2 className="text-sm font-bold tracking-widest uppercase text-foreground">Summary</h2>
                    </div>
                    <div className="rounded-xl border bg-white px-4 py-3 text-sm text-muted-foreground leading-relaxed">
                        {buildSummary(session ?? null)}
                    </div>
                </div>

                <div className="rounded-xl border bg-indigo-50 p-5">
                    <div className="flex items-center gap-2 mb-3">
                        <Activity className="h-4 w-4 text-primary" />
                        <h2 className="text-sm font-bold tracking-widest uppercase text-foreground">Visitor Inquiry</h2>
                    </div>
                    <div className="rounded-xl border bg-white px-4 py-3 text-sm text-muted-foreground leading-relaxed min-h-[60px] space-y-2">
                        <p>{session?.inquiry_message ?? "No inquiry message recorded."}</p>
                        {session?.callback_preference && (
                            <p className="text-xs font-medium text-primary">
                                Preference: {session.callback_preference === "callback" ? "Requested a callback" : "Chose to book directly"}
                            </p>
                        )}
                    </div>
                </div>
            </div>

            {/* Session outline */}
            {session && (
                <div className="rounded-xl border bg-indigo-50 p-5">
                    <h2 className="text-sm font-bold tracking-widest uppercase text-foreground mb-4">Session Outline</h2>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                        {[
                            { label: "Created",     value: new Date(session.created_at).toLocaleString() },
                            { label: "Intent",      value: inquiry.label },
                            { label: "Lead Status", value: leadStatus.label },
                            { label: "Outcome",     value: outcome?.label ?? "—" },
                        ].map(({ label, value }) => (
                            <div key={label} className="rounded-xl border bg-white px-4 py-3">
                                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</div>
                                <div className="text-sm font-medium text-foreground mt-1">{value}</div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Follow-up */}
            {session && (
                <FollowUpPanel
                    sessionId={session.id}
                    initialStatus={session.follow_up_status ?? "new"}
                    initialNotes={session.notes ?? ""}
                />
            )}

            {/* Conversation transcript */}
            <div className="rounded-xl border bg-indigo-50 p-5">
                <div className="flex items-center gap-2 mb-4">
                    <MessageSquare className="h-4 w-4 text-primary" />
                    <h2 className="text-sm font-bold tracking-widest uppercase text-foreground">Conversation Transcript</h2>
                </div>

                {transcript.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No messages recorded for this session.</p>
                ) : (
                    <div className="space-y-3">
                        {transcript.map((m) => (
                            <div key={m.id} className={`flex gap-3 ${m.role === "visitor" ? "flex-row-reverse" : ""}`}>
                                <div className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold mt-1 ${
                                    m.role === "bot"
                                        ? "bg-primary/10 text-primary"
                                        : "bg-muted text-muted-foreground"
                                }`}>
                                    {m.role === "bot" ? "AI" : "V"}
                                </div>
                                <div className={`flex-1 rounded-xl border px-4 py-3 text-sm ${
                                    m.role === "bot" ? "bg-white text-foreground" : "bg-primary/5 text-foreground"
                                }`}>
                                    <div className="flex items-center justify-between gap-2 mb-1">
                                        <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                                            {m.role === "bot" ? "Assistant" : "Visitor"}
                                        </span>
                                        <span className="text-[10px] text-muted-foreground/60">
                                            {new Date(m.created_at).toLocaleTimeString()}
                                        </span>
                                    </div>
                                    <p className="leading-relaxed whitespace-pre-wrap">{m.content ?? ""}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

        </div>
    );
}