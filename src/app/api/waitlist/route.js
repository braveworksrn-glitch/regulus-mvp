import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { clientIp, rateLimit, sameOrigin } from "@/lib/guard";

export const runtime = "nodejs";

export async function POST(req) {
  if (!sameOrigin(req)) {
    return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });
  }

  const ip = clientIp(req);
  const limited = rateLimit(`waitlist:${ip}`, { limit: 5, windowMs: 60 * 60 * 1000 });
  if (!limited.ok) {
    return NextResponse.json(
      { ok: false, error: "Too many attempts. Please try again later." },
      { status: 429, headers: { "Retry-After": String(limited.retryAfter) } }
    );
  }

  try {
    const body = await req.json();
    const e = String(body?.email || "").trim().toLowerCase();

    // Basic email sanity check
    if (!e || e.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) {
      return NextResponse.json({ ok: false, error: "Invalid email" }, { status: 400 });
    }

    // `source` is a short label chosen by our own UI; never store free text.
    const source = /^[a-z0-9_-]{1,32}$/i.test(String(body?.source || "")) ? String(body.source) : "ui";

    // Build admin client with SERVICE ROLE (server-only)
    const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) {
      console.error("waitlist: Supabase env missing");
      return NextResponse.json(
        { ok: false, error: "The waitlist is unavailable right now. Please try again later." },
        { status: 503 }
      );
    }
    const admin = createClient(url, key, { auth: { persistSession: false } });

    const ua = (req.headers.get("user-agent") || "").slice(0, 300);

    // Upsert by unique email
    const { error } = await admin
      .from("waitlist")
      .upsert({ email: e, source, user_agent: ua, ip, meta: {} }, { onConflict: "email" });

    if (error) {
      console.error("waitlist: database error:", error.message);
      return NextResponse.json(
        { ok: false, error: "We couldn't save your email. Please try again." },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("waitlist POST error:", err);
    return NextResponse.json({ ok: false, error: "Unexpected error" }, { status: 500 });
  }
}
