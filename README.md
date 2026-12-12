# Product Catalog MCP

Generated with the stable MCP TypeScript SDK 2.4.0 for protocol 2026-07-28.

Run `npm install && npm run build && npm start`. Diagnostics use stderr for stdio safety.

## Testing

Run `npm test` for the generated Vitest suite. For CI reports, run `npm test -- --reporter=junit --outputFile.junit=test-results.xml --coverage --coverage.reporter=lcov --coverage.reporter=text-summary`. The HTTP protocol tests exercise a spawned server process; V8 coverage measures modules imported in the Vitest worker, including the catalog and server modules exercised by unit tests, but does not include the spawned HTTP process.

## Environment variables

Set these before starting the server (see `.env.example` for the blank list).

| Variable | Required for | Where it comes from |
| --- | --- | --- |
| `UPSTREAM_BASE_URL` | Every HTTP-bound tool | The target API's base URL (https://dummyjson.com). |
| `MCP_API_KEYS` | Clients calling this server | Comma-separated keys you issue to your own MCP clients. |

## Resources and completions

Some resources are read from the target API each time they are requested (`GET` only), through the same credentials, timeout, retry and circuit breaker as the tools.

| Variable | Required | Meaning |
| --- | --- | --- |
| `RESOURCE_MAX_BYTES` | No (default `1048576`) | The most bytes one resource read may return. A larger answer is refused, not cut short. |

- A value in a resource URI is percent-decoded once, then encoded again for the request path. A broken escape, a value of `.` or `..`, or one that decodes to such a value, is refused before the target API is called.
- When the server hides error details, a failed read answers only "Resource read failed".
- Resource reads are never cached by clients (`ttlMs` is 0) and are private to the caller.

Completion values are the fixed lists written in the definition. The server filters them by what the client has typed (a case-insensitive prefix), returns at most 100, and reports the total. It does not call the target API to complete a value.

Subscriptions (`subscriptions/listen`) are not generated: they need a source of change events that a request/response API does not give.

## Credentials managed in ForgeSphere

When the deployment sets `FORGESPHERE_CREDENTIALS_URL`, `FORGESPHERE_RUNTIME_CLIENT_ID` and
`FORGESPHERE_RUNTIME_CLIENT_SECRET` (shown on the server's Credentials page in ForgeSphere), the server asks
ForgeSphere for its credentials instead of reading them from the environment:

- **Access keys** are the ones created on that page. A key you create works at once; a key you rotate or revoke
  stops working within a few seconds. `MCP_API_KEYS` is not read.
- **The upstream credential** is the one ForgeSphere found for the API this server was made from (the Apigee
  app that may call the proxy, or the client of the generated microservice). `UPSTREAM_*` values are used only
  when ForgeSphere has none.

The server keeps ForgeSphere's answer for the few seconds ForgeSphere says. If ForgeSphere cannot be reached it
keeps using the last answer for at most a minute more, then refuses access keys rather than trust an answer
that may be out of date. Without these three settings the server works from the environment as described above.
