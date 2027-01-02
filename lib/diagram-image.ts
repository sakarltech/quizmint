// Raster illustration generation via the OpenAI images API. Dependency-free
// (global fetch only) so samples/tests can import it from plain Node.
// Callers pass model/quality from server settings; env vars are not read
// here because production settings come from platform bindings, not
// process.env. Defaults: OPENAI_IMAGE_MODEL=gpt-image-1,
// OPENAI_IMAGE_QUALITY=low (see docs/diagram-images.md for cost notes).
export const DIAGRAM_IMAGE_CREDITS = 3;

export function illustrationPrompt(request: string, question: string): string {
  return [
    'Create a single flat vector-style educational illustration for a classroom quiz question.',
    'Style: clean flat vector shapes with soft rounded corners, friendly and playful, suitable for school students.',
    'Colour palette: lilac and lavender backgrounds, vivid purple, mint green, warm yellow, deep teal-navy outlines and text.',
    'Background: plain white. Composition: one clear central subject, generous margins, nothing cropped.',
    'Labels: only short, large, clearly legible labels where they help understanding; spell every label correctly.',
    'Accuracy: depict quantities, parts and sequence exactly as requested; do not invent measurements or extra objects.',
    'Do not reveal, highlight or hint at the correct answer. No photorealism, no photographs, no 3D render, no watermark, no logo, no decorative text.',
    `Illustration requested by the teacher: ${request.trim()}`,
    question.trim() ? `Quiz question it supports (context only, do not answer it): ${question.trim()}` : '',
  ].filter(Boolean).join('\n');
}

export async function generateIllustrationImage({apiKey, request, question, model, quality}: {
  apiKey: string; request: string; question: string; model?: string; quality?: string;
}): Promise<string> {
  const response = await fetch('https://api.openai.com/v1/images/generations', {
    method: 'POST',
    headers: {Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json'},
    body: JSON.stringify({
      model: model || 'gpt-image-1',
      prompt: illustrationPrompt(request, question),
      size: '1024x1024',
      quality: quality || 'low',
      output_format: 'png',
      n: 1,
    }),
    signal: AbortSignal.timeout(120000),
  });
  if (!response.ok) {
    // Provider error bodies can echo submitted content; log status/code only.
    const body: any = await response.json().catch(() => null);
    const code = body?.error?.code || body?.error?.type;
    console.warn('Diagram image generation failed', {status: response.status, code: typeof code === 'string' && /^[a-z_]{1,64}$/.test(code) ? code : 'unknown'});
    throw Error('Illustration generation failed.');
  }
  const result: any = await response.json();
  const image = result?.data?.[0];
  if (typeof image?.b64_json === 'string' && image.b64_json) return 'data:image/png;base64,' + image.b64_json;
  if (typeof image?.url === 'string' && image.url.startsWith('https://')) return image.url;
  throw Error('Illustration generation returned no image.');
}
