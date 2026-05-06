import type { ReactNode } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { User } from "lucide-react";

type Params = { id: string };

type ProfileRow = {

    id: string;
    email: string | null;
    full_name: string | null;
    business_name: string | null;
    business_phone: string | null;
    business_description: string | null;
    services_offered: string[] | null;
    service_area: string | null;
    website_url: string | null;
    website_platform: string | null;
    widget_install_preference: string | null;
    primary_color: string | null;
    logo_url: string | null;
    sms_alert_number: string | null;
    notification_preference: string | null;
    notification_email: string | null;
    business_hours: Record<string, unknown> | null;
    booking_url: string | null;
    account_status: string | null;
    cancelled_at: string | null;
    cancel_reason: string | null;
    onboarding_completed: boolean;
    role: string | null;
    widget_key: string | null;
    created_at: string | null;
};

function Field({ label, value }: { label: string; value: ReactNode }) {
    return (
        <div className="space-y-1">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
            <div className="text-sm text-foreground">{value ?? <span className="text-muted-foreground/60">—</span>}</div>
        </div>
    );
}

function StatusBadge({ status }: { status: string | null }) {
    if (status === "cancelled") {
        return <span className="inline-flex items-center rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-600">Cancelled</span>;
    }
    return <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">Active</span>;
}

function RoleBadge({ role }: { role: string | null }) {
    if (role === "admin") {
        return <span className="inline-flex items-center rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">Admin</span>;
    }
    return <span className="inline-flex items-center rounded-full border border-border bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">{role ?? "client"}</span>;
}

function SectionCard({ title, children }: { title: string; children: ReactNode }) {
    return (
        <div className="rounded-xl border bg-white shadow-sm overflow-hidden">
            <div className="px-5 py-3 border-b bg-muted/30">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{title}</span>
            </div>
            <div className="px-5 py-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                {children}
            </div>
        </div>
    );
}

function fmt(dt: string | null) {
    if (!dt) return null;
    return new Date(dt).toLocaleString();
}

export default async function AdminUserDetailPage({
    params,
}: {
    params: Promise<Params>;
}) {
    const { id } = await params;
    const supabase = await createClient();

    const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select(
            "id,email,full_name,business_name,business_phone,business_description,services_offered,service_area,website_url,website_platform,widget_install_preference,primary_color,logo_url,sms_alert_number,notification_preference,notification_email,business_hours,booking_url,account_status,cancelled_at,cancel_reason,onboarding_completed,role,widget_key,created_at"
        )
        .eq("id", id)
        .maybeSingle();

    if (profileError) {
        return (
            <div className="space-y-3">
                <h1 className="text-xl font-semibold text-primary">User</h1>
                <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
                    Failed to load user profile: {profileError.message}
                </div>
            </div>
        );
    }

    if (!profile) notFound();

    const p = profile as ProfileRow;
    const displayName = p.full_name || p.email || "User";

    return (
        <div className="space-y-5">
            {/* Banner */}
            <div className="rounded-xl bg-primary px-6 py-5 text-white flex items-center justify-between">
                <div>
                    <p className="text-xs font-semibold tracking-widest text-white/60 uppercase mb-1">Admin · Users</p>
                    <h1 className="text-2xl font-bold tracking-tight">{displayName}</h1>
                    <p className="mt-1 text-sm text-white/70">{p.business_name ?? "No business name set"}</p>
                </div>
                <div className="hidden sm:flex h-12 w-12 items-center justify-center rounded-xl bg-white/10">
                    <User className="h-6 w-6 text-white" />
                </div>
            </div>

            {/* Back link */}
            <Link
                href="/admin/users"
                className="inline-flex items-center text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
            >
                ← Back to Users
            </Link>

            {/* Account */}
            <SectionCard title="Account">
                <Field label="Email" value={p.email} />
                <Field label="Role" value={<RoleBadge role={p.role} />} />
                <Field label="Account status" value={<StatusBadge status={p.account_status} />} />
                <Field label="Onboarding" value={
                    p.onboarding_completed
                        ? <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">Complete</span>
                        : <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700">Incomplete</span>
                } />
                <Field label="Joined" value={fmt(p.created_at)} />
                <Field label="Widget ID" value={
                    p.widget_key
                        ? <span className="font-mono text-xs break-all">{p.widget_key}</span>
                        : null
                } />
                {p.account_status === "cancelled" && (
                    <>
                        <Field label="Cancelled at" value={fmt(p.cancelled_at)} />
                        <Field label="Cancellation reason" value={p.cancel_reason} />
                    </>
                )}
            </SectionCard>

            {/* Profile */}
            <SectionCard title="Profile">
                <Field label="Full name" value={p.full_name} />
                <Field label="Business name" value={p.business_name} />
                <Field label="Business phone" value={p.business_phone} />
                <Field label="Service area" value={p.service_area} />
                <div className="sm:col-span-2">
                    <Field label="Business description" value={
                        p.business_description
                            ? <span className="whitespace-pre-wrap">{p.business_description}</span>
                            : null
                    } />
                </div>
                <div className="sm:col-span-2">
                    <Field label="Services offered" value={
                        p.services_offered && p.services_offered.length > 0
                            ? <ul className="list-disc list-inside space-y-0.5">{p.services_offered.map((s, i) => <li key={i}>{s}</li>)}</ul>
                            : null
                    } />
                </div>
            </SectionCard>

            {/* Website & Widget */}
            <SectionCard title="Website & Widget">
                <Field label="Website URL" value={
                    p.website_url
                        ? <a href={p.website_url} target="_blank" rel="noreferrer" className="text-primary underline underline-offset-2">{p.website_url}</a>
                        : null
                } />
                <Field label="Platform" value={p.website_platform} />
                <Field label="Install preference" value={p.widget_install_preference} />
                <Field label="Booking URL" value={
                    p.booking_url
                        ? <a href={p.booking_url} target="_blank" rel="noreferrer" className="text-primary underline underline-offset-2">{p.booking_url}</a>
                        : null
                } />
            </SectionCard>

            {/* Brand */}
            <SectionCard title="Brand">
                <Field label="Brand color" value={
                    p.primary_color
                        ? (
                            <span className="inline-flex items-center gap-2">
                                <span className="h-4 w-4 rounded-full border" style={{ backgroundColor: p.primary_color }} />
                                {p.primary_color}
                            </span>
                        )
                        : null
                } />
                <Field label="Logo" value={
                    p.logo_url
                        ? <img src={p.logo_url} alt="Logo" className="h-10 w-auto rounded border object-contain" />
                        : null
                } />
            </SectionCard>

            {/* Notifications */}
            <SectionCard title="Lead Notifications">
                <Field label="Notify via" value={p.notification_preference} />
                <Field label="Notification email" value={p.notification_email} />
                <Field label="SMS alert number" value={p.sms_alert_number} />
            </SectionCard>
        </div>
    );
}
