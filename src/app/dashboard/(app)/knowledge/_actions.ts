"use server";

import { redirect } from "next/navigation";
import OpenAI from "openai";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const STORAGE_BUCKET = "kalibri-studios-chatbot-kb";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function chunkText(text: string, maxChars = 1500): string[] {
    const paragraphs = text.split(/\n\n+/).map((p) => p.trim()).filter(Boolean);
    const chunks: string[] = [];
    let current = "";
    for (const para of paragraphs) {
        if (current && current.length + para.length + 2 > maxChars) {
            chunks.push(current);
            current = para;
        } else {
            current = current ? `${current}\n\n${para}` : para;
        }
    }
    if (current) chunks.push(current);
    return chunks.length ? chunks : [text.trim()].filter(Boolean);
}

function stripHtml(html: string): string {
    return html
        .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, " ")
        .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, " ")
        .replace(/<[^>]+>/g, " ")
        .replace(/&nbsp;/g, " ")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/\s{2,}/g, " ")
        .trim();
}

function extractHtmlTitle(html: string): string | null {
    const m = html.match(/<title[^>]*>([^<]{1,200})<\/title>/i);
    return m ? m[1].trim() : null;
}

function filenameToTitle(name: string): string {
    return name
        .replace(/\.[^.]+$/, "")
        .replace(/[-_]+/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .replace(/\b\w/g, (c) => c.toUpperCase());
}

async function ensureKnowledgeBase(
    adminDb: ReturnType<typeof createAdminClient>,
    clientId: string,
): Promise<void> {
    const { data: existing } = await adminDb
        .from("knowledge_bases")
        .select("id")
        .eq("client_id", clientId)
        .maybeSingle();
    if (existing) return;

    const { error } = await adminDb
        .from("knowledge_bases")
        .insert({ client_id: clientId });
    if (error) console.error("[kb] knowledge_bases insert failed:", error);
}

async function embedAndStore(
    adminDb: ReturnType<typeof createAdminClient>,
    docId: string,
    clientId: string,
    textContent: string,
) {
    const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    const chunks = chunkText(textContent);

    const rows = [];
    for (const [i, chunk] of chunks.entries()) {
        const embRes = await openai.embeddings.create({
            model: "text-embedding-3-small",
            input: chunk,
        });
        rows.push({
            document_id: docId,
            client_id: clientId,
            content: chunk,
            embedding: embRes.data[0].embedding,
            chunk_index: i,
        });
    }

    await adminDb.from("knowledge_chunks").insert(rows);
    await adminDb.from("knowledge_documents").update({ status: "ready" }).eq("id", docId);
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

function toFolderSlug(businessName: string, fallback: string): string {
    const slug = businessName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 50);
    return slug || fallback;
}

export async function uploadDocument(formData: FormData) {
    const supabase = await createClient();
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) redirect("/");

    const sourceType = String(formData.get("source_type") ?? "pdf") as "url" | "pdf";
    const title = String(formData.get("title") ?? "").trim();

    const adminDb = createAdminClient();
    await ensureKnowledgeBase(adminDb, auth.user.id);

    // ---- PDF ---------------------------------------------------------------
    if (sourceType === "pdf") {
        const file = formData.get("file") as File | null;
        if (!file || file.size === 0) redirect("/dashboard/knowledge?error=no_file");

        const buffer = Buffer.from(await file.arrayBuffer());

        const resolvedTitle = title || filenameToTitle(file.name);

        // Resolve company folder from business_name, fall back to user ID
        const { data: profile } = await adminDb
            .from("profiles")
            .select("business_name")
            .eq("id", auth.user.id)
            .maybeSingle();
        const folder = toFolderSlug(profile?.business_name ?? "", auth.user.id);

        // Sanitized original filename → same file always upserts in Storage
        const safeFilename = file.name.toLowerCase().replace(/[^a-z0-9._-]/g, "_");
        const storageKey = `${folder}/${safeFilename}`;
        const { error: storageError } = await adminDb.storage
            .from(STORAGE_BUCKET)
            .upload(storageKey, buffer, { contentType: "application/pdf", upsert: true });
        if (storageError) {
            console.error("[kb] storage upload failed:", storageError);
            redirect("/dashboard/knowledge?error=upload_failed");
        }

        // Upsert: find existing doc by title to avoid duplicates
        const { data: existingDoc } = await adminDb
            .from("knowledge_documents")
            .select("id")
            .eq("client_id", auth.user.id)
            .eq("title", resolvedTitle)
            .eq("source_type", "pdf")
            .maybeSingle();

        let docId: string;
        if (existingDoc) {
            await adminDb.from("knowledge_chunks").delete().eq("document_id", existingDoc.id);
            await adminDb
                .from("knowledge_documents")
                .update({ source_uri: storageKey, raw_text: "", status: "processing" })
                .eq("id", existingDoc.id);
            docId = existingDoc.id;
        } else {
            const { data: doc, error: docError } = await adminDb
                .from("knowledge_documents")
                .insert({
                    client_id: auth.user.id,
                    title: resolvedTitle,
                    source_type: "pdf",
                    source_uri: storageKey,
                    raw_text: "",
                    status: "processing",
                })
                .select("id")
                .single();
            if (docError || !doc) {
                console.error("[kb] knowledge_documents insert failed:", docError);
                redirect("/dashboard/knowledge?error=embed_failed");
            }
            docId = doc.id;
        }

        // Extract text from PDF
        let pdfText = "";
        try {
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const pdfParse = require("pdf-parse") as (buf: Buffer) => Promise<{ text: string }>;
            const result = await pdfParse(buffer);
            pdfText = result.text;
        } catch (err) {
            console.error("[kb] pdf-parse failed:", err);
            await adminDb.from("knowledge_documents").update({ status: "error" }).eq("id", docId);
            redirect("/dashboard/knowledge?error=embed_failed");
        }

        if (!pdfText.trim()) {
            await adminDb.from("knowledge_documents").update({ status: "error" }).eq("id", docId);
            redirect("/dashboard/knowledge?error=no_content");
        }

        await adminDb
            .from("knowledge_documents")
            .update({ raw_text: pdfText })
            .eq("id", docId);

        try {
            await embedAndStore(adminDb, docId, auth.user.id, pdfText);
        } catch (err) {
            console.error("[kb] embedding failed:", err);
            await adminDb.from("knowledge_documents").update({ status: "error" }).eq("id", docId);
            redirect("/dashboard/knowledge?error=embed_failed");
        }

        redirect("/dashboard/knowledge?uploaded=1");
    }

    // ---- URL ---------------------------------------------------------------
    let textContent = "";
    let sourceUri: string | null = null;
    let resolvedUrlTitle = title;

    sourceUri = String(formData.get("url") ?? "").trim();
    try {
        const res = await fetch(sourceUri, {
            headers: { "User-Agent": "Mozilla/5.0 (compatible; KalibriBot/1.0)" },
            signal: AbortSignal.timeout(10_000),
        });
        const rawHtml = await res.text();
        if (!resolvedUrlTitle) {
            resolvedUrlTitle = extractHtmlTitle(rawHtml) || new URL(sourceUri).hostname;
        }
        textContent = stripHtml(rawHtml);
    } catch (err) {
        console.error("[kb] URL fetch failed:", err);
        redirect("/dashboard/knowledge?error=fetch_failed");
    }

    if (!resolvedUrlTitle) resolvedUrlTitle = "Untitled Document";
    if (!textContent) redirect("/dashboard/knowledge?error=no_content");

    // Upsert by title + source_type
    const { data: existingUrlDoc } = await adminDb
        .from("knowledge_documents")
        .select("id")
        .eq("client_id", auth.user.id)
        .eq("title", resolvedUrlTitle)
        .eq("source_type", "url")
        .maybeSingle();

    let urlDocId: string;
    if (existingUrlDoc) {
        await adminDb.from("knowledge_chunks").delete().eq("document_id", existingUrlDoc.id);
        await adminDb
            .from("knowledge_documents")
            .update({ source_uri: sourceUri, raw_text: textContent, status: "processing" })
            .eq("id", existingUrlDoc.id);
        urlDocId = existingUrlDoc.id;
    } else {
        const { data: doc, error: docError } = await adminDb
            .from("knowledge_documents")
            .insert({
                client_id: auth.user.id,
                title: resolvedUrlTitle,
                source_type: "url",
                source_uri: sourceUri,
                raw_text: textContent,
                status: "processing",
            })
            .select("id")
            .single();
        if (docError || !doc) {
            console.error("[kb] knowledge_documents insert failed:", docError);
            throw new Error("Failed to create document record");
        }
        urlDocId = doc.id;
    }

    try {
        await embedAndStore(adminDb, urlDocId, auth.user.id, textContent);
    } catch (err) {
        console.error("[kb] embedding failed:", err);
        await adminDb.from("knowledge_documents").update({ status: "error" }).eq("id", urlDocId);
        redirect("/dashboard/knowledge?error=embed_failed");
    }

    redirect("/dashboard/knowledge?uploaded=1");
}

export async function deleteDocument(formData: FormData) {
    const supabase = await createClient();
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) redirect("/");

    const docId = String(formData.get("document_id") ?? "").trim();
    if (!docId) return;

    const adminDb = createAdminClient();
    const { data: doc } = await adminDb
        .from("knowledge_documents")
        .select("id, source_type, source_uri")
        .eq("id", docId)
        .eq("client_id", auth.user.id)
        .maybeSingle();
    if (!doc) return;

    if (doc.source_type === "pdf" && doc.source_uri) {
        await adminDb.storage.from(STORAGE_BUCKET).remove([doc.source_uri]);
    }

    await adminDb.from("knowledge_documents").delete().eq("id", docId);
    redirect("/dashboard/knowledge");
}
