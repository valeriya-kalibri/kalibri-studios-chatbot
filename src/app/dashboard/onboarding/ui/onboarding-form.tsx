"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const DAYS = [
    { key: "mon", label: "Mon" },
    { key: "tue", label: "Tue" },
    { key: "wed", label: "Wed" },
    { key: "thu", label: "Thu" },
    { key: "fri", label: "Fri" },
    { key: "sat", label: "Sat" },
    { key: "sun", label: "Sun" },
] as const;

type DayKey = (typeof DAYS)[number]["key"];
interface DayConfig { open: boolean; from: string; to: string; }
type HoursConfig = Record<DayKey, DayConfig>;

const DEFAULT_HOURS: HoursConfig = {
    mon: { open: true,  from: "08:00", to: "17:00" },
    tue: { open: true,  from: "08:00", to: "17:00" },
    wed: { open: true,  from: "08:00", to: "17:00" },
    thu: { open: true,  from: "08:00", to: "17:00" },
    fri: { open: true,  from: "08:00", to: "17:00" },
    sat: { open: false, from: "08:00", to: "12:00" },
    sun: { open: false, from: "08:00", to: "12:00" },
};

const INSTALL_OPTIONS = [
    { id: "self",      label: "I'll add it myself",              description: "See the instructions on the Widget Install page" },
    { id: "developer", label: "I have a developer who can add it", description: "We'll send them the embed code" },
    { id: "kalibri",   label: "I'd like Kalibri to handle it",   description: "We'll request access to your site" },
] as const;

const PLATFORMS = ["WordPress", "Squarespace", "Wix", "Webflow", "Shopify", "Custom HTML", "Other"];

function isValidHex(val: string) {
    return /^#[0-9A-Fa-f]{6}$/.test(val);
}

function FieldLabel({ children }: { children: React.ReactNode }) {
    return (
        <label className="text-xs font-semibold text-primary uppercase tracking-wider">
            {children}
        </label>
    );
}

function StepIndicator({ current }: { current: number }) {
    const steps = ["Your business", "Booking & website", "Setup"];
    return (
        <div className="flex items-center gap-2 mb-6">
            {steps.map((label, i) => {
                const n = i + 1;
                const active = n === current;
                const done = n < current;
                return (
                    <React.Fragment key={n}>
                        <div className="flex flex-col items-center gap-1 min-w-0">
                            <div className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold transition-colors ${
                                active ? "bg-primary text-white" : done ? "bg-primary/20 text-primary" : "bg-muted text-muted-foreground"
                            }`}>
                                {n}
                            </div>
                            <span className={`text-[10px] font-medium whitespace-nowrap ${active ? "text-primary" : "text-muted-foreground"}`}>
                                {label}
                            </span>
                        </div>
                        {n < steps.length && (
                            <div className={`h-px flex-1 mb-4 ${done ? "bg-primary/40" : "bg-muted"}`} />
                        )}
                    </React.Fragment>
                );
            })}
        </div>
    );
}

export function OnboardingForm({
    email,
    initial,
}: {
    email: string;
    initial: {
        full_name: string;
        phone: string;
        business_name: string;
        business_description: string;
        services_offered: string[];
        booking_url: string;
        website_url: string;
        website_platform: string;
        widget_install_preference: string;
        primary_color: string;
        business_hours: string | null;
    };
}) {
    const [step, setStep] = React.useState(1);

    // Step 1 — Business identity
    const [fullName,    setFullName]    = React.useState(initial.full_name);
    const [phone,       setPhone]       = React.useState(initial.phone);
    const [businessName, setBusinessName] = React.useState(initial.business_name);
    const [description, setDescription] = React.useState(initial.business_description);
    const [services,    setServices]    = React.useState(initial.services_offered.join("\n"));

    // Step 2 — Booking & website
    const [bookingUrl,      setBookingUrl]      = React.useState(initial.booking_url);
    const [websiteUrl,      setWebsiteUrl]      = React.useState(initial.website_url);
    const [websitePlatform, setWebsitePlatform] = React.useState(() => {
        if (!initial.website_platform) return "";
        return PLATFORMS.includes(initial.website_platform) ? initial.website_platform : "Other";
    });
    const [websitePlatformOther, setWebsitePlatformOther] = React.useState(() => {
        if (!initial.website_platform || PLATFORMS.includes(initial.website_platform)) return "";
        return initial.website_platform;
    });

    // Step 3 — Setup
    const [installPref, setInstallPref] = React.useState(initial.widget_install_preference);
    const [brandColor,  setBrandColor]  = React.useState(initial.primary_color || "#2563eb");
    const [hours, setHours] = React.useState<HoursConfig>(() => {
        if (initial.business_hours) {
            try { return { ...DEFAULT_HOURS, ...JSON.parse(initial.business_hours) }; } catch {}
        }
        return DEFAULT_HOURS;
    });

    const [loading, setLoading] = React.useState(false);
    const [error,   setError]   = React.useState<string | null>(null);

    const colorValid = isValidHex(brandColor);

    function updateHour(day: DayKey, field: keyof DayConfig, value: string | boolean) {
        setHours(prev => ({ ...prev, [day]: { ...prev[day], [field]: value } }));
    }

    async function onFinish() {
        setLoading(true);
        setError(null);

        const res = await fetch("/api/profile/onboarding", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                full_name:                fullName,
                phone,
                business_name:            businessName,
                business_description:     description,
                services_offered:         services.split("\n").map(s => s.trim()).filter(Boolean),
                booking_url:              bookingUrl.trim()      || null,
                website_url:              websiteUrl.trim()      || null,
                website_platform:         (websitePlatform === "Other" ? websitePlatformOther.trim() : websitePlatform) || null,
                widget_install_preference: installPref           || null,
                primary_color:            colorValid ? brandColor : null,
                business_hours:           hours,
            }),
        });

        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
            setError(json?.error ?? "Failed to save. Please try again.");
            setLoading(false);
            return;
        }

        window.location.href = "/dashboard";
    }

    return (
        <div>
            <StepIndicator current={step} />

            {/* ── Step 1: Business identity ── */}
            {step === 1 && (
                <div className="rounded-xl border bg-indigo-50 p-5 space-y-4">
                    <div>
                        <h2 className="text-sm font-bold tracking-widest uppercase">Your business</h2>
                        <p className="text-xs text-muted-foreground mt-0.5">
                            This is injected into your chatbot's identity and responses.
                        </p>
                    </div>

                    <div className="space-y-1.5">
                        <FieldLabel>Email</FieldLabel>
                        <div className="rounded-lg border bg-white px-3 py-2 text-sm text-muted-foreground">
                            {email}
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <FieldLabel>Your name</FieldLabel>
                        <Input
                            className="bg-white"
                            value={fullName}
                            onChange={e => setFullName(e.target.value)}
                            placeholder="Jane Smith"
                            required
                        />
                    </div>

                    <div className="space-y-1.5">
                        <FieldLabel>Phone number</FieldLabel>
                        <Input
                            className="bg-white"
                            value={phone}
                            onChange={e => setPhone(e.target.value)}
                            placeholder="(321) 555-0100"
                            type="tel"
                        />
                    </div>

                    <div className="space-y-1.5">
                        <FieldLabel>Business name</FieldLabel>
                        <Input
                            className="bg-white"
                            value={businessName}
                            onChange={e => setBusinessName(e.target.value)}
                            placeholder="e.g., Acme Services LLC"
                            required
                        />
                    </div>

                    <div className="space-y-1.5">
                        <FieldLabel>What does your business do?</FieldLabel>
                        <textarea
                            className="w-full min-h-[90px] rounded-lg border bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                            value={description}
                            onChange={e => setDescription(e.target.value)}
                            placeholder="Briefly describe what you offer and who you serve."
                        />
                    </div>

                    <div className="space-y-1.5">
                        <FieldLabel>Services offered</FieldLabel>
                        <p className="text-xs text-muted-foreground -mt-1">One per line.</p>
                        <textarea
                            className="w-full min-h-[100px] rounded-lg border bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                            value={services}
                            onChange={e => setServices(e.target.value)}
                            placeholder={"e.g.\nWeb Design\nSEO & Content\nBrand Strategy"}
                        />
                    </div>
                </div>
            )}

            {/* ── Step 2: Booking & website ── */}
            {step === 2 && (
                <div className="rounded-xl border bg-indigo-50 p-5 space-y-4">
                    <div>
                        <h2 className="text-sm font-bold tracking-widest uppercase">Booking & website</h2>
                        <p className="text-xs text-muted-foreground mt-0.5">
                            Where visitors book, and where the widget will live.
                        </p>
                    </div>

                    <div className="space-y-1.5">
                        <FieldLabel>Booking link</FieldLabel>
                        <p className="text-xs text-muted-foreground -mt-1">
                            Sent to visitors when they want to book or speak with someone.
                        </p>
                        <Input
                            className="bg-white font-mono text-xs"
                            value={bookingUrl}
                            onChange={e => setBookingUrl(e.target.value)}
                            placeholder="https://calendly.com/yourname"
                            type="url"
                        />
                    </div>

                    <div className="space-y-1.5">
                        <FieldLabel>Website URL</FieldLabel>
                        <Input
                            className="bg-white"
                            value={websiteUrl}
                            onChange={e => setWebsiteUrl(e.target.value)}
                            placeholder="https://yourbusiness.com"
                            type="url"
                        />
                    </div>

                    <div className="space-y-1.5">
                        <FieldLabel>Website platform</FieldLabel>
                        <select
                            className="h-9 w-full rounded-lg border bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                            value={websitePlatform}
                            onChange={e => {
                                setWebsitePlatform(e.target.value);
                                if (e.target.value !== "Other") setWebsitePlatformOther("");
                            }}
                        >
                            <option value="">Select platform…</option>
                            {PLATFORMS.map(p => <option key={p} value={p}>{p}</option>)}
                        </select>
                        {websitePlatform === "Other" && (
                            <Input
                                className="bg-white mt-1.5"
                                value={websitePlatformOther}
                                onChange={e => setWebsitePlatformOther(e.target.value)}
                                placeholder="Describe your platform…"
                                autoFocus
                            />
                        )}
                    </div>
                </div>
            )}

            {/* ── Step 3: Setup ── */}
            {step === 3 && (
                <div className="rounded-xl border bg-indigo-50 p-5 space-y-4">
                    <div>
                        <h2 className="text-sm font-bold tracking-widest uppercase">Setup</h2>
                        <p className="text-xs text-muted-foreground mt-0.5">
                            How you'd like the widget installed, your brand color, and your hours.
                        </p>
                    </div>

                    <div className="space-y-2">
                        <FieldLabel>Widget installation</FieldLabel>
                        <div className="space-y-2">
                            {INSTALL_OPTIONS.map(opt => (
                                <label
                                    key={opt.id}
                                    className={`flex items-start gap-3 rounded-lg border bg-white px-4 py-3 cursor-pointer transition-colors ${
                                        installPref === opt.id
                                            ? "border-primary bg-primary/5"
                                            : "hover:bg-indigo-50/60"
                                    }`}
                                >
                                    <input
                                        type="radio"
                                        name="widget_install_preference"
                                        value={opt.id}
                                        checked={installPref === opt.id}
                                        onChange={() => setInstallPref(opt.id)}
                                        className="mt-0.5 shrink-0 accent-primary"
                                    />
                                    <div>
                                        <p className="text-sm font-medium text-foreground">{opt.label}</p>
                                        <p className="text-xs text-muted-foreground mt-0.5">{opt.description}</p>
                                    </div>
                                </label>
                            ))}
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <FieldLabel>Brand color</FieldLabel>
                        <div className="flex items-center gap-2">
                            <div
                                className="h-9 w-9 shrink-0 rounded-lg border transition-colors"
                                style={{ background: colorValid ? brandColor : "#e5e7eb" }}
                            />
                            <Input
                                className="bg-white font-mono"
                                value={brandColor}
                                onChange={e => setBrandColor(e.target.value)}
                                placeholder="#2563eb"
                                maxLength={7}
                            />
                            <input
                                type="color"
                                value={colorValid ? brandColor : "#2563eb"}
                                onChange={e => setBrandColor(e.target.value)}
                                className="h-9 w-9 shrink-0 cursor-pointer rounded-lg border p-0.5 bg-white"
                                title="Open color picker"
                            />
                        </div>
                        {brandColor && !colorValid && (
                            <p className="text-xs text-destructive">
                                Enter a valid hex color, e.g. <span className="font-mono">#2563eb</span>
                            </p>
                        )}
                        <p className="text-xs text-muted-foreground">
                            Appears in the widget header and buttons. You can change this anytime in Settings.
                        </p>
                    </div>

                    <div className="space-y-1.5">
                        <FieldLabel>Business hours</FieldLabel>
                        <div className="rounded-lg border bg-white divide-y text-sm overflow-hidden">
                            {DAYS.map(({ key, label }) => {
                                const day = hours[key];
                                return (
                                    <div key={key} className="flex items-center gap-3 px-3 py-2">
                                        <label className="flex items-center gap-2 w-20 shrink-0 cursor-pointer select-none">
                                            <input
                                                type="checkbox"
                                                checked={day.open}
                                                onChange={e => updateHour(key, "open", e.target.checked)}
                                                className="rounded"
                                            />
                                            <span className={day.open ? "font-medium text-foreground" : "text-muted-foreground"}>
                                                {label}
                                            </span>
                                        </label>
                                        {day.open ? (
                                            <div className="flex items-center gap-2">
                                                <input
                                                    type="time"
                                                    value={day.from}
                                                    onChange={e => updateHour(key, "from", e.target.value)}
                                                    className="h-7 rounded border px-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary/30"
                                                />
                                                <span className="text-xs text-muted-foreground">to</span>
                                                <input
                                                    type="time"
                                                    value={day.to}
                                                    onChange={e => updateHour(key, "to", e.target.value)}
                                                    className="h-7 rounded border px-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary/30"
                                                />
                                            </div>
                                        ) : (
                                            <span className="text-xs text-muted-foreground italic">Closed</span>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>
            )}

            {error && (
                <div className="mt-4 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
                    {error}
                </div>
            )}

            <div className="flex justify-between mt-4">
                {step > 1 ? (
                    <Button type="button" variant="outline" className="bg-white" onClick={() => setStep(s => s - 1)}>
                        ← Back
                    </Button>
                ) : <div />}

                {step < 3 ? (
                    <Button type="button" onClick={() => setStep(s => s + 1)}>
                        Next →
                    </Button>
                ) : (
                    <Button type="button" onClick={onFinish} disabled={loading} className="px-8">
                        {loading ? "Saving…" : "Finish setup →"}
                    </Button>
                )}
            </div>
        </div>
    );
}