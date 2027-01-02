// Branded template renderer, image diagram validation and the image
// generation request shape. Run: node tests/diagram-svg.mjs
import assert from 'node:assert/strict';
import {basicDiagramSvg, escapeXml} from '../lib/diagram-svg.ts';
import {validateDiagram, MAX_DIAGRAM_IMAGE_SRC} from '../lib/diagrams.ts';
import {generateIllustrationImage, illustrationPrompt, DIAGRAM_IMAGE_CREDITS} from '../lib/diagram-image.ts';

const item = (label, value, shape = 'circle', colour = 'mint') => ({label, value, shape, colour});
const base = {title: 'Title', description: 'Description', total: 0};

// Escaping: markup in any text field must never reach the SVG raw.
assert.equal(escapeXml(`<a href="x">&'</a>`), '&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;');
const hostile = basicDiagramSvg({...base, type: 'counting', title: '<script>alert(1)</script>', description: '"><svg onload=x>', items: [item('<img src=x onerror=alert(1)>', 2)]});
assert.ok(!hostile.includes('<script>') && !hostile.includes('<img') && !hostile.includes('onload=x>'), 'diagram text is escaped');
assert.ok(hostile.includes('&lt;script&gt;'));

// Each basic type renders a branded, self-contained SVG.
const rendered = {
  counting: basicDiagramSvg({...base, type: 'counting', items: [item('Red apples', 7, 'circle', 'coral'), item('Green apples', 0)]}),
  shapes: basicDiagramSvg({...base, type: 'shapes', items: [item('Circle', 0, 'circle', 'amber'), item('Star', 0, 'star', 'blue')]}),
  fractions: basicDiagramSvg({...base, type: 'fractions', total: 4, items: [item('Shaded', 3, 'square', 'blue')]}),
  bars: basicDiagramSvg({...base, type: 'bars', items: [item('Monday', 12, 'square', 'blue'), item('Tuesday', 30, 'square', 'mint')]}),
  flow: basicDiagramSvg({...base, type: 'flow', items: [item('Evaporation', 0), item('Condensation', 0), item('Precipitation', 0)]}),
};
for (const [type, svg] of Object.entries(rendered)) {
  assert.ok(svg.startsWith('<svg ') && svg.endsWith('</svg>'), type + ' is a complete SVG');
  assert.ok(svg.includes('<title>Title</title>') && svg.includes('<desc>Description</desc>'), type + ' carries title/description');
  assert.ok(svg.includes('#7c3aed') && svg.includes('#123c4c'), type + ' uses the QuizMint palette');
  assert.ok(!svg.includes('<image') && !svg.includes('href='), type + ' has no external assets');
}
assert.ok(rendered.counting.includes('>7<') && rendered.counting.includes('>0<'), 'counting value badges, including zero groups');
assert.ok(rendered.bars.includes('>12<') && rendered.bars.includes('>30<'), 'bar value badges');
assert.ok(rendered.flow.includes('>1<') && rendered.flow.includes('>2<') && rendered.flow.includes('>3<'), 'numbered flow steps');
assert.equal(basicDiagramSvg({...base, type: 'bars', items: [item('Monday', 12)]}), basicDiagramSvg({...base, type: 'bars', items: [item('Monday', 12)]}), 'rendering is deterministic');

// Fraction segments: one per part, filled count equals the shaded value.
const segments = rendered.fractions.match(/class="fraction-segment/g) || [];
const filled = rendered.fractions.match(/class="fraction-segment fraction-filled"/g) || [];
assert.equal(segments.length, 4, 'fraction renders total segments');
assert.equal(filled.length, 3, 'fraction fills the shaded segments');
assert.ok(rendered.fractions.includes('>3/4<'), 'fraction label badge');
const twelfths = basicDiagramSvg({...base, type: 'fractions', total: 12, items: [item('Shaded', 12)]});
assert.equal((twelfths.match(/class="fraction-segment/g) || []).length, 12);
assert.equal((twelfths.match(/fraction-filled/g) || []).length, 12);

// Image diagram validation.
const png = {type: 'image', title: 'A plant', description: 'Labelled plant diagram.', src: 'data:image/png;base64,iVBORw0KGgo='};
assert.deepEqual(validateDiagram(png), png);
assert.equal(validateDiagram({...png, src: 'https://example.test/plant.png'}).src, 'https://example.test/plant.png');
for (const src of ['http://example.test/plant.png', 'javascript:alert(1)', 'data:image/svg+xml;base64,PHN2Zz4=', 'data:image/png;base64,<script>', '', 'data:image/png;base64,' + 'A'.repeat(MAX_DIAGRAM_IMAGE_SRC)])
  assert.throws(() => validateDiagram({...png, src}), 'rejects src: ' + src.slice(0, 40));
assert.throws(() => validateDiagram({...png, title: ''}));
assert.throws(() => validateDiagram({...png, description: 'x'.repeat(501)}));

// Image generation: prompt wrapper and request shape (fetch stubbed).
assert.equal(DIAGRAM_IMAGE_CREDITS, 3);
const prompt = illustrationPrompt('Draw a plant.', 'Which part takes up water?');
for (const phrase of ['flat vector', 'lilac', 'white', 'Do not reveal', 'No photorealism', 'Draw a plant.', 'Which part takes up water?'])
  assert.ok(prompt.includes(phrase), 'prompt includes: ' + phrase);
const realFetch = globalThis.fetch;
let seen;
globalThis.fetch = async (url, opts) => { seen = {url, opts}; return Response.json({data: [{b64_json: 'iVBORw0KGgo='}]}); };
assert.equal(await generateIllustrationImage({apiKey: 'test-key', request: 'Draw a plant.', question: 'Q?'}), 'data:image/png;base64,iVBORw0KGgo=');
assert.equal(seen.url, 'https://api.openai.com/v1/images/generations');
const payload = JSON.parse(seen.opts.body);
assert.deepEqual([payload.model, payload.size, payload.quality, payload.output_format, payload.n], ['gpt-image-1', '1024x1024', 'low', 'png', 1]);
globalThis.fetch = async () => Response.json({error: {code: 'rate_limit_exceeded'}}, {status: 429});
await assert.rejects(() => generateIllustrationImage({apiKey: 'test-key', request: 'Draw a plant.', question: ''}));
globalThis.fetch = async () => Response.json({data: [{}]});
await assert.rejects(() => generateIllustrationImage({apiKey: 'test-key', request: 'Draw a plant.', question: ''}));
globalThis.fetch = realFetch;

console.log('Passed: SVG escaping, all basic types render branded templates, fraction segments, image diagram validation, illustration prompt and images API request shape.');
