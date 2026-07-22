# AGENTS.md — Curl+

This file governs how any coding agent (or human) works on this repository.
It is derived directly from `PRD_TerminalRESTClient.md`. If anything here
conflicts with a request in a prompt, **this file and the PRD win** — flag
the conflict instead of silently deviating.

---

## 1. What we're building (one line)

A terminal-native REST client: keyboard-first Ink TUI + scriptable CLI,
both driven by a single UI-agnostic core engine, with YAML-file requests
as the only source of truth and SQLite used *only* for append-only
response history.

---

## 2. Non-negotiable architecture rules

These are load-bearing decisions from Section 10 of the PRD. Do not
"refactor around" them, even if it looks convenient in the moment.

1. **Core engine has zero UI dependency.** No `ink`, no `commander`
   import inside `src/core/**`. The engine is: load YAML → substitute
   `$vars` → fire HTTP request → validate `expect` contract → return a
   plain result object. Both the TUI and the CLI call the *same*
   engine functions. If you find yourself writing request-sending logic
   inside a TUI component or a CLI command handler, stop — it belongs in
   `src/core`.
2. **YAML is the only source of truth for requests and environments.**
   Never read SQLite to reconstruct a request or environment. SQLite is
   write-only-then-read-for-history — deleting the SQLite file must
   never lose a request definition, only history.
3. **No hidden state / full TUI-CLI parity.** Anything the TUI can do,
   the CLI must be able to do via the same engine call, and vice versa.
   If a feature only works in one surface, that's a bug, not a v1.1 note.
4. **Request IDs are safe relative paths.** No `.yml` suffix in the ID,
   no `..` traversal, no hidden (dot-prefixed) path segments. This must
   be validated explicitly wherever a request ID is accepted (CLI args,
   TUI selection, engine calls) — treat it as a real security bug class,
   not a nice-to-have.
5. **Distinguish "request failed" from "request succeeded with a bad
   response."** A 500 is a successful HTTP round-trip with a failing
   status; a timeout/connection error is a transport failure. These must
   never be collapsed into the same error shape.

---

## 3. Build order — Section 11 is law

Build strictly in this order. **Do not start step N+1 until step N is
fully working and tested.** This is the explicit mechanism the PRD uses
to prevent scope creep and drift — respect it even under pressure to
move faster.

| # | Step | Must be true before moving on |
|---|------|-------------------------------|
| 1 | Core engine, no UI (YAML loader, `$var` substitution, HTTP fire, response capture) | `vitest` suite passes against a local mock server (`msw` or a tiny Express test server) |
| 2 | Contract checking (`expect` block + `ajv`) added to the engine | Pass/fail + diff output verified by tests, still zero UI code |
| 3 | Automation CLI (`commander`, table in PRD §7.7) built on the engine | `collection run` / `request run` work headlessly from a plain terminal with correct exit codes |
| 4 | Ink TUI, read-only first (list + detail + send + response) | No editing yet — this is a read-only milestone |
| 5 | Inline editing in TUI, writes back to YAML | Edits round-trip correctly to disk |
| 6 | Environment switching in TUI | `$var` substitution visibly changes with `Tab` |
| 7 | Response history (SQLite) + timeline view | History survives restart; deleting the DB doesn't lose requests |
| 8 | Polish pass: error states, empty states, README + demo GIF | All error-handling requirements in §12 of the PRD are demonstrably handled |

Each step must be **individually committable and individually demoable**.
If asked to jump ahead (e.g. "let's add folder navigation while we're
in here"), decline and point to the backlog in §4 below instead.

---

## 4. Explicit non-goals — do not implement these in v1

If a task seems to require one of these, stop and flag it rather than
quietly building it in:

- OpenAPI / Postman / Insomnia import (deferred to v1.1)
- Nested folder navigation in the TUI (flat list only, folders are
  visual grouping by path, not real navigation)
- Multipart/binary request bodies
- Theming or keybind customization
- Request chaining (response A → request B)
- Pre-request/test scripting sandbox (the `expect` contract block is
  the intentional lighter alternative — do not build a JS sandbox)
- GraphQL / gRPC / WebSocket support
- Team/cloud sync, login, hosted workspace of any kind

If something on this list feels essential mid-build, the correct action
is to **write it down as a v1.1 backlog item**, not implement it.

---

## 5. Tech stack (do not substitute without discussion)

| Layer | Choice | Notes |
|---|---|---|
| TUI | Ink (React for CLIs) | `ink-select-input`, `ink-text-input`, `ink-spinner` |
| CLI | `commander` | Subcommand shape must mirror PRD §7.7 exactly |
| HTTP | native `fetch` (Node 18+) | No axios/got/node-fetch — no extra HTTP dependency |
| YAML | `js-yaml` | Read/write for requests & environments |
| Schema validation | `ajv` | Powers `expect.schema` |
| History storage | `better-sqlite3` | Append-only, local file, no server |
| Testing | `vitest` | Unit + integration |
| Language | TypeScript, `strict: true` from day one | No `any` used to bypass strictness |

---

## 6. File/data formats — keep schemas exactly as specified

- Request file schema, `auth.type` values (`none`, `bearer`, `basic`,
  `apikey`), and `body` types (`json`, `form`, `raw`, `none`) must match
  PRD §7.1 exactly. Multipart/binary body types are explicitly deferred
  — do not add a `multipart` body type in v1.
- Collection layout (`collection.yml`, `environments/`, `requests/`,
  `schemas/`) must match PRD §7.3.
- `$var` substitution applies to `url`, `headers`, `body`, and `auth`
  fields at send time — no more, no less.
- Every CLI command must support `--json`, emitting exactly one
  `{ status, data, errors }` envelope — this format must be identical
  across every subcommand.

---

## 7. Error handling requirements (apply from step 1 onward, not just step 8)

- Malformed YAML → clear error naming the file and line number. Never a
  silent crash or a raw stack trace surfaced to the user.
- A referenced-but-undefined `$var` → explicit warning; the request
  still sends with the literal `$var` string left in place, and this
  must be visibly flagged in the response output (TUI pane or CLI JSON).
- Network failure/timeout is a distinct state from a valid HTTP error
  response (see architecture rule #5).
- `collection run` with any failure (request or contract) → nonzero
  exit code; `--json` output must list exactly which request(s) failed
  and why.

---

## 8. Testing expectations

- Unit tests for the core engine (`$var` substitution, YAML parsing,
  contract validation) are highest priority — write these first, they
  are the cheapest tests that catch the most bugs.
- Integration tests for CLI subcommands run against a local mock HTTP
  server (`msw` or a tiny Express server), not against the real network.
- The TUI itself only needs a scripted manual checklist per release —
  don't over-invest in Ink component unit tests at the expense of core
  engine coverage.
- Do not mark a build-plan step "done" without the tests for that step
  passing.

---

## 9. Open questions to resolve early, not silently assume

These are called out in PRD §15 as decisions to make *before* relevant
build steps, not to be silently decided mid-implementation:

1. Does `expect.schema` support inline schemas as well as file
   references? (PRD leans: support both — decide before step 2.)
2. History retention: cap row count/age per request, or unbounded?
   (PRD leans: cap at N most recent per request, configurable.)
3. Is `collection.yml` required, or does a bare directory of request
   YAMLs work in a browse-only mode? (PRD leans: support browse-only.)

If a build step touches one of these and no decision has been recorded,
stop and surface the question rather than guessing.

---

## 10. Definition of done for the MVP demo (PRD §14)

Before declaring v1 "done," all of the following must work end-to-end
from a clean checkout:

1. Create a collection, hand-write (or `request create`) 3–4 requests,
   send them from the TUI, see correctly rendered responses.
2. Switch environments and confirm `$var` substitution actually changes
   the request sent (not just displayed).
3. Set an `expect` block on one request; show it pass, then show it
   correctly reported as a contract failure (broken API or different
   environment).
4. Run `collection run` from a plain terminal (no TUI) and get a
   correct exit code plus `--json` output.
5. README has an honest "Why not Postman / Newman / Bruno" section —
   this is a stated deliverable, not optional polish.

---

## 11. Working agreement for agents

- Prefer small, individually-demoable commits that map to the build
  plan steps above.
- When in doubt about scope, check §4 (non-goals) before adding
  anything.
- Never introduce a new runtime dependency not listed in §5 without
  calling it out explicitly and explaining why the existing stack
  doesn't cover it.
- Treat request-ID path validation (§2.4) as security-critical code —
  add tests specifically for `..`, absolute paths, and hidden segments.
