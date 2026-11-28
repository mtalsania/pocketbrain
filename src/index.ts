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

    return new Response("Not found", { status: 404 });
  },
};