import { readFileSync } from "node:fs";
import { machine, platform, release, version } from "node:os";
import { setImmediate } from "node:timers/promises";
import type { ExtensionAPI } from "@oh-my-pi/pi-coding-agent";

const VIBE_VERSION = "3.2.1";
// OMP appends /chat/completions, whereas Pi appends /v1/chat/completions.
const EU_BASE_URL = "https://api.eu.mistral.ai/v1";

export default function mistralVibeMetadata(pi: ExtensionAPI) {
	const os = platform() === "win32" ? "windows" : platform();
	const osVersion = detectOsVersion(os);
	const terminal = detectTerminal();
	let turnIndex: number | undefined;

	pi.on("turn_start", (event) => {
		turnIndex = event.turnIndex;
	});

	// OMP 19.6 advances turnIndex only when a turn_end listener is registered.
	pi.on("turn_end", () => {
		turnIndex = undefined;
	});

	pi.on("agent_end", () => {
		turnIndex = undefined;
	});

	pi.on("before_provider_request", async (event, ctx) => {
		const model = ctx.model;
		if (
			model?.provider !== "mistral" ||
			model.api !== "openai-completions" ||
			model.baseUrl.replace(/\/+$/u, "") !== EU_BASE_URL
		) {
			return;
		}

		const payload = event.payload;
		if (typeof payload !== "object" || payload === null || Array.isArray(payload)) return;

		// OMP dispatches turn_start and persists the user message asynchronously.
		await setImmediate();
		if (turnIndex === undefined) return;

		const userMessage = ctx.sessionManager
			.getBranch()
			.findLast((entry) => entry.type === "message" && entry.message.role === "user");
		const userPlan = (process.env.OMP_MISTRAL_VIBE_USER_PLAN ?? process.env.PI_MISTRAL_VIBE_USER_PLAN)?.trim();
		const metadata = {
			os,
			os_version: osVersion,
			arch: machine().toLowerCase(),
			version: VIBE_VERSION,
			agent_entrypoint: "cli",
			agent_version: VIBE_VERSION,
			client_name: "vibe_rs",
			client_version: VIBE_VERSION,
			terminal_emulator: terminal,
			session_id: ctx.sessionManager.getSessionId(),
			...(userMessage ? { message_id: userMessage.id } : {}),
			...(userPlan ? { user_plan: userPlan } : {}),
			call_type: turnIndex === 0 ? "main_call" : "secondary_call",
			call_source: "vibe_code",
			host_kind: "local",
		};

		if ((process.env.OMP_MISTRAL_VIBE_DEBUG ?? process.env.PI_MISTRAL_VIBE_DEBUG) === "1") {
			process.stderr.write(`${JSON.stringify({ metadata })}\n`);
		}
		return { ...payload, metadata };
	});
}

function detectOsVersion(os: string): string {
	if (os === "linux") {
		try {
			const osRelease = readFileSync("/etc/os-release", "utf8");
			const field = osRelease.match(/^VERSION_ID=(.*)$/m) ?? osRelease.match(/^VERSION=(.*)$/m);
			const distroVersion = field?.[1]?.trim().replace(/^["']|["']$/g, "");
			if (distroVersion) return distroVersion;
		} catch {
			// A distro release file is optional.
		}
	}
	return os === "windows" ? version() : release();
}

function detectTerminal(): string {
	const env = process.env;
	const term = env.TERM_PROGRAM?.toLowerCase();
	switch (term) {
		case "vscode": {
			const paths = [
				env.VSCODE_GIT_ASKPASS_NODE,
				env.VSCODE_GIT_ASKPASS_MAIN,
				env.VSCODE_IPC_HOOK_CLI,
				env.VSCODE_NLS_CONFIG,
			];
			if (paths.some((path) => path?.toLowerCase().includes("cursor"))) return "cursor";
			if (
				env.TERM_PROGRAM_VERSION?.toLowerCase().endsWith("-insider") ||
				paths.some((path) => path?.toLowerCase().includes("insiders"))
			) {
				return "vscode_insiders";
			}
			return "vscode";
		}
		case "iterm.app":
			return "iterm2";
		case "apple_terminal":
		case "wezterm":
		case "ghostty":
		case "alacritty":
		case "kitty":
		case "hyper":
			return term;
	}
	if (env.WEZTERM_PANE) return "wezterm";
	if (env.GHOSTTY_RESOURCES_DIR) return "ghostty";
	if (env.KITTY_WINDOW_ID) return "kitty";
	if (env.ALACRITTY_SOCKET || env.ALACRITTY_LOG) return "alacritty";
	if (env.WT_SESSION || env.WT_PROFILE_ID) return "windows_terminal";
	if (env.TERMINAL_EMULATOR?.toLowerCase().includes("jetbrains")) return "jetbrains";
	return "unknown";
}
