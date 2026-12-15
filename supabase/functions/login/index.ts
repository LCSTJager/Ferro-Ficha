// Edge Function "login": entrar com e-mail OU @usuário + senha.
// O e-mail nunca sai daqui: a função resolve o @, faz o login e devolve só a sessão.
import { createClient } from "npm:@supabase/supabase-js@2";

const URL_ = Deno.env.get("SUPABASE_URL")!;
const admin = createClient(URL_, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const anon = createClient(URL_, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const out = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return out({ error: "método" }, 405);
  const { identifier, password } = await req.json().catch(() => ({}));
  if (typeof identifier !== "string" || typeof password !== "string" || !identifier.trim() || !password) return out({ error: "invalid" }, 400);
  let email = identifier.trim();
  if (!email.includes("@") || email.startsWith("@")) {
    const uname = email.replace(/^@/, "").toLowerCase();
    const { data: p } = await admin.from("profiles").select("user_id").eq("username", uname).maybeSingle();
    const { data: u } = p ? await admin.auth.admin.getUserById(p.user_id) : { data: null };
    email = u?.user?.email || "";
  }
  if (!email) return out({ error: "invalid" }, 401); // mesma resposta de senha errada: não revela quem existe
  const { data, error } = await anon.auth.signInWithPassword({ email, password });
  if (error || !data.session) return out({ error: error?.message === "Email not confirmed" ? "unconfirmed" : "invalid" }, 401);
  return out({ access_token: data.session.access_token, refresh_token: data.session.refresh_token });
});
