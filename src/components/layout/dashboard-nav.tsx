"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";

function isActive(pathname: string, href: string) {
    if (href === "/dashboard") return pathname === "/dashboard";

    if (href === "/dashboard/chat") {
        return pathname === "/dashboard/chat" || pathname.startsWith("/dashboard/chat/");
    }

    return pathname === href || pathname.startsWith(href + "/");
}

type DashboardNavProps = {
    isAdmin?: boolean;
};

export function DashboardNav({ isAdmin = false }: DashboardNavProps) {
    const pathname = usePathname();

    const items = [
        { href: "/dashboard", label: "Dashboard" },
        { href: "/dashboard/chat", label: "Chat Logs" },
        { href: "/dashboard/analytics", label: "Analytics" },
        { href: "/dashboard/leads", label: "Leads" },
        { href: "/dashboard/widget-install", label: "Widget" },
        { href: "/dashboard/knowledge", label: "Knowledge" },
        { href: "/dashboard/settings", label: "Settings" },
        { href: "/dashboard/help", label: "Help" },
    ];

    return (
        <div className="flex flex-row items-center gap-1">
            {items.map((item) => {
                const active = isActive(pathname, item.href);
                return (
                    <Button key={item.href} asChild variant={active ? "default" : "outline"}>
                        <Link href={item.href}>{item.label}</Link>
                    </Button>
                );
            })}

            {isAdmin ? (
                <Button asChild variant={isActive(pathname, "/admin") ? "default" : "outline"}>
                    <Link href="/admin">Admin</Link>
                </Button>
            ) : null}
        </div>
    );
}