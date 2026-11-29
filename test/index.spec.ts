import { env, createExecutionContext, waitOnExecutionContext, SELF } from "cloudflare:test";
import { describe, it, expect } from "vitest";
import worker from "../src/index";

const IncomingRequest = Request<unknown, IncomingRequestCfProperties>;

async function call(path: string) {
	const ctx = createExecutionContext();
	const response = await worker.fetch(new IncomingRequest(`http://example.com${path}`), env, ctx);
	await waitOnExecutionContext(ctx);
	return response;
}

describe("Pocketbrain worker", () => {
	it("GET /health reports ok and the bot name", async () => {
		const response = await call("/health");
		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ ok: true, bot: "Pocketbrain" });
	});

	it("GET /secret-check never reveals the secret", async () => {
		const response = await call("/secret-check");
		const body = await response.json<Record<string, unknown>>();
		expect(Object.keys(body)).toEqual(["hasSecret"]);
		expect(typeof body.hasSecret).toBe("boolean");
	});

	it("GET /whoami returns JSON", async () => {
		const response = await SELF.fetch("https://example.com/whoami");
		expect(response.status).toBe(200);
		expect(response.headers.get("content-type")).toContain("application/json");
	});

	it("unknown paths return 404", async () => {
		const response = await call("/nope");
		expect(response.status).toBe(404);
	});
});
