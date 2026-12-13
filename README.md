# Mistral Vibe metadata for oh-my-pi

This extension adds Mistral Vibe client metadata to requests that
[oh-my-pi (OMP)](https://github.com/can1357/oh-my-pi) sends to Mistral's EU
chat completions endpoint. It replaces the request's `metadata` field and
preserves all other fields.

**The extension cannot guarantee that requests will use your Vibe allowance.**
[Mistral's documentation](https://docs.mistral.ai/vibe/code/cli/api-keys-profiles)
classifies third-party tools as API usage. This extension leaves your credentials
and subscription unchanged. Requests may still count against your API allowance.

## Quick start

You'll need the `omp` command and a Mistral account. If you haven't signed in
yet, run `/login mistral` inside OMP. The extension runs directly from its
TypeScript file. You can skip the development dependencies and build step.

### 1. Configure the EU endpoint

Open or create `~/.omp/agent/models.yml`. If you already have a `mistral`
entry under `providers`, update only its `baseUrl`.

```yaml
providers:
  mistral:
    baseUrl: https://api.eu.mistral.ai/v1
```

Keep `/v1` in the URL. OMP's `openai-completions` adapter appends
`/chat/completions`. The extension only runs during active agent turns
for the `mistral` provider using this adapter and EU base URL. It leaves
the default endpoint (`https://api.mistral.ai/v1`) and other providers unchanged.

### 2. Try it for one session

Download or clone this repository. Open a terminal in the repository root and run
the following command. You can substitute any available `mistral` model.

```sh
omp -e ./src/mistral-vibe-metadata.ts --model mistral/devstral-latest
```

To inspect the metadata, set `OMP_MISTRAL_VIBE_DEBUG=1` before starting OMP
and send a prompt. This sends a real request to Mistral. For an offline check,
see [Local tests](#local-tests).

### 3. Load automatically on startup (optional)

Copy [mistral-vibe-metadata.ts](src/mistral-vibe-metadata.ts) into
`~/.omp/agent/extensions/` and restart OMP. On macOS or Linux, you can
link the file instead to pick up changes when you update the repository.

```sh
mkdir -p ~/.omp/agent/extensions
ln -s "$PWD/src/mistral-vibe-metadata.ts" ~/.omp/agent/extensions/mistral-vibe-metadata.ts
```

Once installed, start OMP without `-e`. To uninstall, remove the file or
link from the extensions directory and restart OMP. If you changed the base
URL during setup, restore your previous value to switch back.

## What gets sent

This port of `pi-mistral-vibe-metadata` uses the same fixed client identifiers
as the original extension. The reported version is independent of your OMP version.

| Metadata fields | Values |
| --- | --- |
| `client_name`, `call_source` | `vibe_rs`, `vibe_code` |
| `version`, `agent_version`, `client_version` | `3.2.1` |
| `agent_entrypoint`, `host_kind` | `cli`, `local` |
| `os`, `os_version`, `arch`, `terminal_emulator` | Detected on your system |
| `session_id`, `message_id` | Current OMP session ID and the latest user message ID, when available |
| `call_type` | `main_call` on the first turn and `secondary_call` on subsequent turns, such as tool follow-ups |
| `user_plan` | Optional value supplied through an environment variable |

## Environment variables

Both settings are optional. The corresponding `PI_` variable applies only
when the `OMP_` variable is unset.

| Variable | Fallback | Behavior |
| --- | --- | --- |
| `OMP_MISTRAL_VIBE_USER_PLAN` | `PI_MISTRAL_VIBE_USER_PLAN` | Sets `user_plan`. Blank values are omitted. |
| `OMP_MISTRAL_VIBE_DEBUG` | `PI_MISTRAL_VIBE_DEBUG` | Set to `1` to print the metadata as JSON to standard error. |

Debug output includes session and message IDs. Redact them before sharing logs.

## Local tests

Tested with oh-my-pi 19.6.0 and Bun 1.4.5. With npm and Bun installed,
run these commands from the repository root.

```sh
npm ci --ignore-scripts
npm run check
npm test
```

The tests run the OMP command-line interface with a temporary profile and
a dummy API key. They simulate Mistral responses locally and check the outgoing
requests for the first turn, a tool follow-up, and the default endpoint.
No Mistral account or API credits are required for these tests.

## License

[MIT](LICENSE)
