import { handle, json, limit, clientIp } from "@/lib/server/http";
import { requireUser } from "@/lib/server/auth";
import { supabaseAdmin } from "@/lib/server/supabaseAdmin";

// Records a successful sign-in (security log) and optionally alerts the admin on Telegram.
// Requires a valid session; the email comes from the verified token, not the request body.
export const POST = handle(async (req: Request) => {
  const user = await requireUser(req);
  await limit(`notify:${user.id}`, 5, 60_000);

  const userAgent = (req.headers.get("user-agent") || "unknown").slice(0, 300);
  const ip = clientIp(req).slice(0, 64);

  const { error } = await supabaseAdmin().from("logins").insert([{ email: user.email, ip, user_agent: userAgent }]);
  if (error) console.error("[notify] login log failed:", error.message);

  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (token && chatId) {
    try {
      await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text: `🚨 Login Alert\n\n👤 ${user.email}\n🌐 ${ip}\n📱 ${userAgent}\n🕒 ${new Date().toISOString()}`,
        }),
        signal: AbortSignal.timeout(5000),
      });
    } catch {
      console.error("[notify] telegram alert failed");
    }
  }

  return json({ success: true });
});
