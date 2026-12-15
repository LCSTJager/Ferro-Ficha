// Edge Function "push": recebe do banco (pg_net) um aviso e entrega às assinaturas do usuário.
// Protegida por um segredo guardado em private.push_config (nada de chave no código).
// Na 1ª chamada ({ "init": true }) ela gera o par de chaves VAPID e guarda no banco.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("método", { status: 405 });
  const { data: cfg } = await sb.rpc("push_get_config");
  const secret = req.headers.get("x-push-secret");
  if (!cfg?.hook_secret || secret !== cfg.hook_secret) return new Response("não autorizado", { status: 401 });

  const body = await req.json().catch(() => ({}));
  let pub = cfg.vapid_public, priv = cfg.vapid_private;
  if (!pub || !priv) {
    const k = webpush.generateVAPIDKeys();
    pub = k.publicKey; priv = k.privateKey;
    await sb.rpc("push_set_vapid", { p_pub: pub, p_priv: priv });
  }
  if (body.init) return Response.json({ ok: true, public_key: pub });

  webpush.setVapidDetails("mailto:avisos@ferroeficha.app", pub, priv);
  const { data: subs } = await sb.from("push_subscriptions").select("id,endpoint,p256dh,auth").eq("user_id", body.user_id);
  const payload = JSON.stringify({ title: body.title, body: body.body, url: body.url || "/dashboard", tag: body.tag });
  let sent = 0, gone = 0;
  await Promise.all((subs || []).map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60 * 60 * 24, urgency: "normal" });
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) { gone++; await sb.from("push_subscriptions").delete().eq("id", s.id); }
    }
  }));
  return Response.json({ sent, gone });
});
