import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(req: Request) {
    const supabase = await createClient();
    const url = new URL(req.url);

    const code = url.searchParams.get("code");
    const token_hash = url.searchParams.get("token_hash");
    const type = url.searchParams.get("type");

    // PKCE flow (code exchange) — used by most Supabase auth redirects
    if (code) {
        await supabase.auth.exchangeCodeForSession(code);
    }
    // OTP / token_hash flow — used by generateLink confirmation emails
    else if (token_hash && type) {
        await supabase.auth.verifyOtp({ token_hash, type: type as any });
    }

    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) {
        return NextResponse.redirect(new URL("/", req.url));
    }

    const { data: profile } = await supabase
        .from("profiles")
        .select("onboarding_completed")
        .eq("id", auth.user.id)
        .maybeSingle();

    const dest =
        profile?.onboarding_completed === true ? "/dashboard" : "/dashboard/onboarding";

    return NextResponse.redirect(new URL(dest, req.url));
}
