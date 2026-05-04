import { redirect } from "next/navigation";
import { BookOpen } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { Button } from "@/components/ui/button";
import { deleteDocument } from "./_actions";
import { UploadForm } from "./_components/upload-form";

type Doc = {
    id: string;
    title: string | null;
    source_type: string;
    status: string;
    created_at: string;
};

const STATUS_STYLES: Record<string, string> = {
    ready:      "bg-green-100 text-green-700",
    processing: "bg-blue-100 text-blue-700",
    pending:    "bg-yellow-100 text-yellow-700",
    error:      "bg-red-100 text-red-700",
};

function StatusBadge({ status }: { status: string }) {
    return (
        <span
            className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[status] ?? "bg-gray-100 text-gray-600"}`}
        >
            {status}
        </span>
    );
}

function SectionHeader({ step, title, subtitle }: { step: number; title: string; subtitle?: string }) {
    return (
        <div className="flex items-start gap-3 mb-5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-white text-sm font-bold mt-0.5">
                {step}
            </div>
            <div>
                <h2 className="text-sm font-bold tracking-widest text-foreground uppercase">{title}</h2>
                {subtitle && <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>}
            </div>
        </div>
    );
}

export default async function KnowledgePage({
    searchParams,
}: {
    searchParams: Promise<{ uploaded?: string; error?: string }>;
}) {
    const supabase = await createClient();
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) redirect("/");

    const { uploaded, error } = await searchParams;

    const adminDb = createAdminClient();
    const { data: documents } = await adminDb
        .from("knowledge_documents")
        .select("id,title,source_type,status,created_at")
        .eq("client_id", auth.user.id)
        .order("created_at", { ascending: false });

    const docs: Doc[] = documents ?? [];

    const ERROR_MESSAGES: Record<string, string> = {
        fetch_failed:   "Could not fetch that URL. Check it's publicly accessible and try again.",
        embed_failed:   "Document saved but embedding failed. Please delete it and try again.",
        no_content:     "No content was found. Make sure your text or PDF isn't empty.",
        no_file:        "No file was received. Please select a PDF and try again.",
        upload_failed:  "File upload to storage failed. Please try again.",
    };

    return (
        <div className="space-y-5">
            {/* Banner */}
            <div className="rounded-xl bg-primary px-6 py-5 text-white flex items-center justify-between">
                <div>
                    <p className="text-xs font-semibold tracking-widest text-white/60 uppercase mb-1">
                        Knowledge Base
                    </p>
                    <h1 className="text-2xl font-bold tracking-tight">Your Documents</h1>
                    <p className="mt-1 text-sm text-white/70">
                        Your chatbot answers questions from this content — add anything you want it to know.
                    </p>
                </div>
                <div className="hidden sm:flex h-12 w-12 items-center justify-center rounded-xl bg-white/10">
                    <BookOpen className="h-6 w-6 text-white" />
                </div>
            </div>

            {/* Feedback banners */}
            {uploaded === "1" && (
                <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
                    Document uploaded and embedded — your chatbot can now answer from it.
                </div>
            )}
            {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                    {ERROR_MESSAGES[error] ?? "Something went wrong. Please try again."}
                </div>
            )}

            {/* Document list */}
            <div className="rounded-xl border bg-indigo-50 p-5">
                <SectionHeader
                    step={1}
                    title="Uploaded documents"
                    subtitle={
                        docs.length === 0
                            ? "Nothing yet — add your first document below."
                            : `${docs.length} document${docs.length !== 1 ? "s" : ""} in your knowledge base.`
                    }
                />

                {docs.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                        Your chatbot has no knowledge yet. Upload your first document below.
                    </p>
                ) : (
                    <div className="space-y-2">
                        {docs.map((doc) => (
                            <div
                                key={doc.id}
                                className="flex items-center gap-3 rounded-lg border bg-white px-4 py-3"
                            >
                                <div className="min-w-0 flex-1">
                                    <p className="text-sm font-medium text-foreground truncate">
                                        {doc.title || "Untitled"}
                                    </p>
                                    <div className="flex items-center gap-2 mt-1">
                                        <span className="text-xs text-muted-foreground uppercase">
                                            {doc.source_type === "url" ? "URL" : "PDF"}
                                        </span>
                                        <span className="text-xs text-muted-foreground">·</span>
                                        <StatusBadge status={doc.status} />
                                        <span className="text-xs text-muted-foreground">·</span>
                                        <span className="text-xs text-muted-foreground">
                                            {new Date(doc.created_at).toLocaleDateString()}
                                        </span>
                                    </div>
                                </div>
                                <form action={deleteDocument}>
                                    <input type="hidden" name="document_id" value={doc.id} />
                                    <Button
                                        type="submit"
                                        variant="ghost"
                                        size="sm"
                                        className="text-destructive hover:text-destructive hover:bg-destructive/10 shrink-0"
                                    >
                                        Delete
                                    </Button>
                                </form>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* Upload form */}
            <div className="rounded-xl border bg-indigo-50 p-5">
                <SectionHeader
                    step={2}
                    title="Add a document"
                    subtitle="Upload a PDF or point to a URL — we'll extract and embed it automatically."
                />
                <UploadForm />
            </div>
        </div>
    );
}