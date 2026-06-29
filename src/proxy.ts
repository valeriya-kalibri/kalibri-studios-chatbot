import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

export async function proxy(request: NextRequest) {
    let response = NextResponse.next({
        request: { headers: request.headers },
    });

    const supabase = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
        {
            cookies: {
                getAll() {
                    return request.cookies.getAll();
                },
                setAll(cookiesToSet) {
                    cookiesToSet.forEach(({ name, value, options }) => {
                        response.cookies.set(name, value, options);
                    });
                },
            },
        }
    );

    const { error } = await supabase.auth.getUser();

    if (error?.code === "refresh_token_not_found") {
        const loginUrl = new URL("/auth/login", request.url);
        const redirect = NextResponse.redirect(loginUrl);
        // Clear stale auth cookies
        request.cookies.getAll().forEach(({ name }) => {
            if (name.startsWith("sb-")) redirect.cookies.delete(name);
        });
        return redirect;
    }

    return response;
}

export const config = {
    matcher: ["/dashboard/:path*"],
};


