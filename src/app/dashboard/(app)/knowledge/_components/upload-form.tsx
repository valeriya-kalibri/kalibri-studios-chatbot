"use client";

import { useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { uploadDocument } from "../_actions";
import { Button } from "@/components/ui/button";

type Tab = "pdf" | "url";

const inputClass =
    "h-9 w-full rounded-lg border bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30";

function FieldLabel({ children }: { children: React.ReactNode }) {
    return (
        <label className="text-xs font-semibold text-primary uppercase tracking-wider">
            {children}
        </label>
    );
}

function SubmitButton() {
    const { pending } = useFormStatus();
    return (
        <Button type="submit" disabled={pending}>
            {pending ? "Uploading…" : "Upload document"}
        </Button>
    );
}

function filenameToTitle(name: string): string {
    return name
        .replace(/\.[^.]+$/, "")       // strip extension
        .replace(/[-_]+/g, " ")        // hyphens/underscores → spaces
        .replace(/\s+/g, " ")
        .trim()
        .replace(/\b\w/g, (c) => c.toUpperCase()); // title case
}

const TABS: { id: Tab; label: string }[] = [
    { id: "pdf", label: "PDF" },
    { id: "url", label: "URL" },
];

export function UploadForm() {
    const [tab, setTab] = useState<Tab>("pdf");
    const titleRef = useRef<HTMLInputElement>(null);

    function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        if (file && titleRef.current && !titleRef.current.value.trim()) {
            titleRef.current.value = filenameToTitle(file.name);
        }
    }

    function handleTabChange(id: Tab) {
        setTab(id);
        // Clear auto-filled title when switching tabs so it doesn't carry over
        if (titleRef.current) titleRef.current.value = "";
    }

    return (
        <form action={uploadDocument} className="space-y-4">
            <input type="hidden" name="source_type" value={tab} />

            {/* Tab switcher */}
            <div className="space-y-1.5">
                <FieldLabel>Content type</FieldLabel>
                <div className="flex rounded-lg border bg-white p-1 gap-1 w-fit">
                    {TABS.map(({ id, label }) => (
                        <button
                            key={id}
                            type="button"
                            onClick={() => handleTabChange(id)}
                            className={`rounded-md px-4 py-1.5 text-sm font-medium transition-colors ${
                                tab === id
                                    ? "bg-primary text-white"
                                    : "text-muted-foreground hover:text-foreground"
                            }`}
                        >
                            {label}
                        </button>
                    ))}
                </div>
            </div>

            {/* PDF */}
            {tab === "pdf" && (
                <div className="space-y-1.5">
                    <FieldLabel>File</FieldLabel>
                    <input
                        name="file"
                        type="file"
                        accept=".pdf,application/pdf"
                        required
                        onChange={handleFileChange}
                        className="w-full rounded-lg border bg-white px-3 py-2 text-sm text-muted-foreground file:mr-3 file:rounded-md file:border-0 file:bg-primary file:px-3 file:py-1 file:text-xs file:font-semibold file:text-white hover:file:opacity-90 focus:outline-none focus:ring-2 focus:ring-primary/30"
                    />
                    <p className="text-xs text-muted-foreground">
                        PDF only · Max 10 MB · Text is extracted automatically — scanned image PDFs won&apos;t work.
                    </p>
                </div>
            )}

            {/* URL */}
            {tab === "url" && (
                <div className="space-y-1.5">
                    <FieldLabel>Page URL</FieldLabel>
                    <input
                        name="url"
                        type="url"
                        required
                        placeholder="https://yourbusiness.com/services"
                        className={inputClass}
                    />
                    <p className="text-xs text-muted-foreground">
                        Best for simple text pages (services, about, FAQs). Heavy JavaScript sites or paywalled pages may not extract cleanly.
                    </p>
                </div>
            )}

            {/* Title — shown after content so auto-fill is visible */}
            <div className="space-y-1.5">
                <FieldLabel>Document title</FieldLabel>
                <input
                    ref={titleRef}
                    name="title"
                    placeholder={
                        tab === "pdf"
                            ? "Auto-filled from filename — edit if needed"
                            : "Auto-detected from page — edit if needed"
                    }
                    className={inputClass}
                />
                <p className="text-xs text-muted-foreground">
                    Optional — detected automatically if left blank.
                </p>
            </div>

            <SubmitButton />
        </form>
    );
}
