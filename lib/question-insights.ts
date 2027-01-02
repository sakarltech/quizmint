/** Summarise saved submission snapshots without mixing edited question versions. */
export function questionInsights(attempts: {result?: string}[]) {
 const groups = new Map<string, {prompt:string; responses:number; incorrect:number}>();
 for (const attempt of attempts) {
  let feedback: unknown;
  try { feedback = JSON.parse(attempt.result || '').feedback; } catch { continue; }
  if (!Array.isArray(feedback)) continue;
  for (const item of feedback) {
   if (!item || typeof item.prompt !== 'string' || !Array.isArray(item.options) || typeof item.isCorrect !== 'boolean') continue;
   const key = JSON.stringify([item.prompt, item.options, item.correct]);
   const group = groups.get(key) || {prompt:item.prompt, responses:0, incorrect:0};
   group.responses++;
   if (!item.isCorrect) group.incorrect++;
   groups.set(key, group);
  }
 }
 return [...groups.values()].map(g=>({...g,correct:g.responses-g.incorrect,percentCorrect:g.responses?Math.round((g.responses-g.incorrect)/g.responses*100):0})).sort((a,b) => b.incorrect / b.responses - a.incorrect / a.responses || b.responses - a.responses || a.prompt.localeCompare(b.prompt));
}
