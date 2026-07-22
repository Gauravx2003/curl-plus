# Product Requirements Document

## Product Name: **Curl+**

---

## 1. Summary

Curl+ is a terminal-native REST client. It replaces Postman/Insomnia for day-to-day API testing with a keyboard-first TUI, plain-YAML request storage (git-friendly, no cloud lock-in, no account), and a scriptable CLI layer for CI use. Unlike Postman's CLI (Newman/Postman CLI), which only _runs_ collections built elsewhere, Curl+ is a full authoring environment — every request is written, edited, and sent entirely from the terminal.

## 2. Problem Statement

- Postman and Insomnia are heavy GUI apps with increasing cloud/account lock-in; many developers just want to fire a request and read a response without a login screen.
- Postman's own CLI (and Newman) is a **runner, not an editor** — it replays collections authored elsewhere and is increasingly tied to Postman's cloud collection format.
- API request definitions living in a proprietary JSON blob or cloud workspace don't diff cleanly in git, making code review of API changes awkward.
- SSH/remote-dev workflows (containers, servers with no GUI) have no good lightweight REST client option.

## 3. Goals

| Goal                                                           | Success Metric                                                                           |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Full request authoring from the terminal, no GUI ever required | Can create, edit, send, and inspect a request without leaving the TUI                    |
| Git-friendly storage                                           | Every request/environment is a readable YAML file; a request diff is a readable git diff |
| Fast to start, fast to use                                     | Cold start to first request sent in under 10 seconds; every core action has a keybind    |
| CI-usable                                                      | Automation CLI can run a collection headlessly and fail a pipeline on error              |
| One clear differentiator vs. Postman/Bruno/Noodle              | Contract-testing-on-run ships in v1 (see 7.6)                                            |

## 4. Non-Goals (v1)

- Not a team/cloud sync product — no login, no hosted workspace (this is the whole point).
- Not a GUI or Electron app — terminal is the only interface, not a fallback.
- No GraphQL/gRPC/WebSocket support in v1 — REST/HTTP only.
- No pre-request/test scripting sandbox (Postman-style JS editor) in v1 — see 7.6 for the lighter alternative.
- No OpenAPI/Postman import in v1 (nice-to-have, explicitly deferred to v1.1).
- No syntax-highlighted custom editor widget (tree-sitter-style) — plain text editing with basic JSON/YAML pretty-print is enough.
- No nested folder UI in v1 — flat list of requests per collection, folders are a v1.1 nice-to-have.

## 5. Target Users

1. **Backend/API developers** who want a fast, local, git-tracked way to test endpoints without opening Postman.
2. **DevOps/CI engineers** who want request collections runnable headlessly as a pipeline gate.
3. **Remote/SSH developers** working on servers or containers with no GUI access.

## 6. User Stories

- _As a developer_, I want to create and send a request without touching a config file directly, so I can work entirely inside the TUI.
- _As a developer_, I want my requests stored as YAML in my repo, so API changes show up in code review like any other change.
- _As a developer_, I want to switch between environments (dev/staging/prod) with one keypress, so I don't have to retype base URLs.
- _As a CI engineer_, I want to run a whole collection from a script and get a non-zero exit code on failure, so I can gate deploys on API health.
- _As a developer_, I want to declare what a "good" response looks like (status/schema) once, so re-running a request tells me if the API silently broke — without writing a scripting language.

## 7. Core Features (v1 Scope)

### 7.1 Request Storage Format

One YAML file per request. Minimal schema:

```yaml
# requests/users/get-user.yml
method: GET
url: $base_url/users/$user_id
headers:
  Accept: application/json
auth:
  type: bearer
  token: $auth_token
body: null
expect: # see 7.6 — optional contract block
  status: 200
  schema: ../schemas/user.json
```

Supported `auth.type`: `none`, `bearer`, `basic`, `apikey`.
Supported `body` types: `json`, `form`, `raw`, `none`. (Multipart/binary explicitly deferred to v1.1.)

### 7.2 Environments

```yaml
# environments/development.yml
base_url: http://localhost:3000
auth_token: dev-token-123
```

`$var` substitution applied to url, headers, body, and auth fields at send time. Active environment is either passed via `--env` or set as default in `collection.yml`.

### 7.3 Collection Structure

```
my-collection/
  collection.yml          # name, default environment, metadata
  environments/
    development.yml
    staging.yml
  requests/
    users/
      get-user.yml
      create-user.yml
  schemas/
    user.json             # JSON Schema files used by expect.schema
```

### 7.4 TUI (Ink-based)

Three-pane layout:

- **Left**: flat request list for the active collection (grouped visually by folder path, not nested navigation, in v1).
- **Center**: selected request — method, url, headers, body, auth, all inline-editable.
- **Right**: response pane — status, timing, headers, body (pretty-printed JSON), and contract pass/fail if `expect` is set.

Core keybinds (customization deferred to v1.1):
| Key | Action |
|---|---|
| `j` / `k` | Move selection up/down |
| `Enter` | Send selected request |
| `e` | Edit focused field |
| `n` | New request |
| `d` | Delete request (confirm) |
| `Tab` | Cycle environments |
| `q` | Quit |

### 7.5 Response History

SQLite (`better-sqlite3`), append-only. One row per send: request id, timestamp, status, duration, response body (truncated if huge), headers. Timeline view per request (last N sends, status + duration sparkline).

### 7.6 Contract Check (the differentiator)

Optional `expect` block on any request:

```yaml
expect:
  status: 200
  schema: ../schemas/user.json # JSON Schema, validated with ajv
  max_duration_ms: 800 # optional
```

On send (TUI or CLI), Curl+ validates the actual response against `expect` and shows pass/fail with a diff of what didn't match (e.g., "expected status 200, got 404" or "field `email` missing from response, required by schema"). No scripting language, no sandboxing needed — just declarative expectations, which is what most Postman test-scripts are used for anyway.

### 7.7 Automation CLI

No subcommand → launches the TUI. Subcommands mirror Noodle's shape (proven, sensible design):

| Command                                          | Purpose                                                                       |
| ------------------------------------------------ | ----------------------------------------------------------------------------- |
| `collection create <name> [-o <dir>]`            | Scaffold a new collection                                                     |
| `collection run <path> [-e <env>]`               | Run every request; fail (nonzero exit) if any request or contract check fails |
| `request create <id> --url <url> [--method <m>]` | Create a minimal request file                                                 |
| `request run <id> [-e <env>]`                    | Run one request                                                               |
| `environment set <key> <value> --env <name>`     | Set a variable in an environment file                                         |

Every command supports `--json`, emitting one `{ status, data, errors }` envelope. Request IDs are safe relative paths (no `.yml` suffix, no traversal, no hidden segments) — validate this explicitly, it's a real bug class.

## 8. Out of Scope for v1 (Explicit Backlog)

- OpenAPI / Postman / Insomnia import
- Nested folder navigation in the TUI
- Multipart/binary request bodies
- Theming / keybind customization
- Request chaining (extract value from response A → inject into request B)
- Pre-request scripting
- GraphQL/WebSocket support

_(Note: resist pulling any of these into v1 mid-build. If it feels essential partway through, write it down here as v1.1 and keep moving — this list exists specifically to prevent scope creep.)_

## 9. Tech Stack

| Layer             | Choice                    | Notes                                                     |
| ----------------- | ------------------------- | --------------------------------------------------------- |
| TUI               | Ink (React for CLIs)      | ink-select-input, ink-text-input, ink-spinner for widgets |
| CLI/automation    | `commander`               | Subcommand shape mirrors table in 7.7                     |
| HTTP client       | native `fetch` (Node 18+) | No extra dependency needed                                |
| YAML parsing      | `js-yaml`                 | Read/write request & environment files                    |
| Schema validation | `ajv`                     | Powers the `expect.schema` contract check                 |
| History storage   | `better-sqlite3`          | Append-only response history, local file, no server       |
| Testing           | `vitest`                  | Unit + integration tests                                  |
| Language          | TypeScript                | Strict mode on from day one                               |

## 10. Architecture Notes

- **Core engine is CLI-agnostic.** Build the request-execution engine (load YAML → substitute vars → fire request → validate contract → return result) as a plain library first, with zero Ink dependency. Both the TUI and the automation CLI call into this same engine. This is the single most important architectural decision — it's what prevents "the TUI works but the CLI is a second implementation that drifts out of sync."
- **YAML files are the only source of truth for requests/environments.** SQLite is only ever written to for history; it is never read from to reconstruct a request. If SQLite is deleted, nothing about request definitions is lost — only history.
- **No hidden state.** Anything the TUI can do, the CLI can also do (and vice versa) via the same engine calls — this parity is what makes the tool genuinely CI-usable rather than "a TUI with a CLI bolted on."

## 11. Build Plan (Ordered — Do Not Reorder)

1. **Core engine, no UI at all.** YAML loader, variable substitution, HTTP fire, response capture. Test via `vitest` + a local mock server (e.g., `msw` or a tiny Express test server). Ship this fully working and tested before touching Ink.
2. **Contract checking** (`expect` block + ajv validation) added to the engine — this is small and belongs in the core, not the UI.
3. **Automation CLI** (`commander` subcommands from 7.7) built directly on the engine. This gives you a fully working, demoable product before any TUI code exists — a genuine milestone, not just scaffolding.
4. **Ink TUI, read-only first**: render collection list + request detail + fire a request + show response. No editing yet.
5. **Inline editing** in the TUI (method/url/headers/body) — write back to YAML files.
6. **Environment switching** in the TUI.
7. **Response history** (SQLite) + timeline view.
8. **Polish pass**: error states (bad YAML, network failure, timeout), empty states (no collection open), README + demo GIF.

Each step should be individually committable and individually demoable. If step _N_ isn't fully working, do not start step _N+1_ — this is the actual mechanism that prevents "we made a mistake, this isn't how we planned it."

## 12. Error Handling Requirements (define now, not mid-build)

- Malformed YAML → clear error naming the file and line, never a silent crash or a generic stack trace.
- Missing `$var` (referenced but not defined in active environment) → explicit warning, request still attempts to send with the literal `$var` left in place, flagged clearly in the response pane.
- Network failure / timeout → shown as a distinct state from a valid HTTP error response (a 500 is a successful request with a bad response; a timeout is a failed request).
- `collection run` with any request or contract failure → nonzero exit code, and `--json` output lists exactly which request(s) failed and why.

## 13. Testing Strategy

- Unit tests for the core engine (var substitution, YAML parsing, contract validation) — highest priority, cheapest to write, catches the most bugs.
- Integration tests for CLI subcommands against a local mock HTTP server.
- Manual test pass for the TUI (Ink components are harder to unit test meaningfully; a scripted manual checklist per release is acceptable for a resume-scale project).

## 14. Success Criteria for MVP Demo

- Create a collection, write 3-4 requests by hand (or via `request create`), send them from the TUI, see responses rendered correctly.
- Switch environments and confirm `$var` substitution changes the actual request sent.
- Set an `expect` block on one request, show it pass; break the underlying API (or point at a different environment) and show it correctly reported as a contract failure.
- Run `collection run` from a plain terminal (not the TUI) and get a correct exit code + `--json` output — this is the moment that proves it's "CI-usable," not just a pretty TUI.
- README includes an honest "Why not Postman / Newman / Bruno" section (per earlier discussion) — this is a resume/interview asset, not just documentation.

## 15. Open Questions

- Should `expect.schema` support inline schemas in the YAML file itself (simpler for tiny cases) in addition to file references? (Leaning: support both, inline for convenience, file reference for reuse — small addition, decide before step 2 of the build plan.)
- History retention — cap row count or age, or let it grow unbounded? (Leaning: cap at N most recent per request, configurable, to avoid an ever-growing SQLite file with no cleanup story.)
- Is `collection.yml` required, or can a directory of request YAMLs work without one (browse-only mode, like Noodle's read-only fallback)? (Leaning: yes, support it — cheap to add, nice UX parity with the tool that inspired this.)

---

**Next step:** Set up the repo skeleton (TypeScript + vitest + commander, no Ink yet) and build Section 11, Step 1 — the core engine — completely, with tests, before writing a single line of TUI code.
