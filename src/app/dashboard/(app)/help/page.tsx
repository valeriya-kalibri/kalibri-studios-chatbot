"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";

type Topic = {
    id: string;
    title: string;
    content: React.ReactNode;
};

const topics: Topic[] = [
    {
        id: "overview",
        title: "Dashboard Overview",
        content: (
            <div className="space-y-3 text-sm text-muted-foreground">
                <p>
                    The <strong className="text-foreground">Dashboard</strong> is your home base. It shows a real-time
                    snapshot of how your AI assistant is performing.
                </p>
                <ul className="space-y-2 list-none">
                    <li><span className="font-semibold text-foreground">Today&apos;s Leads</span> — visitors whose name (and ideally phone/email) was captured today.</li>
                    <li><span className="font-semibold text-foreground">Today&apos;s Sessions</span> — total conversations started today, regardless of whether contact info was collected.</li>
                    <li><span className="font-semibold text-foreground">New This Week</span> — leads captured in the last 7 days.</li>
                    <li><span className="font-semibold text-foreground">Conversion Rate</span> — percentage of all sessions where at least a name was captured (all-time).</li>
                </ul>
                <p>
                    The <strong className="text-foreground">Follow-up Tracker</strong> shows captured leads grouped by
                    whether they&apos;ve been followed up. Click any lead to open the conversation and update their status.
                </p>
                <p>
                    <strong className="text-foreground">Recent Activity</strong> shows the last 5 conversations with their
                    intent type and whether a lead was captured.
                </p>
            </div>
        ),
    },
    {
        id: "how-ai-works",
        title: "How the AI Assistant Works",
        content: (
            <div className="space-y-3 text-sm text-muted-foreground">
                <p>
                    When a visitor sends a message, the AI runs through a pipeline of steps before responding:
                </p>
                <ol className="space-y-2 list-decimal list-inside">
                    <li>
                        <span className="font-semibold text-foreground">Load your profile</span> — the assistant reads your business
                        name, description, services, booking link, and hours from your Settings. Nothing is hardcoded.
                    </li>
                    <li>
                        <span className="font-semibold text-foreground">Classify intent</span> — it categorizes the visitor&apos;s
                        message into one of six intent types (see &quot;Intent Types&quot; below).
                    </li>
                    <li>
                        <span className="font-semibold text-foreground">Search the knowledge base</span> — for business or service
                        questions, it searches your uploaded documents to find relevant answers.
                    </li>
                    <li>
                        <span className="font-semibold text-foreground">Collect contact info</span> — for booking or callback
                        requests, it asks for name, phone, and email one field at a time.
                    </li>
                    <li>
                        <span className="font-semibold text-foreground">Generate a response</span> — it composes a reply using
                        your profile context and any retrieved knowledge.
                    </li>
                    <li>
                        <span className="font-semibold text-foreground">Log to database</span> — the message, intent, and any
                        captured contact data are saved.
                    </li>
                </ol>
                <p>
                    The assistant is designed to carry a natural conversation — it will not push booking links on every
                    message. It waits until the visitor expresses interest or until after a few exchanges.
                </p>
            </div>
        ),
    },
    {
        id: "intent-types",
        title: "Intent Types Explained",
        content: (
            <div className="space-y-3 text-sm text-muted-foreground">
                <p>Every conversation is classified into one of these intent types:</p>
                <ul className="space-y-3 list-none">
                    <li>
                        <span className="inline-block rounded-full border bg-indigo-50 text-indigo-700 border-indigo-200 px-2 py-0.5 text-[11px] font-medium mr-2">About Us</span>
                        <span className="font-semibold text-foreground">about_company</span> — visitor is asking general questions about your business (what you do, your story, your team). The AI searches your knowledge base and answers from that context.
                    </li>
                    <li>
                        <span className="inline-block rounded-full border bg-blue-50 text-blue-700 border-blue-200 px-2 py-0.5 text-[11px] font-medium mr-2">Service</span>
                        <span className="font-semibold text-foreground">service_inquiry</span> — visitor is asking about a specific service you offer. The AI matches it to your services list and searches the KB for details.
                    </li>
                    <li>
                        <span className="inline-block rounded-full border bg-emerald-50 text-emerald-700 border-emerald-200 px-2 py-0.5 text-[11px] font-medium mr-2">Booking</span>
                        <span className="font-semibold text-foreground">booking</span> — visitor wants to book or asks about pricing. The AI collects name, phone, and email, then provides your booking link.
                    </li>
                    <li>
                        <span className="inline-block rounded-full border bg-violet-50 text-violet-700 border-violet-200 px-2 py-0.5 text-[11px] font-medium mr-2">Callback</span>
                        <span className="font-semibold text-foreground">talk_to_human</span> — visitor wants to speak with someone. The AI collects contact info and asks whether they want a callback or to book directly.
                    </li>
                    <li>
                        <span className="inline-block rounded-full border bg-sky-50 text-sky-700 border-sky-200 px-2 py-0.5 text-[11px] font-medium mr-2">General</span>
                        <span className="font-semibold text-foreground">general_question</span> — a broad question not specific to your services. The AI answers briefly, then pivots back to your business.
                    </li>
                    <li>
                        <span className="inline-block rounded-full border bg-amber-50 text-amber-700 border-amber-200 px-2 py-0.5 text-[11px] font-medium mr-2">Off-topic</span>
                        <span className="font-semibold text-foreground">off_topic</span> — unrelated to your business (e.g. sports, weather). The AI politely declines and redirects to what you do.
                    </li>
                </ul>
            </div>
        ),
    },
    {
        id: "lead-capture",
        title: "Lead Capture Flow",
        content: (
            <div className="space-y-3 text-sm text-muted-foreground">
                <p>
                    A lead is captured whenever a visitor shares contact information. There are two outcomes:
                </p>
                <ul className="space-y-2 list-none">
                    <li>
                        <span className="font-semibold text-emerald-700">Contact Captured</span> — name, phone, and email were all collected in the same session.
                    </li>
                    <li>
                        <span className="font-semibold text-orange-600">Partial Contact</span> — at minimum a name was captured, but phone or email was not. This still counts as a lead.
                    </li>
                </ul>
                <p>
                    The collection happens one field at a time — the assistant asks for name, then phone, then email
                    without presenting a form. This feels more natural to visitors.
                </p>
                <p>
                    Once contact info is fully collected, you receive an <strong className="text-foreground">email alert</strong> to your
                    notification email address (configured in Settings). The alert includes the visitor&apos;s name, phone,
                    email, and what they were inquiring about.
                </p>
                <p>
                    After contact is collected, the assistant asks the visitor whether they prefer a
                    <strong className="text-foreground"> callback</strong> from your team or to
                    <strong className="text-foreground"> book directly</strong> using your booking link.
                </p>
            </div>
        ),
    },
    {
        id: "chat-logs",
        title: "Chat Logs",
        content: (
            <div className="space-y-3 text-sm text-muted-foreground">
                <p>
                    The <strong className="text-foreground">Chat Logs</strong> tab shows every conversation session
                    your widget has captured.
                </p>
                <ul className="space-y-2 list-none">
                    <li><span className="font-semibold text-foreground">Session list</span> — filterable table of all sessions, sorted newest first. Each row shows the visitor name (or &quot;Unknown&quot;), intent type, outcome, and date.</li>
                    <li><span className="font-semibold text-foreground">Session detail</span> — click any session to see the full transcript, captured contact fields, inquiry type, and outcome. You can update the <strong>Lead Status</strong> (new / contacted / closed / lost) and <strong>Follow-up Status</strong> from here.</li>
                    <li><span className="font-semibold text-foreground">Lead Status</span> — tracks where you are in following up with the visitor. Set it manually after you&apos;ve made contact.</li>
                    <li><span className="font-semibold text-foreground">Outcome</span> — set by the AI automatically: <em>contact_captured</em>, <em>partial_contact</em>, <em>booking_link_sent</em>, or <em>abandoned</em>. The outcome only moves forward — it will never be downgraded once a lead is captured.</li>
                </ul>
            </div>
        ),
    },
    {
        id: "analytics",
        title: "Analytics",
        content: (
            <div className="space-y-3 text-sm text-muted-foreground">
                <p>
                    The <strong className="text-foreground">Analytics</strong> tab gives you metrics to understand
                    how your chatbot is performing. You can filter by time range (7 / 30 / 90 days) and by intent type.
                </p>
                <ul className="space-y-2 list-none">
                    <li><span className="font-semibold text-foreground">Total Sessions</span> — all conversations in the selected period.</li>
                    <li><span className="font-semibold text-foreground">Contacts Captured</span> — sessions where at least a visitor name was captured.</li>
                    <li><span className="font-semibold text-foreground">Conversion Rate</span> — contacts captured divided by total sessions.</li>
                    <li><span className="font-semibold text-foreground">Outcome breakdown</span> — how conversations ended: contact captured, booking opened, booking link sent, callback requested, or abandoned.</li>
                    <li><span className="font-semibold text-foreground">Service Inquiries</span> — which specific services visitors asked about, pulled from all conversation types. A visitor who asked about &quot;AI Voice Agent&quot; and then booked will appear here even though the session&apos;s intent is &quot;Booking&quot;. This gives you a true picture of what&apos;s driving interest.</li>
                    <li><span className="font-semibold text-foreground">Intent breakdown</span> — how sessions are distributed across intent types: About Us, Service Inquiry, Booking, Talk to Human, General, Off Topic.</li>
                </ul>
            </div>
        ),
    },
    {
        id: "leads",
        title: "Leads",
        content: (
            <div className="space-y-3 text-sm text-muted-foreground">
                <p>
                    The <strong className="text-foreground">Leads</strong> tab filters sessions down to only those
                    where a name was captured — your actual sales pipeline.
                </p>
                <ul className="space-y-2 list-none">
                    <li><span className="font-semibold text-foreground">Who shows up here</span> — any session where <em>lead_name</em> is set, regardless of whether phone/email were also collected. Partial captures count.</li>
                    <li><span className="font-semibold text-foreground">Contact fields</span> — name, phone, and email are shown if captured. Click a lead to view the full conversation.</li>
                    <li><span className="font-semibold text-foreground">Lead Status</span> — update this as you work through your pipeline: New → Contacted → Closed or Lost.</li>
                    <li><span className="font-semibold text-foreground">Callback preference</span> — if the visitor said they prefer a callback vs. booking directly, that&apos;s noted on the session.</li>
                </ul>
            </div>
        ),
    },
    {
        id: "knowledge-base",
        title: "Knowledge Base",
        content: (
            <div className="space-y-3 text-sm text-muted-foreground">
                <p>
                    The <strong className="text-foreground">Knowledge Base</strong> is what gives your AI assistant
                    accurate, business-specific answers. Without it, the assistant can still respond using your
                    business profile — but it won&apos;t know the details of your services.
                </p>
                <ul className="space-y-2 list-none">
                    <li><span className="font-semibold text-foreground">Upload documents</span> — add text files, PDFs, or paste content directly. You can also provide a URL for the assistant to pull content from.</li>
                    <li><span className="font-semibold text-foreground">Chunking</span> — documents are split into smaller chunks and stored as vector embeddings. This allows semantic search at query time.</li>
                    <li><span className="font-semibold text-foreground">RAG search</span> — when a visitor asks a question, the assistant searches your KB for the most relevant chunks before generating a response. Only chunks above a relevance threshold are used.</li>
                    <li><span className="font-semibold text-foreground">No match found</span> — if the KB returns no relevant results, the assistant honestly says it doesn&apos;t have that detail and offers to schedule a consultation instead.</li>
                    <li><span className="font-semibold text-foreground">Delete documents</span> — removing a document also removes all its embedded chunks from the search index.</li>
                </ul>
                <p>
                    Best practice: upload your service descriptions, FAQs, pricing tiers, case studies, and any content
                    visitors commonly ask about.
                </p>
            </div>
        ),
    },
    {
        id: "widget-install",
        title: "Widget & Installation",
        content: (
            <div className="space-y-3 text-sm text-muted-foreground">
                <p>
                    The <strong className="text-foreground">Widget</strong> tab gives you the embed snippet to install
                    your AI assistant on your website.
                </p>
                <ul className="space-y-2 list-none">
                    <li><span className="font-semibold text-foreground">Embed snippet</span> — a single <code className="bg-muted px-1 rounded text-xs">&lt;script&gt;</code> tag. Paste it into your website&apos;s HTML before the closing <code className="bg-muted px-1 rounded text-xs">&lt;/body&gt;</code> tag.</li>
                    <li><span className="font-semibold text-foreground">Widget key</span> — the <code className="bg-muted px-1 rounded text-xs">data-widget-key</code> attribute in the snippet identifies your account. Never share this key publicly in an insecure way — treat it like a password.</li>
                    <li><span className="font-semibold text-foreground">Shadow DOM</span> — the widget renders inside a shadow DOM, meaning it is fully isolated from your site&apos;s styles. It won&apos;t break your existing layout.</li>
                    <li><span className="font-semibold text-foreground">Widget color &amp; logo</span> — customize these in Settings. Changes take effect immediately on next page load.</li>
                    <li><span className="font-semibold text-foreground">Enable / disable</span> — toggle the widget on or off from Settings. When disabled, the widget silently does not render on your site.</li>
                    <li><span className="font-semibold text-foreground">Session per page load</span> — each time a visitor opens a new tab or browser session, a fresh conversation session is created. This ensures each visit is tracked as a separate lead opportunity.</li>
                </ul>
            </div>
        ),
    },
    {
        id: "settings",
        title: "Settings",
        content: (
            <div className="space-y-3 text-sm text-muted-foreground">
                <p>
                    The <strong className="text-foreground">Settings</strong> tab controls everything about how your
                    AI assistant presents itself and behaves.
                </p>
                <ul className="space-y-2 list-none">
                    <li><span className="font-semibold text-foreground">Business profile</span> — your business name, description, and services list. These are injected directly into the AI&apos;s system prompt on every request.</li>
                    <li><span className="font-semibold text-foreground">Booking URL</span> — the link the assistant provides when a visitor wants to book. Defaults to the Kalibri discovery call link until you update it to your own scheduler.</li>
                    <li><span className="font-semibold text-foreground">Notification email</span> — where lead capture alerts are sent. Defaults to your account email if left blank.</li>
                    <li><span className="font-semibold text-foreground">Primary color</span> — the brand color used in the chat widget header and CTA buttons.</li>
                    <li><span className="font-semibold text-foreground">Logo</span> — shown in the widget header. Upload a PNG or SVG. Recommended: transparent background.</li>
                    <li><span className="font-semibold text-foreground">Business hours</span> — the AI uses this to determine whether a visitor is reaching out during or after hours, and adjusts its responses accordingly.</li>
                    <li><span className="font-semibold text-foreground">Widget enabled</span> — master on/off switch. Turning this off immediately stops the widget from rendering on any page it&apos;s installed on.</li>
                </ul>
            </div>
        ),
    },
    {
        id: "email-alerts",
        title: "Email Alerts & Notifications",
        content: (
            <div className="space-y-3 text-sm text-muted-foreground">
                <p>
                    You receive an email alert every time a visitor completes the contact collection flow —
                    meaning all three fields (name, phone, email) are captured in one session.
                </p>
                <ul className="space-y-2 list-none">
                    <li><span className="font-semibold text-foreground">Who gets the alert</span> — the <em>notification email</em> set in Settings. If not set, the alert goes to your account email.</li>
                    <li><span className="font-semibold text-foreground">What the alert contains</span> — visitor name, phone number, email, their inquiry description, and whether they requested a callback or booking link.</li>
                    <li><span className="font-semibold text-foreground">Timing</span> — the alert fires immediately after the assistant collects the third contact field and sends the booking link or confirms a callback.</li>
                    <li><span className="font-semibold text-foreground">Partial captures</span> — if a visitor only gives their name and then leaves, no email alert is sent. They will appear in your Leads tab but without an alert.</li>
                </ul>
                <p>
                    SMS alerts are not currently active. The notification email is the only active alert channel.
                </p>
            </div>
        ),
    },
    {
        id: "widget-key",
        title: "Widget Key & Security",
        content: (
            <div className="space-y-3 text-sm text-muted-foreground">
                <p>
                    Your <strong className="text-foreground">widget key</strong> is a unique identifier that links
                    the embedded chat widget on your website to your account.
                </p>
                <ul className="space-y-2 list-none">
                    <li><span className="font-semibold text-foreground">Where to find it</span> — visible in the Widget Install tab inside the embed snippet.</li>
                    <li><span className="font-semibold text-foreground">How it&apos;s used</span> — every message your widget sends includes the widget key. The backend uses it to load your business profile, KB, and settings.</li>
                    <li><span className="font-semibold text-foreground">Security note</span> — the widget key is embedded in your public website HTML, so it is technically visible to anyone who views your page source. This is expected and by design. The key only allows reading your public config and submitting chat messages — it cannot access your dashboard, leads, or account settings.</li>
                    <li><span className="font-semibold text-foreground">Do not share</span> — do not post your widget key in public repos, Slack channels, or support tickets. If you believe it has been misused, contact Kalibri Studios to rotate it.</li>
                </ul>
            </div>
        ),
    },
    {
        id: "sessions-vs-leads",
        title: "Sessions vs. Leads — What Counts as What",
        content: (
            <div className="space-y-3 text-sm text-muted-foreground">
                <p>
                    Understanding the difference between sessions and leads helps you interpret your dashboard metrics correctly.
                </p>
                <ul className="space-y-2 list-none">
                    <li>
                        <span className="font-semibold text-foreground">Session</span> — any visitor conversation. Created on the first message, ends when the visitor closes the tab. Every visit counts as a session, even if no contact info is given.
                    </li>
                    <li>
                        <span className="font-semibold text-foreground">Lead</span> — a session where at least a visitor name was captured. This is the threshold used in all lead counts on the dashboard.
                    </li>
                    <li>
                        <span className="font-semibold text-foreground">Partial contact</span> — name was captured but phone or email was not. Still a lead. Appears in the Leads tab and counts toward conversion rate.
                    </li>
                    <li>
                        <span className="font-semibold text-foreground">Contact captured</span> — all three fields (name, phone, email) were collected. An email alert was sent.
                    </li>
                    <li>
                        <span className="font-semibold text-foreground">Abandoned</span> — the visitor left without sharing any contact info.
                    </li>
                    <li>
                        <span className="font-semibold text-foreground">Conversion rate</span> — leads divided by total sessions, expressed as a percentage. A healthy rate depends on your traffic quality, but 10–30% is a reasonable benchmark for an engaged audience.
                    </li>
                </ul>
            </div>
        ),
    },
];

function AccordionItem({ topic }: { topic: Topic }) {
    const [open, setOpen] = useState(false);

    return (
        <div className="rounded-xl border bg-white shadow-sm overflow-hidden">
            <button
                onClick={() => setOpen((v) => !v)}
                className="flex w-full items-center justify-between px-5 py-4 text-left hover:bg-muted/30 transition-colors"
            >
                <span className="text-sm font-semibold text-foreground">{topic.title}</span>
                {open ? (
                    <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0" />
                ) : (
                    <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                )}
            </button>
            {open && (
                <div className="border-t px-5 py-4 bg-muted/10">
                    {topic.content}
                </div>
            )}
        </div>
    );
}

export default function HelpPage() {
    return (
        <div className="space-y-6">
            <div className="rounded-xl bg-primary px-6 py-5 text-white">
                <p className="text-xs font-semibold tracking-widest text-white/60 uppercase mb-1">
                    Documentation
                </p>
                <h1 className="text-2xl font-bold tracking-tight">Help & How It Works</h1>
                <p className="mt-1 text-sm text-white/70">
                    Click any topic to expand it. Everything you need to understand and operate your AI assistant.
                </p>
            </div>

            <div className="space-y-2">
                {topics.map((topic) => (
                    <AccordionItem key={topic.id} topic={topic} />
                ))}
            </div>
        </div>
    );
}
