import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

function runOmp(baseUrl: string) {
	const root = mkdtempSync(join(tmpdir(), "omp-vibe-"));
	try {
		const home = join(root, "home");
		const agent = join(home, ".omp", "agent");
		mkdirSync(agent, { recursive: true });
		writeFileSync(join(agent, "models.yml"), `providers:\n  mistral:\n    baseUrl: ${baseUrl}\n`);
		writeFileSync(join(root, "example.txt"), "test");
		const cli = resolve(import.meta.dir, "../node_modules/@oh-my-pi/pi-coding-agent/dist/cli.js");
		const extension = resolve(import.meta.dir, "../src/mistral-vibe-metadata.ts");
		const result = Bun.spawnSync({
			cmd: [
				process.execPath, "--preload", join(import.meta.dir, "mock-mistral.ts"), cli,
				"--no-title", "--no-session", "--no-lsp", "--offline", "--max-time", "10",
				"--model", "mistral/devstral-latest", "-e", extension, "-p", "Read example.txt",
			],
			cwd: root,
			stdout: "ignore",
			stderr: "inherit",
			env: {
				HOME: home, PATH: process.env.PATH, MISTRAL_API_KEY: "dummy",
				TERM_PROGRAM: "kitty", OMP_MISTRAL_VIBE_USER_PLAN: " pro ", PI_MISTRAL_VIBE_USER_PLAN: "free",
			},
			timeout: 15000,
		});
		expect(result.exitCode).toBe(0);
		const lines = readFileSync(join(root, "requests.jsonl"), "utf8").trim().split("\n");
		expect(lines).toHaveLength(2);
		return lines.map(line => JSON.parse(line));
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
}

test("OMP sends Vibe metadata on the EU endpoint and tracks tool follow-ups", () => {
	const [first, second] = runOmp("https://api.eu.mistral.ai/v1/");
	expect(first.url).toBe("https://api.eu.mistral.ai/v1/chat/completions");
	expect(first.model).toBe("devstral-latest");
	expect(first.metadata).toEqual({
		os: expect.any(String),
		os_version: expect.any(String),
		arch: expect.any(String),
		version: "3.2.1",
		agent_entrypoint: "cli",
		agent_version: "3.2.1",
		client_name: "vibe_rs",
		client_version: "3.2.1",
		terminal_emulator: "kitty",
		session_id: expect.stringMatching(/.+/),
		message_id: expect.stringMatching(/.+/),
		user_plan: "pro",
		call_type: "main_call",
		call_source: "vibe_code",
		host_kind: "local",
	});
	expect(second.metadata).toEqual({ ...first.metadata, call_type: "secondary_call" });
}, 20000);

test("OMP leaves requests to the default Mistral endpoint unchanged", () => {
	for (const request of runOmp("https://api.mistral.ai/v1")) {
		expect(request.metadata).toBeUndefined();
	}
}, 20000);
