// Generate branded diagram samples: node scripts/diagram-samples.mjs [outDir]
// Default outDir is ~/workspace/quizmint-diagram-samples. Imports the real
// template renderer (Node >=22 type stripping), so samples never drift
// from production output. If OPENAI_API_KEY is set, also generates one
// raster illustration sample via lib/diagram-image.ts (this costs money);
// without a key that sample is skipped.
import {mkdirSync, writeFileSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {basicDiagramSvg} from '../lib/diagram-svg.ts';

const outDir = process.argv[2] || join(homedir(), 'workspace', 'quizmint-diagram-samples');
mkdirSync(outDir, {recursive: true});

const samples = [
  ['counting-apples', {type: 'counting', title: 'Count the apples', description: 'Seven red apples and three green apples in two groups.', total: 0, items: [
    {label: 'Red apples', value: 7, shape: 'circle', colour: 'coral'},
    {label: 'Green apples', value: 3, shape: 'circle', colour: 'mint'}]}],
  ['shapes', {type: 'shapes', title: 'Name the shapes', description: 'A yellow circle, a purple square, a mint triangle and a coral star.', total: 0, items: [
    {label: 'Circle', value: 0, shape: 'circle', colour: 'amber'},
    {label: 'Square', value: 0, shape: 'square', colour: 'blue'},
    {label: 'Triangle', value: 0, shape: 'triangle', colour: 'mint'},
    {label: 'Star', value: 0, shape: 'star', colour: 'coral'}]}],
  ['fraction-three-quarters', {type: 'fractions', title: 'Three quarters', description: 'A bar split into four equal parts with three parts shaded.', total: 4, items: [
    {label: '3 of 4 equal parts are shaded', value: 3, shape: 'square', colour: 'blue'}]}],
  ['bars-rainfall', {type: 'bars', title: 'Rainfall this week (mm)', description: 'Bar chart of rainfall: Monday 12, Tuesday 30, Wednesday 8, Thursday 22 and Friday 17 millimetres.', total: 0, items: [
    {label: 'Monday', value: 12, shape: 'square', colour: 'blue'},
    {label: 'Tuesday', value: 30, shape: 'square', colour: 'mint'},
    {label: 'Wednesday', value: 8, shape: 'square', colour: 'amber'},
    {label: 'Thursday', value: 22, shape: 'square', colour: 'coral'},
    {label: 'Friday', value: 17, shape: 'square', colour: 'blue'}]}],
  ['flow-water-cycle', {type: 'flow', title: 'The water cycle', description: 'Four steps: evaporation, condensation, precipitation and collection.', total: 0, items: [
    {label: 'Evaporation: water rises as vapour', value: 0, shape: 'circle', colour: 'blue'},
    {label: 'Condensation: clouds form', value: 0, shape: 'circle', colour: 'mint'},
    {label: 'Precipitation: rain falls', value: 0, shape: 'circle', colour: 'amber'},
    {label: 'Collection: rivers and seas fill', value: 0, shape: 'circle', colour: 'coral'}]}],
];

const figures = [];
for (const [name, diagram] of samples) {
  writeFileSync(join(outDir, name + '.svg'), basicDiagramSvg(diagram) + '\n');
  figures.push(`<figure><img src="${name}.svg" alt="${diagram.description}"><figcaption>${name}.svg</figcaption></figure>`);
  console.log('wrote', join(outDir, name + '.svg'));
}

if (process.env.OPENAI_API_KEY) {
  const {generateIllustrationImage} = await import('../lib/diagram-image.ts');
  const src = await generateIllustrationImage({
    apiKey: process.env.OPENAI_API_KEY,
    request: 'A friendly labelled diagram of a plant showing roots, stem, leaves and flower.',
    question: 'Which part of a plant takes up water from the soil?',
    model: process.env.OPENAI_IMAGE_MODEL,
    quality: process.env.OPENAI_IMAGE_QUALITY,
  });
  if (src.startsWith('data:image/png;base64,')) {
    writeFileSync(join(outDir, 'illustration-plant.png'), Buffer.from(src.slice('data:image/png;base64,'.length), 'base64'));
    figures.push('<figure><img src="illustration-plant.png" alt="AI-generated plant illustration"><figcaption>illustration-plant.png</figcaption></figure>');
    console.log('wrote', join(outDir, 'illustration-plant.png'));
  } else console.log('image sample returned a URL instead of PNG data:', src);
} else {
  console.log('OPENAI_API_KEY not set: skipping raster illustration sample.');
}

writeFileSync(join(outDir, 'index.html'),
  `<!doctype html><meta charset="utf-8"><title>QuizMint diagram samples</title>` +
  `<style>body{font-family:system-ui,sans-serif;background:#f6f2ff;margin:32px}figure{margin:0 0 32px}img{max-width:640px;width:100%;height:auto}figcaption{color:#5b7183;margin-top:8px}</style>` +
  `<h1>QuizMint diagram samples</h1>${figures.join('\n')}\n`);
console.log('wrote', join(outDir, 'index.html'));
