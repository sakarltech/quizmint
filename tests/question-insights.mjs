import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {build}=createRequire(require.resolve('wrangler/package.json'))('esbuild');
const bundle=await build({entryPoints:['lib/question-insights.ts'],bundle:true,platform:'node',format:'esm',write:false});
const {questionInsights}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const item = (prompt, correct, isCorrect) => ({prompt, options:['A','B','C','D'], correct, isCorrect});
const result = feedback => ({result:JSON.stringify({feedback})});
const insights = questionInsights([
 result([item('Same question', 0, false), item('Other question', 0, true)]),
 result([item('Same question', 0, true)]),
 result([item('Same question', 1, false)]),
 {result:'invalid'},
]);
assert.deepEqual(insights, [
 {prompt:'Same question',responses:1,incorrect:1,correct:0,percentCorrect:0},
 {prompt:'Same question',responses:2,incorrect:1,correct:1,percentCorrect:50},
 {prompt:'Other question',responses:1,incorrect:0,correct:1,percentCorrect:100},
]);
console.log('Question insights separate edited questions and ignore invalid historical results.');
