/**
 * admin-users: beheeracties die de service role nodig hebben. Alleen voor admins (profiles.role = 'admin').
 * - invite:     uitnodiging aanmaken en een eenmalige uitnodigingslink teruggeven
 * - login_link: eenmalige link waarmee een bestaande gebruiker een nieuw wachtwoord kiest
 * - set_password: tijdelijk wachtwoord instellen (bevestigt ook het e-mailadres); werkt zonder link
 * - block:      gebruiker blokkeren of deblokkeren
 * - delete:     gebruiker en al zijn data verwijderen
 * De links gaan naar /auth/confirm op de site; de admin deelt ze zelf (mail, WhatsApp). Die pagina
 * verzilvert het token pas na een klik, zodat een linkvoorbeeld de link niet opmaakt.
 */
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "@supabase/supabase-js";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

// Alleen links naar onze eigen sites.
const ALLOWED_ORIGINS = ["https://rondje.webfabrik.nl", "https://rondje-gamma.vercel.app", "http://localhost:3000"];

function siteOrigin(redirectTo: unknown): string {
  try {
    const o = new URL(String(redirectTo)).origin;
    if (ALLOWED_ORIGINS.includes(o)) return o;
  } catch {
    // val terug op de standaard
  }
  return ALLOWED_ORIGINS[0];
}

function confirmLink(origin: string, tokenHash: string, type: "invite" | "recovery" | "magiclink") {
  const u = new URL("/auth/confirm", origin);
  u.searchParams.set("token_hash", tokenHash);
  u.searchParams.set("type", type);
  u.searchParams.set("next", "/welkom");
  return u.toString();
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "alleen POST" }, 405);

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const jwt = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  if (!jwt) return json({ error: "niet ingelogd" }, 401);
  const { data: me, error: meErr } = await db.auth.getUser(jwt);
  if (meErr || !me.user) return json({ error: "niet ingelogd" }, 401);
  const { data: prof } = await db.from("profiles").select("role").eq("id", me.user.id).maybeSingle();
  if (prof?.role !== "admin") return json({ error: "alleen voor admins" }, 403);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "ongeldige aanvraag" }, 400);
  }

  try {
    switch (body.action) {
      case "invite": {
        const email = String(body.email ?? "").trim().toLowerCase();
        const role = body.role === "admin" ? "admin" : "member";
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "ongeldig e-mailadres" }, 400);
        const { data: existing } = await db.from("profiles").select("id").eq("email", email).maybeSingle();
        if (existing) return json({ error: "Er is al een account met dit e-mailadres. Maak dan een inloglink." }, 409);
        // Uitnodiging vastleggen (de database laat alleen uitgenodigde adressen een account maken).
        const { data: row } = await db.from("invites").select("id").eq("email", email).maybeSingle();
        const { error: invErr } = row
          ? await db.from("invites").update({ role, invited_by: me.user.id }).eq("id", row.id)
          : await db.from("invites").insert({ email, role, invited_by: me.user.id });
        if (invErr) throw invErr;
        const { data, error } = await db.auth.admin.generateLink({ type: "invite", email });
        if (error) throw error;
        return json({ ok: true, link: confirmLink(siteOrigin(body.redirectTo), data.properties.hashed_token, "invite") });
      }
      case "login_link": {
        const { data: u, error: ue } = await db.auth.admin.getUserById(String(body.userId));
        if (ue || !u.user?.email) return json({ error: "gebruiker niet gevonden" }, 404);
        // Nooit ingelogd: magic link (bevestigt meteen). Anders: herstellink om een nieuw wachtwoord te kiezen.
        const type = u.user.last_sign_in_at ? "recovery" : "magiclink";
        const { data, error } = await db.auth.admin.generateLink({ type, email: u.user.email });
        if (error) throw error;
        return json({ ok: true, link: confirmLink(siteOrigin(body.redirectTo), data.properties.hashed_token, type) });
      }
      case "set_password": {
        const id = String(body.userId);
        const password = String(body.password ?? "");
        if (password.length < 8) return json({ error: "wachtwoord moet minimaal 8 tekens hebben" }, 400);
        const { error } = await db.auth.admin.updateUserById(id, { password, email_confirm: true });
        if (error) throw error;
        return json({ ok: true });
      }
      case "block": {
        const id = String(body.userId);
        if (id === me.user.id) return json({ error: "je kunt jezelf niet blokkeren" }, 400);
        const { error } = await db.auth.admin.updateUserById(id, { ban_duration: body.blocked ? "876000h" : "none" });
        if (error) throw error;
        return json({ ok: true });
      }
      case "delete": {
        const id = String(body.userId);
        if (id === me.user.id) return json({ error: "je kunt jezelf niet verwijderen" }, 400);
        // Originele bestanden opruimen; de rest verdwijnt via "on delete cascade".
        for (let round = 0; round < 50; round++) {
          const { data: files } = await db.storage.from("activity-files").list(id, { limit: 100 });
          if (!files?.length) break;
          await db.storage.from("activity-files").remove(files.map((f) => `${id}/${f.name}`));
          if (files.length < 100) break;
        }
        const { error } = await db.auth.admin.deleteUser(id);
        if (error) throw error;
        return json({ ok: true });
      }
      default:
        return json({ error: "onbekende actie" }, 400);
    }
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
