"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";

const SECTIONS = [
    {
        title: "Total Sessions",
        body: "Every time someone opens and interacts with your chat widget counts as one session. This is your raw engagement number — how many visitors are starting conversations.",
    },
    {
        title: "Contacts Captured",
        body: "A contact is captured when a visitor provides their name, phone number, and email through the conversation. This is the core goal of the widget — turning anonymous visitors into identifiable leads you can follow up with.",
    },
    {
        title: "Conversion Rate",
        body: "Contacts captured divided by total sessions, shown as a percentage. If yours is low, check the Intent Breakdown to see whether visitors are mostly asking general questions rather than engaging with your services.",
    },
    {
        title: "Outcome Breakdown",
        body: "Shows how each session ended. Contact Captured means the visitor submitted their info. Booking Opened means they clicked the booking link. Booking Link Sent means the link was provided but not confirmed clicked. Callback Requested means they chose to be called back. Abandoned means the session ended without a captured lead.",
    },
    {
        title: "Intent Breakdown",
        body: "Shows what visitors were asking about. About Us sessions are questions about your business — hours, background, team. Service Inquiry sessions are questions about specific services you offer. Booking sessions are visitors who wanted to schedule. Talk to Human sessions requested a callback. High off-topic or general rates may indicate a gap in your knowledge base.",
    },
];

export function AnalyticsExplainer() {
    const [open, setOpen] = useState(false);

    return (
        <div className="rounded-xl border bg-indigo-50 overflow-hidden">
            <button
                onClick={() => setOpen((v) => !v)}
                className="w-full flex items-center justify-between px-5 py-3 text-left hover:bg-indigo-100/60 transition-colors"
            >
                <div className="flex items-center gap-2">
                    <span className="text-xs font-bold tracking-widest uppercase text-primary">
                        How to read this page
                    </span>
                    <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                        Guide
                    </span>
                </div>
                {open
                    ? <ChevronUp className="h-4 w-4 text-primary shrink-0" />
                    : <ChevronDown className="h-4 w-4 text-primary shrink-0" />
                }
            </button>

            {open && (
                <div className="border-t px-5 py-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 bg-white">
                    {SECTIONS.map(({ title, body }) => (
                        <div key={title} className="space-y-1">
                            <div className="text-xs font-bold text-foreground">{title}</div>
                            <p className="text-xs text-muted-foreground leading-relaxed">{body}</p>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}