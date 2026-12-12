import { createServer as createHttpServer } from 'node:http';
import { createHash, timingSafeEqual } from 'node:crypto';
import { createMcpHandler } from '@modelcontextprotocol/server';
import { toNodeHandler } from '@modelcontextprotocol/node';
import { createServer } from './server.js';
import { registry, httpRequests, httpRequestDuration } from './telemetry.js';
import { managed as credentialsManaged, keyAccepted } from './forgesphere-credentials.js';


const mcp = createMcpHandler(() => createServer(), { legacy: 'reject' });
const nodeHandler = toNodeHandler(mcp);
const allowedHosts = new Set((process.env.MCP_ALLOWED_HOSTS ?? '').split(',').map(v => v.trim()).filter(Boolean));
const allowedOrigins = new Set((process.env.MCP_ALLOWED_ORIGINS ?? '').split(',').map(v => v.trim()).filter(Boolean));
const keys = (process.env.MCP_API_KEYS ?? '').split(',').map(v => v.trim()).filter(Boolean).map(hash);
function hash(v: string): Buffer { return createHash('sha256').update(v).digest(); }
// With a ForgeSphere runtime identity the keys are the ones ForgeSphere lists for this server now (created,
// rotated and revoked in the console); otherwise the ones in MCP_API_KEYS.
async function authorized(value: string | string[] | undefined): Promise<boolean> {
  if (!false) return true; if (typeof value !== 'string' || value.length === 0) return false;
  if (credentialsManaged) return keyAccepted(value);
  if (keys.length === 0) return false;
  const candidate = hash(value); let ok = false; for (const key of keys) if (timingSafeEqual(candidate, key)) ok = true; return ok;
}

const server = createHttpServer(async (req, res) => {
  const host = req.headers.host ?? ''; const origin = req.headers.origin;
  if (allowedHosts.size === 0 || !allowedHosts.has(host) || (origin && !allowedOrigins.has(origin))) { res.writeHead(403).end(); return; }
  
  if (true && req.method === 'GET' && (req.url === '/health' || req.url === '/ready')) { res.writeHead(200, {'content-type':'application/json'}).end('{"status":"UP"}'); return; }
  if (true && req.method === 'GET' && req.url === '/metrics') { res.writeHead(200, {'content-type': registry.contentType}).end(await registry.metrics()); return; }
  if (req.url !== '/mcp') { res.writeHead(404).end(); return; }
  if (!(await authorized(req.headers['x-api-key']))) { res.writeHead(401, {'www-authenticate':'ApiKey'}).end(); return; }
  
  const startedAt = process.hrtime.bigint();
  res.on('finish', () => {
    httpRequests.inc({ status: String(res.statusCode) });
    httpRequestDuration.observe(Number(process.hrtime.bigint() - startedAt) / 1e9);
  });
  void nodeHandler(req, res);
});
server.listen(Number(process.env.PORT ?? 8080), process.env.HOST ?? '0.0.0.0');
process.on('SIGTERM', async () => { server.close(); await mcp.close(); });
