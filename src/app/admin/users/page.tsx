import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Users } from "lucide-react";

type UserRow = {
    id: string;
    full_name: string | null;
    business_name: string | null;
    account_status: string | null;
    onboarding_completed: boolean;
};

function AccountStatusBadge({ status }: { status: string | null }) {
    if (status === "cancelled") {
        return (
            <span className="inline-flex items-center rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-600">
                Cancelled
            </span>
        );
    }
    return (
        <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
            Active
        </span>
    );
}

function OnboardingBadge({ done }: { done: boolean }) {
    if (done) {
        return (
            <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                Onboarded
            </span>
        );
    }
    return (
        <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700">
            Incomplete
        </span>
    );
}

export default async function AdminUsersPage() {
    const supabase = await createClient();

    const { data: profiles, error: profilesError } = await supabase
        .from("profiles")
        .select("id,full_name,business_name,account_status,onboarding_completed")
        .order("full_name", { ascending: true });

    if (profilesError) {
        return (
            <div className="space-y-3">
                <h1 className="text-xl font-semibold text-primary">Users</h1>
                <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
                    Failed to load profiles: {profilesError.message}
                </div>
            </div>
        );
    }

    const rows: UserRow[] = (profiles ?? []) as UserRow[];

    return (
        <div className="space-y-5">
            {/* Banner */}
            <div className="rounded-xl bg-primary px-6 py-5 text-white flex items-center justify-between">
                <div>
                    <p className="text-xs font-semibold tracking-widest text-white/60 uppercase mb-1">
                        Admin
                    </p>
                    <h1 className="text-2xl font-bold tracking-tight">Users</h1>
                    <p className="mt-1 text-sm text-white/70">
                        All client accounts and their onboarding status.
                    </p>
                </div>
                <div className="hidden sm:flex h-12 w-12 items-center justify-center rounded-xl bg-white/10">
                    <Users className="h-6 w-6 text-white" />
                </div>
            </div>

            {rows.length === 0 ? (
                <div className="rounded-xl border border-dashed bg-muted/20 px-6 py-10 text-center space-y-2">
                    <Users className="mx-auto h-8 w-8 text-muted-foreground/40" />
                    <p className="text-sm font-medium text-muted-foreground">No users found.</p>
                </div>
            ) : (
                <div className="rounded-xl border bg-white shadow-sm overflow-hidden">
                    <div className="flex items-center px-5 py-3 border-b bg-muted/30">
                        <span className="text-sm font-bold text-foreground">All users</span>
                        <span className="ml-2 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
                            {rows.length}
                        </span>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="border-b bg-muted/20 text-xs font-semibold uppercase tracking-wider text-muted-foreground [&>th]:px-5 [&>th]:py-3 [&>th]:text-left">
                                    <th>Name</th>
                                    <th>Business</th>
                                    <th>Account</th>
                                    <th>Onboarding</th>
                                    <th className="w-[1%]"></th>
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {rows.map((u) => (
                                    <tr
                                        key={u.id}
                                        className="hover:bg-muted/30 transition-colors align-middle [&>td]:px-5 [&>td]:py-3"
                                    >
                                        <td className="whitespace-nowrap font-medium text-foreground">
                                            {u.full_name ?? <span className="text-muted-foreground">—</span>}
                                        </td>
                                        <td className="max-w-[240px] truncate text-muted-foreground">
                                            {u.business_name ?? <span className="text-muted-foreground/60">—</span>}
                                        </td>
                                        <td className="whitespace-nowrap">
                                            <AccountStatusBadge status={u.account_status} />
                                        </td>
                                        <td className="whitespace-nowrap">
                                            <OnboardingBadge done={u.onboarding_completed} />
                                        </td>
                                        <td className="text-right">
                                            <Link
                                                href={`/admin/users/${u.id}`}
                                                className="rounded-lg border border-primary/30 bg-primary/5 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary hover:text-white transition-colors"
                                            >
                                                View
                                            </Link>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </div>
    );
}
