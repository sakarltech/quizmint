# Diagram quality: branded templates and optional AI illustrations

Prototype on `feature/diagram-quality`. Two parts: a branded template
renderer that is always on, and a raster illustration path that is off
unless explicitly enabled.

## Branded template renderer (always on)

`lib/diagram-svg.ts` exports `basicDiagramSvg(diagram)`, a pure,
dependency-free function turning a basic diagram (counting, shapes,
fractions, bars, flow) into a polished SVG string: lilac/lavender
gradient card, vivid purple/mint/yellow palette, deep teal-navy text,
white cards with soft shadows, value badges, numbered flow steps with
chevron connectors, bar tracks with gridlines and value badges, a
segmented rounded fraction bar with a fraction badge, counting groups
and shapes in cards. All text is XML-escaped in the generator, so
`components/question-diagram.tsx` inlines the string and puts the
accessible name (`title. description`) on the wrapper. Illustration
(element-list) rendering is unchanged. Note the counting badge and
fraction badge show the value, so a diagram can reveal a "how many /
what fraction" answer; creators preview diagrams before saving, but
consider whether badges should be optional.

Samples: `node scripts/diagram-samples.mjs` writes one SVG per basic
type plus an `index.html` contact sheet to
`~/workspace/quizmint-diagram-samples/` (override with an argument).

## Optional AI illustrations (flagged off)

When a creator makes an explicit diagram request **and**
`QUIZMINT_DIAGRAM_IMAGES=1`, `app/api/ai/diagram/route.ts` first tries
`lib/diagram-image.ts`: an OpenAI images call (`gpt-image-1` by
default, 1024×1024, low quality) wrapped in a classroom prompt (flat
vector style, QuizMint palette, white background, clear labels, no
answer reveal, no photorealism). The result is a new diagram variant
`{type:'image', title, description, src}` validated in
`lib/diagrams.ts` (PNG data URL up to 2.8M characters, or an HTTPS URL
up to 2048 characters) and rendered as an `<img>`. Any failure falls
back to the existing SVG illustration path.

Charging: an illustrated diagram costs `DIAGRAM_IMAGE_CREDITS` (3,
override with `QUIZMINT_DIAGRAM_IMAGE_CREDITS`, clamped 1–10) instead
of one credit; Unlimited subscribers and administrators stay free.
There is no partial-refund mechanism, so on fallback the route refunds
the image reservation in full and re-reserves one credit — a fallback
diagram is charged exactly one credit, a failed one nothing, and if
the re-reservation loses a race the creator is charged nothing and
asked to retry.

Environment (server-side only):

- `QUIZMINT_DIAGRAM_IMAGES=1` — enable the image path (default off;
  behaviour is unchanged when off).
- `QUIZMINT_DIAGRAM_IMAGE_CREDITS` — credits per illustrated diagram.
- `OPENAI_IMAGE_MODEL` — default `gpt-image-1`.
- `OPENAI_IMAGE_QUALITY` — default `low`.

## Cost notes (estimates — verify before enabling)

`gpt-image-1` at low quality, 1024×1024, is estimated at roughly
US$0.01–0.02 per image plus a small text-input charge for the prompt;
medium/high quality are several times more. Verify against current
OpenAI pricing and a real invoice before relying on this. At 3 credits
(credit packs price a credit at roughly 3–6p) the margin over that
estimate is comfortable and also covers fallback text-model calls;
even 1 credit would cover the estimated provider cost, so 3 is mainly
positioning and a fair-use deterrent. The free monthly allowance (20)
would buy about six illustrated diagrams.

## Open decisions before enabling

1. **Storage.** Inline PNG data URLs do not fit the current save path:
   quiz save requests are capped at 120,000 characters
   (`lib/server.ts` `body()` default), and a data URL would bloat every
   student payload. Generated images should be stored through the
   existing question-image store and referenced by id, like uploads,
   before the flag is enabled. Check the MariaDB `questions` column
   size too.
2. **Budget metering.** The image call bypasses `meteredAI` platform
   budget accounting (it only rates the text/audio models); the
   AI-paused switch is respected, but monthly budget reservation is
   not. Add an image rate to platform controls.
3. **Fair use.** Unlimited/enterprise accounts are free per current
   policy; image calls cost materially more than text diagrams, so
   decide an enterprise fair-use cap.
4. **Which requests become images.** Currently every explicit request
   tries an image first, including counting/bars/fractions where the
   branded template is more accurate and cheaper. Consider routing
   only non-chart requests to images.
5. **Editor copy.** `app/teacher/question-diagram-editor.tsx` still
   says each diagram uses one credit; update it (ideally from a
   server-provided flag/price) when enabling.
6. **Quality.** Low quality may garble labels; trial low vs medium
   with real classroom prompts before choosing the default.
