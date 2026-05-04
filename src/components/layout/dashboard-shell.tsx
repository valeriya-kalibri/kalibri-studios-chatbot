import React from "react";

type DashboardShellProps = {
    children: React.ReactNode;
};

export function DashboardShell({ children }: DashboardShellProps) {
    return (
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
            <section className="rounded-lg border bg-background p-4">{children}</section>
        </main>
    );
}