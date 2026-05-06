"use client";

import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useCallback } from "react";

type Props = {
    services: string[];
};

const TYPES = [
    { value: "",                 label: "All" },
    { value: "about_company",    label: "About Us" },
    { value: "service_inquiry",  label: "Service" },
    { value: "booking",          label: "Booking" },
    { value: "talk_to_human",    label: "Talk to Human" },
    { value: "general_question", label: "General Q" },
    { value: "off_topic",        label: "Off Topic" },
] as const;

const DATES = [
    { value: "",       label: "All time" },
    { value: "today",  label: "Today" },
    { value: "week",   label: "This week" },
    { value: "month",  label: "This month" },
] as const;

export function ChatFilters({ services }: Props) {
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();

    const activeType    = searchParams.get("type")    ?? "";
    const activeDate    = searchParams.get("date")    ?? "";
    const activeService = searchParams.get("service") ?? "";

    const set = useCallback(
        (key: string, value: string) => {
            const params = new URLSearchParams(searchParams.toString());
            if (value) {
                params.set(key, value);
            } else {
                params.delete(key);
            }
            router.push(`${pathname}?${params.toString()}`);
        },
        [router, pathname, searchParams]
    );

    const filterBtn = (active: boolean) =>
        `rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
            active
                ? "border-primary bg-primary text-white"
                : "border-border bg-white text-muted-foreground hover:border-primary/40 hover:text-foreground"
        }`;

    return (
        <div className="flex flex-wrap gap-4">
            {/* Intent */}
            <div className="space-y-1.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Intent</p>
                <div className="flex flex-wrap gap-1.5">
                    {TYPES.map(({ value, label }) => (
                        <button key={value} onClick={() => set("type", value)} className={filterBtn(activeType === value)}>
                            {label}
                        </button>
                    ))}
                </div>
            </div>

            {/* Service — only shown when the client has services configured */}
            {services.length > 0 && (
                <div className="space-y-1.5">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Service</p>
                    <div className="flex flex-wrap gap-1.5">
                        <button onClick={() => set("service", "")} className={filterBtn(activeService === "")}>
                            All
                        </button>
                        {services.map((s) => (
                            <button key={s} onClick={() => set("service", s)} className={filterBtn(activeService === s)}>
                                {s}
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {/* Date */}
            <div className="space-y-1.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Date</p>
                <div className="flex flex-wrap gap-1.5">
                    {DATES.map(({ value, label }) => (
                        <button key={value} onClick={() => set("date", value)} className={filterBtn(activeDate === value)}>
                            {label}
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
}