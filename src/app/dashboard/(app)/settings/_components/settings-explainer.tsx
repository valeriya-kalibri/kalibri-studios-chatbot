"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";

const SECTIONS = [
    {
        title: "Profile",
        body: "Your name, business name, and description are injected directly into the chatbot's personality. The assistant introduces itself on behalf of your business and uses your description to answer questions accurately — keep it current.",
    },
    {
        title: "Services & Coverage",
        body: "The services list tells the chatbot exactly what you offer. It uses this to qualify visitors, answer service questions, and decide when to redirect off-topic conversations back to what you do. One service per line — be specific.",
    },
    {
        title: "Availability",
        body: "Business hours let the chatbot give accurate answers when visitors ask if your team is available. They don't restrict when the widget runs — it's always on — but they inform the conversation.",
    },
    {
        title: "Website",
        body: "Your website URL and platform are used to generate the correct widget install instructions. The installation preference tells the Kalibri team how you'd like the widget added to your site.",
    },
    {
        title: "Brand",
        body: "Your logo and brand color appear directly in the chat widget. The color applies to the header, the send button, and the visitor message bubbles — use your primary brand color for a seamless look.",
    },
    {
        title: "Lead Notifications",
        body: "When a visitor submits their contact info, you get an alert here. Set your preferred channel (email, SMS, or both), the email address alerts should go to, and the phone number for SMS. Make sure this is configured before going live — otherwise captured leads won't trigger a notification.",
    },
];

export function SettingsExplainer() {
    const [open, setOpen] = useState(false);

    return (
        <div className="rounded-xl border bg-indigo-50 overflow-hidden">
            <button
                onClick={() => setOpen((v) => !v)}
                className="w-full flex items-center justify-between px-5 py-3 text-left hover:bg-indigo-100/60 transition-colors"
            >
                <div className="flex items-center gap-2">
                    <span className="text-xs font-bold tracking-widest uppercase text-primary">
                        What these settings do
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