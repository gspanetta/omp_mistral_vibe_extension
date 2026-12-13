// Bun preload for the isolated OMP process. No request goes to a real provider.
import { appendFileSync } from "node:fs";

let calls = 0;
async function mockFetch(input: string | URL | Request, init?: RequestInit) {
	const url = input instanceof Request ? input.url : String(input);
	if (!url.endsWith("/chat/completions")) return new Response(null, { status: 404 });

	const { model, metadata } = await new Request(input, init).json();
	appendFileSync("requests.jsonl", JSON.stringify({ url, model, metadata }) + "\n");

	// Request a harmless local tool on the first turn to exercise the follow-up.
	const read = {
		index: 0,
		id: "abc123def",
		type: "function",
		function: { name: "read", arguments: JSON.stringify({ path: "example.txt" }) },
	};
	const first = calls++ === 0;
	const chunk = {
		id: "mock",
		object: "chat.completion.chunk",
		model,
		created: 12345,
		choices: [{
			index: 0,
			delta: first ? { role: "assistant", tool_calls: [read] } : { role: "assistant", content: "OK" },
			finish_reason: first ? "tool_calls" : "stop",
		}],
	};
	return new Response(`data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`, {
		headers: { "content-type": "text/event-stream" },
	});
}

globalThis.fetch = Object.assign(mockFetch, { preconnect: () => {} });
