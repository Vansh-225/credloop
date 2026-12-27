---
name: cloak-setup
description: "How to wire an AI tool to CredLoop: the base-URL environment variables `credloop run` rewrites, the credential proxy call pattern, /proxy/mcp for MCP servers, and MCP registration for harnesses. Use when the user asks to connect, install, set up, or integrate an AI tool with CredLoop, or mentions a base URL or MCP in that context."
---

# Wiring an AI tool to CredLoop

Pick the channel the tool supports. All three channels end the same way: the vendor sees
scrubbed traffic, and the real key stays in the vault.

## Model traffic: `credloop run`

`credloop run -- <command>` starts a CredLoop session and rewrites four base-URL variables before
the CLI launches:

| Variable | Route it points at |
|---|---|
| `ANTHROPIC_BASE_URL` | `http://127.0.0.1:<port>/llm/anthropic` |
| `OPENAI_BASE_URL`, `OPENAI_API_BASE` | `http://127.0.0.1:<port>/llm/openai` |
| `GOOGLE_GEMINI_BASE_URL` | `http://127.0.0.1:<port>/llm/google` |

Any CLI that honors these variables is covered. The session also sets `CLOAK_SESSION=1`.
Never overwrite the four variables with vendor URLs. If the service cannot start, the CLI is
not launched at all.

## Credential calls: the proxy

A tool that holds a `CREDLOOP-` or legacy `CLOAK_REF_` reference calls the proxy directly:

```
POST http://127.0.0.1:<port>/proxy/<vendor path>
Authorization: Bearer CREDLOOP-OPENAI_...
```

The path mirrors the vendor's own base URL path: OpenAI-style APIs at `/proxy/v1`, MCP
servers at `/proxy/mcp` (transport: streamable HTTP). CredLoop substitutes the real key at the
destination bound to that reference.

## MCP harnesses

`credloop setup` registers the CredLoop MCP server in the harnesses it finds: Claude Desktop,
Claude Code, Cursor, and Codex CLI. The harness config carries the launch command only,
never a token. For any other harness, register manually and restart it:

```
claude mcp add cloak -- node bin/cloak.js mcp
```

## Scoped consumer setup

When the user provides a CredLoop-only handoff, use the registered MCP tools rather than editing
consumer files manually. `cloak_install_consumer` accepts the handoff ID, approved app IDs,
and the exact reference for each app; `cloak_verify_consumer` checks those same apps and
returns metadata-only results. Never pass or request the real key, read config values, or
expand the handoff to another app. A handoff refusal or expiry means stop and ask the user to
create or approve a fresh scope. **Cloak only** saves and copies instructions; it does not
install into an AI tool until the user supplies the handoff and an explicit MCP install runs.

## Harnesses without MCP

`credloop agents-stub` appends a short agent-facing paragraph to `AGENTS.md` that points the
agent at the live channel. `credloop setup` also installs the `cloak-agent` and `cloak-setup`
skills into Claude Code's skill directory when that harness is present. Harnesses without a
skills directory keep the stub channel.

## Deep docs

- `/docs/agents.html` covers compatibility and MCP details.
- `/docs/playground.html#swap` lets the user verify the swap live.
