import { NextResponse } from "next/server";
import { Resend } from "resend";
import { createClient } from "@supabase/supabase-js";

export async function POST(req: Request) {
    const resend = new Resend(process.env.RESEND_API_KEY!);
    const supabaseAdmin = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    try {
        const { email, password } = await req.json();

        if (!email || !password) {
            return NextResponse.json({ error: "Missing fields." }, { status: 400 });
        }

        // Create the user without auto-confirming the email
        const { error: createError } = await supabaseAdmin.auth.admin.createUser({
            email,
            password,
            email_confirm: false,
        });

        if (createError) {
            const msg = createError.message.toLowerCase();
            if (msg.includes("already") || msg.includes("exists")) {
                return NextResponse.json(
                    { error: "An account with this email already exists." },
                    { status: 409 }
                );
            }
            return NextResponse.json({ error: createError.message }, { status: 500 });
        }

        // Generate a confirmation link without Supabase sending its own email
        const { data: linkData, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
            type: "signup",
            email,
            password,
            options: {
                redirectTo: `${process.env.NEXT_PUBLIC_APP_URL}/auth/callback`,
            },
        });

        if (linkError || !linkData?.properties?.action_link) {
            return NextResponse.json({ error: "Failed to generate confirmation link." }, { status: 500 });
        }

        await resend.emails.send({
            from: process.env.EMAIL_FROM!,
            to: email,
            subject: "Confirm your Kalibri Studios account",
            html: `
                <div style="font-family: Arial; max-width: 500px;">
                    <h2>Confirm your account</h2>
                    <p>Thanks for signing up. Click below to confirm your email address and get started.</p>
                    <p>
                        <a href="${linkData.properties.action_link}" style="background:#000;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none;">
                            Confirm Email
                        </a>
                    </p>
                    <p>If you didn't sign up for Kalibri Studios, you can ignore this email.</p>
                    <p>— Kalibri Studios</p>
                </div>
            `,
        });

        return NextResponse.json({ ok: true });
    } catch (e: any) {
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}