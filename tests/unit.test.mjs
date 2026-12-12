import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { prompts, resources, tools } from '../dist/catalog.js';
import { invokeToolForTest } from '../dist/server.js';
describe('generated MCP catalog module', () => {
  it('exposes a tools/resources/prompts catalog', () => {
    expect(Array.isArray(tools)).toBe(true);
    expect(Array.isArray(resources)).toBe(true);
    expect(Array.isArray(prompts)).toBe(true);
  });
  for (const name of ["server_time"]) it('invokes builtin tool ' + name, async () => {
    await invokeToolForTest(name, { name: 'ForgeSphere' });
  });
  afterAll(() => console.log('verified generated MCP catalog module'));
});

// Automatic retries are limited to safe methods (GET, HEAD) and transient failures. A write is never
// repeated, because a lost response does not mean the upstream did not apply it.
describe('generated upstream retry policy', () => {
  process.env.UPSTREAM_API_KEY ??= 'test-key';
  for (const [name, method] of [['retry_probe_get', 'GET'], ['retry_probe_head', 'HEAD'], ['retry_probe_post', 'POST']]) {
    tools.push({ name, bindingType: 'HTTP', inputSchema: {},
      http: { method, path: '/retry-probe', pathParams: [], query: [], headers: [], bodyArg: null } });
  }
  afterEach(() => vi.unstubAllGlobals());
  const stubFetch = (script) => {
    let calls = 0;
    vi.stubGlobal('fetch', async () => {
      calls++;
      const step = script.shift() ?? 200;
      if (step === 'network') throw new TypeError('fetch failed');
      return new Response(step === 200 ? '{"ok":true}' : 'failure', { status: step });
    });
    return () => calls;
  };
  it('retries a GET after transient failures', async () => {
    const calls = stubFetch([503, 503, 200]);
    await invokeToolForTest('retry_probe_get', {});
    expect(calls()).toBe(3);
  });
  it('retries a GET after a network error', async () => {
    const calls = stubFetch(['network', 200]);
    await invokeToolForTest('retry_probe_get', {});
    expect(calls()).toBe(2);
  });
  it('retries a HEAD after a transient failure', async () => {
    const calls = stubFetch([502, 200]);
    await invokeToolForTest('retry_probe_head', {});
    expect(calls()).toBe(2);
  });
  it('does not retry a permanent 4xx', async () => {
    const calls = stubFetch([404, 200]);
    await expect(invokeToolForTest('retry_probe_get', {})).rejects.toThrow();
    expect(calls()).toBe(1);
  });
  it('never repeats a write', async () => {
    const calls = stubFetch([503, 200]);
    await expect(invokeToolForTest('retry_probe_post', {})).rejects.toThrow();
    expect(calls()).toBe(1);
  });
});
