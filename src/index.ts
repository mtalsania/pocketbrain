export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);

    if (url.pathname === "/health") {
      return Response.json({ ok: true, bot: env.BOT_NAME });
    }

    if (url.pathname === "/whoami") {
      const cf = req.cf ?? {};
      return Response.json({ colo: cf.colo, country: cf.country, city: cf.city, asn: cf.asn });
    }

    if (url.pathname === "/secret-check") {
      return Response.json({ hasSecret: Boolean(env.WEBHOOK_SECRET) });
    }

    // Telegram webhook: Telegram POSTs every new message here
    if (url.pathname === "/telegram/webhook" && req.method === "POST") {
      // 1. Reject anyone who isn't Telegram
      if (req.headers.get("X-Telegram-Bot-Api-Secret-Token") !== env.WEBHOOK_SECRET) {
        return new Response("Unauthorized", { status: 401 });
      }

      // 2. Read the update Telegram sent
      const update: any = await req.json();
      const msg = update.message;
      if (!msg) return new Response("ok"); // ignore edits, joins, etc.

      // 3. Allowlist: only chat IDs stored in KV get answers
      const allowed = await env.KV.get(`allow:${msg.chat.id}`);
      if (!allowed) {
        console.log(`Blocked chat ${msg.chat.id} (@${msg.from?.username ?? "unknown"})`);
        return new Response("ok");
      }

      const kind = msg.voice ? "voice" : msg.text ? "text" : null;
      if (!kind) {
        await sendMessage(env, msg.chat.id, "I only understand text and voice notes for now.");
        return new Response("ok");
      }

      // 4. Save the memo. update_id is UNIQUE, so a Telegram retry is ignored.
      const result = await env.DB.prepare(
        "INSERT OR IGNORE INTO memos (chat_id, update_id, kind, text, duration_s, file_id) VALUES (?, ?, ?, ?, ?, ?)"
      )
        .bind(msg.chat.id, update.update_id, kind, msg.text ?? null, msg.voice?.duration ?? null, msg.voice?.file_id ?? null)
        .run();

      if (result.meta.changes === 0) {
        console.log(`Duplicate update ${update.update_id}, skipped`);
        return new Response("ok"); // already saved and answered once
      }

      // 5. Confirm with the memo number
      const id = result.meta.last_row_id;
      const reply = kind === "voice"
        ? `🎙️ Saved memo #${id}, a ${msg.voice.duration}s voice note. (Transcription arrives in Module 5.)`
        : `📝 Saved memo #${id}.`;
      await sendMessage(env, msg.chat.id, reply);
      return new Response("ok");
    }

    return new Response("Not found", { status: 404 });
  },
};

async function sendMessage(env: Env, chatId: number, text: string) {
  await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text }),
  });
}