"use client";

import { useRouter } from "next/navigation";

type Client = { id: string; business_name: string | null };

export function ClientFilter({
    clients,
    selected,
}: {
    clients: Client[];
    selected: string | null;
}) {
    const router = useRouter();

    return (
        <select
            value={selected ?? ""}
            onChange={(e) => {
                const val = e.target.value;
                router.push(val ? `/admin/monitoring?client=${val}` : "/admin/monitoring");
            }}
            className="h-9 rounded-lg border bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 min-w-[200px]"
        >
            <option value="">All clients</option>
            {clients.map((c) => (
                <option key={c.id} value={c.id}>
                    {c.business_name ?? c.id}
                </option>
            ))}
        </select>
    );
}
