import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { DEMO_COOKIE } from "@/lib/demo-cookie";
import { readEnv } from "@/lib/env";

/** Keeps the login session fresh. In demo mode, gives each browser its own data. */
export async function proxy(request: NextRequest) {
  const env = readEnv();
  if (!env) {
    if (request.cookies.has(DEMO_COOKIE)) return NextResponse.next();
    const id = crypto.randomUUID();
    request.cookies.set(DEMO_COOKIE, id);
    const response = NextResponse.next({ request });
    response.cookies.set(DEMO_COOKIE, id, {
      httpOnly: true, sameSite: "lax", secure: request.nextUrl.protocol === "https:", path: "/",
    });
    return response;
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list, headers) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers).forEach(([name, value]) => response.headers.set(name, value));
      },
    },
  });
  await supabase.auth.getClaims();
  return response;
}

export const config = { matcher: ["/((?!_next/|.*\\.(?:png|svg|ico|js)$).*)"] };
