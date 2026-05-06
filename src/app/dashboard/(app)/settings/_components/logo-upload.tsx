"use client";

import { useRef, useState, useTransition } from "react";
import { ImagePlus } from "lucide-react";

type Props = {
    currentLogoUrl: string | null;
    action: (formData: FormData) => Promise<void>;
    disabled?: boolean;
};

export function LogoUpload({ currentLogoUrl, action, disabled }: Props) {
    const [preview, setPreview] = useState<string | null>(currentLogoUrl);
    const [isPending, startTransition] = useTransition();
    const [error, setError] = useState<string | null>(null);
    const inputRef = useRef<HTMLInputElement>(null);

    function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        if (!file) return;

        if (file.size > 2 * 1024 * 1024) {
            setError("File must be under 2 MB.");
            return;
        }

        setError(null);
        setPreview(URL.createObjectURL(file));

        startTransition(async () => {
            const fd = new FormData();
            fd.append("logo", file);
            try {
                await action(fd);
            } catch {
                setError("Upload failed — please try again.");
            }
        });
    }

    return (
        <div className="flex items-center gap-4">
            <button
                type="button"
                onClick={() => inputRef.current?.click()}
                disabled={disabled || isPending}
                className="relative h-16 w-16 shrink-0 rounded-full border-2 border-dashed border-border bg-muted overflow-hidden flex items-center justify-center hover:border-primary transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                title="Upload logo"
            >
                {preview ? (
                    <img src={preview} alt="Logo" className="h-full w-full object-contain" />
                ) : (
                    <ImagePlus className="h-5 w-5 text-muted-foreground" />
                )}
                {isPending && (
                    <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
                        <div className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    </div>
                )}
            </button>

            <div className="space-y-0.5">
                <button
                    type="button"
                    onClick={() => inputRef.current?.click()}
                    disabled={disabled || isPending}
                    className="text-sm font-medium text-primary hover:underline disabled:opacity-50 disabled:cursor-not-allowed"
                >
                    {isPending ? "Uploading…" : preview ? "Change logo" : "Upload logo"}
                </button>
                <p className="text-xs text-muted-foreground">
                    PNG, JPG, or SVG · Max 2 MB · Shown in the chat bubble
                </p>
                {error && <p className="text-xs text-destructive">{error}</p>}
                <input
                    ref={inputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/svg+xml,image/webp"
                    className="hidden"
                    onChange={handleChange}
                />
            </div>
        </div>
    );
}