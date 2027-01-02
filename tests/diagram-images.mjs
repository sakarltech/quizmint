// Flagged raster illustration path: charging, SVG fallback and refunds.
// Run: node tests/diagram-images.mjs (needs dev dependencies installed).
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync, readdirSync} from 'node:fs';
import {createRequire} from 'node:module';
const require = createRequire(import.meta.url), {build} = createRequire(require.resolve('wrangler/package.json'))('esbuild');
const sql = new DatabaseSync(':memory:');
sql.exec(readdirSync('drizzle').filter(f => f.endsWith('.sql')).sort().map(f => readFileSync('drizzle/' + f, 'utf8')).join('\n').replaceAll('--> statement-breakpoint', ''));
class Statement { constructor(query) { this.query = query; this.values = []; } bind(...v) { this.values = v; return this; } async first() { return sql.prepare(this.query).get(...this.values) || null; } async run() { return sql.prepare(this.query).run(...this.values); } }
globalThis.__diagramImageEnv = {DB: {prepare: q => new Statement(q), batch: async qs => { sql.exec('BEGIN'); try { const out = qs.map(q => sql.prepare(q.query).run(...q.values)); sql.exec('COMMIT'); return out; } catch (e) { sql.exec('ROLLBACK'); throw e; } }}, OPENAI_API_KEY: 'test-only', QUIZMINT_DIAGRAM_IMAGES: '1'};
const plugin = {name: 'env', setup(b) { b.onResolve({filter: /^cloudflare:workers$/}, () => ({path: 'env', namespace: 'test'})); b.onLoad({filter: /.*/, namespace: 'test'}, () => ({contents: 'export const env=globalThis.__diagramImageEnv', loader: 'js'})); }};
await build({entryPoints: ['app/api/account/route.ts', 'app/api/ai/diagram/route.ts'], outbase: '.', outdir: '.sites-runtime/diagram-image-tests', bundle: true, platform: 'node', format: 'esm', outExtension: {'.js': '.mjs'}, plugins: [plugin]});
const account = await import('../.sites-runtime/diagram-image-tests/app/api/account/route.mjs');
const api = await import('../.sites-runtime/diagram-image-tests/app/api/ai/diagram/route.mjs');

const root = 'https://example.test';
const req = (path, data, cookie) => new Request(root + path, {method: 'POST', headers: {Origin: root, 'Content-Type': 'application/json', ...(cookie ? {cookie} : {})}, body: JSON.stringify(data)});
const registration = await account.POST(req('/api/account', {action: 'register', email: 'images@example.test', password: 'safe-test-password-123'}));
assert.equal(registration.status, 200);
const cookie = registration.headers.get('set-cookie').split(';')[0];
const free = () => sql.prepare('SELECT free_remaining FROM ai_wallets WHERE user_id=(SELECT id FROM creator_users WHERE email=?)').get('images@example.test').free_remaining;

const illustration = {type: 'illustration', title: 'A friendly tree', description: 'A simple cartoon tree.', elements: [{kind: 'ellipse', x: 160, y: 70, width: 160, height: 140, d: '', text: '', fill: 'mint', stroke: 'ink'}]};
const input = {prompt: 'Which part of a tree takes up water?', options: ['Roots', 'Leaves', 'Bark', 'Fruit'], request: 'Draw a friendly cartoon tree with trunk and roots.'};
let imageMode = 'ok', textMode = 'ok', imageCalls = 0, textCalls = 0;
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, opts) => {
  if (String(url).includes('/images/generations')) {
    imageCalls++;
    const payload = JSON.parse(opts.body);
    assert.equal(payload.model, 'gpt-image-1'); assert.equal(payload.quality, 'low');
    return imageMode === 'ok' ? Response.json({data: [{b64_json: 'iVBORw0KGgo='}]}) : Response.json({error: {code: 'server_error'}}, {status: 500});
  }
  textCalls++;
  return textMode === 'ok'
    ? Response.json({status: 'completed', output: [{content: [{type: 'output_text', text: JSON.stringify({diagram: illustration})}]}], usage: {input_tokens: 500, output_tokens: 800}})
    : Response.json({error: 'failure'}, {status: 500});
};

// Image success: three credits, no text-model call.
let r = await api.POST(req('/api/ai/diagram', input, cookie));
assert.equal(r.status, 200);
const image = (await r.json()).diagram;
assert.equal(image.type, 'image'); assert.equal(image.src, 'data:image/png;base64,iVBORw0KGgo=');
assert.equal(free(), 17, 'illustrated diagram charges three credits');
assert.deepEqual([imageCalls, textCalls], [1, 0]);

// Image failure falls back to the SVG path for exactly one credit.
imageMode = 'fail';
r = await api.POST(req('/api/ai/diagram', input, cookie));
assert.equal(r.status, 200);
assert.deepEqual((await r.json()).diagram, illustration);
assert.equal(free(), 16, 'fallback diagram charges one credit, not three');

// Both paths failing refunds everything.
textMode = 'fail';
r = await api.POST(req('/api/ai/diagram', input, cookie));
assert.equal(r.status, 400);
assert.equal(free(), 16, 'failed diagram charges nothing');

// Insufficient balance for an illustrated diagram: 402 before any provider call.
textMode = 'ok'; imageMode = 'ok';
sql.prepare('UPDATE ai_wallets SET free_remaining=2 WHERE user_id=(SELECT id FROM creator_users WHERE email=?)').run('images@example.test');
const callsBefore = imageCalls + textCalls;
r = await api.POST(req('/api/ai/diagram', input, cookie));
assert.equal(r.status, 402);
assert.match((await r.json()).error, /3 question credits/);
assert.equal(imageCalls + textCalls, callsBefore, 'no provider cost without entitlement');

// Flag off: explicit requests use the SVG path at one credit, as before.
globalThis.__diagramImageEnv.QUIZMINT_DIAGRAM_IMAGES = '0';
sql.prepare('UPDATE ai_wallets SET free_remaining=5 WHERE user_id=(SELECT id FROM creator_users WHERE email=?)').run('images@example.test');
const imagesBefore = imageCalls;
r = await api.POST(req('/api/ai/diagram', input, cookie));
assert.equal(r.status, 200);
assert.deepEqual((await r.json()).diagram, illustration);
assert.equal(free(), 4, 'flag off charges one credit');
assert.equal(imageCalls, imagesBefore, 'flag off never calls the images API');

globalThis.fetch = realFetch;
sql.close();
console.log('Passed: illustrated diagrams charge three credits, SVG fallback charges one, total failure refunds, insufficient balance is 402 with no provider call, flag off preserves one-credit SVG behaviour.');
