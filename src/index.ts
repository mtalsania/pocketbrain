export default {
  async fetch(req: Request, env: Env): Promise<Response> {
	const url = new URL(req.url);

    // Health check: "is the Worker alive?"
    if (url.pathname === "/health") {
      return Response.json({ ok: true, bot: env.BOT_NAME });
    }

    // Cloudflare attaches visitor metadata to every request as req.cf
    if (url.pathname === "/whoami") {
      const cf = req.cf ?? {};
      return Response.json({
        colo: cf.colo,       // the data center that served you
        country: cf.country,
        city: cf.city,
        asn: cf.asn,         // your internet provider's network number
      });
    }

    // Proves the secret is loaded without ever revealing it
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

      // 3. Work out what kind of message it is
      let reply: string;
      if (msg.voice) {
        reply = `🎙️ Got a ${msg.voice.duration}s voice note. (Transcription arrives in Module 5.)`;
      } else if (msg.text) {
        reply = `You said: ${msg.text}`;
      } else {
        reply = "I only understand text and voice notes for now.";
      }

      // 4. Reply through Telegram's API
      await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: msg.chat.id, text: reply }),
      });

      // Allowlist: only chat IDs stored in KV get answers
      const allowed = await env.KV.get(`allow:${msg.chat.id}`);
      if (!allowed) {
        console.log(`Blocked chat ${msg.chat.id} (@${msg.from?.username ?? "unknown"})`);
        return new Response("ok"); // "ok" so Telegram doesn't retry
      }

      // 5. Tell Telegram "received" — otherwise it retries
      return new Response("ok");


    }

    return new Response("Not found", { status: 404 });
  },
};