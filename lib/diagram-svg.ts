// Branded template renderer for basic diagrams: pure, dependency-free, and
// deterministic so it can run in the browser, on the server, and from plain
// Node scripts (type stripping) for samples/tests. All user text is XML
// escaped here; callers may inline the result as HTML/SVG markup.
export type DiagramSvgItem = {label: string; value: number; shape: 'circle'|'square'|'triangle'|'star'; colour: 'mint'|'blue'|'coral'|'amber'};
export type DiagramSvgInput = {type: 'counting'|'shapes'|'fractions'|'bars'|'flow'; title: string; description: string; total: number; items: DiagramSvgItem[]};

const INK = '#123c4c'; // deep teal-navy text
const MUTED = '#5b7183';
const PURPLE = '#7c3aed'; // vivid purple
const FONT = "ui-rounded,'SF Pro Rounded','Segoe UI',system-ui,-apple-system,sans-serif";
// Item colours mapped onto the QuizMint palette (lilac/lavender, vivid
// purple, mint, yellow, deep teal-navy); coral stays as a warm accent.
const PALETTE: Record<DiagramSvgItem['colour'], {fill: string; deep: string; tint: string}> = {
  mint: {fill: '#35c48d', deep: '#147a54', tint: '#dcf5e8'},
  blue: {fill: '#6d5df6', deep: '#4c1d95', tint: '#eee5ff'},
  coral: {fill: '#ff7a66', deep: '#c2410c', tint: '#ffe4ce'},
  amber: {fill: '#f7b731', deep: '#92600a', tint: '#fff3bf'},
};
const W = 640, PAD = 28, HEADER = 66;

export function escapeXml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
const n = (v: number) => Math.round(v * 10) / 10;
// Word-wrap into at most `lines` lines of roughly `chars` characters.
function wrap(text: string, chars: number, lines = 2): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const out: string[] = [];
  let line = '';
  for (const word of words) {
    if (line && (line + ' ' + word).length > chars) { out.push(line); line = word; if (out.length === lines) break; }
    else line = line ? line + ' ' + word : word;
  }
  if (out.length < lines && line) out.push(line);
  if (out.length === lines) {
    const used = out.join(' ').length;
    if (used < text.trim().length) out[lines - 1] = out[lines - 1].replace(/…?$/, '…');
  }
  return out.length ? out : [''];
}
function text(x: number, y: number, value: string, size: number, fill = INK, weight = 600, anchor = 'middle', extra = ''): string {
  return `<text x="${n(x)}" y="${n(y)}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" ${extra}>${escapeXml(value)}</text>`;
}
function wrapped(x: number, y: number, value: string, chars: number, size: number, fill = INK, weight = 600, anchor = 'middle', lines = 2): string {
  return wrap(value, chars, lines).map((line, i) => text(x, y + i * (size + 5), line, size, fill, weight, anchor)).join('');
}
function card(x: number, y: number, w: number, h: number, uid: string, fill = '#ffffff'): string {
  return `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="18" fill="${fill}" filter="url(#${uid}-shadow)"/>`;
}
function badge(cx: number, cy: number, value: string, fill: string, textFill = '#ffffff'): string {
  const w = Math.max(34, value.length * 11 + 18);
  return `<rect x="${n(cx - w / 2)}" y="${n(cy - 15)}" width="${n(w)}" height="30" rx="15" fill="${fill}"/>` +
    text(cx, cy + 6, value, 16, textFill, 800);
}
function shape(kind: DiagramSvgItem['shape'], x: number, y: number, r: number, colour: DiagramSvgItem['colour'], uid: string): string {
  const c = PALETTE[colour];
  const common = `fill="url(#${uid}-${colour})" stroke="${c.deep}" stroke-width="2.5" stroke-linejoin="round"`;
  let body: string;
  if (kind === 'circle') body = `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" ${common}/>`;
  else if (kind === 'square') body = `<rect x="${n(x - r)}" y="${n(y - r)}" width="${n(2 * r)}" height="${n(2 * r)}" rx="${n(r * 0.32)}" ${common}/>`;
  else if (kind === 'triangle') body = `<polygon points="${n(x)},${n(y - r * 1.08)} ${n(x + r * 1.12)},${n(y + r * 0.92)} ${n(x - r * 1.12)},${n(y + r * 0.92)}" ${common}/>`;
  else body = `<polygon points="${Array.from({length: 10}, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.46 : r * 1.12; return `${n(x + Math.cos(a) * rr)},${n(y + Math.sin(a) * rr)}`; }).join(' ')}" ${common}/>`;
  // Soft top-left highlight for a friendly, slightly 3D feel.
  return body + `<ellipse cx="${n(x - r * 0.34)}" cy="${n(y - r * 0.42)}" rx="${n(r * 0.3)}" ry="${n(r * 0.18)}" fill="#ffffff" opacity="0.45" transform="rotate(-24 ${n(x - r * 0.34)} ${n(y - r * 0.42)})"/>`;
}

function counting(d: DiagramSvgInput, uid: string): {body: string; height: number} {
  let y = HEADER + 6, body = '';
  for (const item of d.items) {
    const rows = Math.max(1, Math.ceil(item.value / 5));
    const h = 62 + rows * 52;
    body += card(PAD, y, W - 2 * PAD, h, uid);
    body += `<rect x="${PAD}" y="${y}" width="10" height="${h}" rx="5" fill="${PALETTE[item.colour].fill}"/>`;
    body += wrapped(PAD + 30, y + (wrap(item.label, 36).length > 1 ? 30 : 38), item.label, 36, 19, INK, 700, 'start');
    body += badge(W - PAD - 34, y + 30, String(item.value), PALETTE[item.colour].deep);
    if (item.value === 0) {
      body += `<circle cx="${W / 2}" cy="${y + 88}" r="17" fill="none" stroke="${MUTED}" stroke-width="2.5" stroke-dasharray="5 6"/>` +
        text(W / 2, y + 94, '0', 17, MUTED, 700);
    } else {
      for (let i = 0; i < item.value; i++) {
        const row = Math.floor(i / 5), inRow = Math.min(5, item.value - row * 5), col = i % 5;
        body += shape(item.shape, W / 2 - (inRow - 1) * 29 + col * 58, y + 88 + row * 52, 19, item.colour, uid);
      }
    }
    y += h + 16;
  }
  return {body, height: y - 16 + PAD};
}

function shapes(d: DiagramSvgInput, uid: string): {body: string; height: number} {
  const cols = d.items.length === 1 ? 1 : 2;
  const gap = 16, cw = (W - 2 * PAD - gap * (cols - 1)) / cols, ch = 168;
  let body = '';
  d.items.forEach((item, i) => {
    const x = PAD + (i % cols) * (cw + gap), y = HEADER + 6 + Math.floor(i / cols) * (ch + gap);
    body += card(x, y, cw, ch, uid, PALETTE[item.colour].tint);
    body += shape(item.shape, x + cw / 2, y + 64, 36, item.colour, uid);
    body += wrapped(x + cw / 2, y + 128, item.label, cols === 1 ? 44 : 24, 18, INK, 700);
  });
  const rows = Math.ceil(d.items.length / cols);
  return {body, height: HEADER + 6 + rows * ch + (rows - 1) * gap + PAD};
}

function fractions(d: DiagramSvgInput, uid: string): {body: string; height: number} {
  const item = d.items[0], total = Math.max(1, d.total), filled = Math.min(item.value, total);
  const x0 = PAD + 8, width = W - 2 * (PAD + 8), y = HEADER + 44, h = 92, gap = 6;
  const seg = (width - gap * (total - 1)) / total;
  let body = card(PAD, HEADER + 6, W - 2 * PAD, 240, uid);
  for (let i = 0; i < total; i++) {
    const on = i < filled;
    body += `<rect class="fraction-segment${on ? ' fraction-filled' : ''}" x="${n(x0 + i * (seg + gap))}" y="${y}" width="${n(seg)}" height="${h}" rx="14" fill="${on ? `url(#${uid}-${item.colour})` : '#efe9fb'}" stroke="${on ? PALETTE[item.colour].deep : '#c9b8ec'}" stroke-width="2.5"/>`;
    if (on) body += `<rect x="${n(x0 + i * (seg + gap) + 6)}" y="${y + 8}" width="${n(Math.max(0, seg - 12))}" height="16" rx="8" fill="#ffffff" opacity="0.35"/>`;
  }
  const label = `${filled}/${total}`;
  body += `<circle cx="${W / 2}" cy="${y + h + 42}" r="27" fill="${PURPLE}"/>` + text(W / 2, y + h + 50, label, label.length > 3 ? 19 : 23, '#ffffff', 800);
  body += wrapped(W / 2, y + h + 92, item.label || `${filled} of ${total} equal parts`, 46, 18, MUTED, 600, 'middle', 1);
  return {body, height: HEADER + 6 + 240 + PAD};
}

function niceMax(value: number): number {
  const pow = 10 ** Math.floor(Math.log10(Math.max(1, value)));
  for (const step of [1, 2, 2.5, 5, 10]) if (value <= step * pow) return step * pow;
  return 10 * pow;
}
function bars(d: DiagramSvgInput, uid: string): {body: string; height: number} {
  const max = niceMax(Math.max(...d.items.map(i => i.value), 1));
  const x0 = PAD + 8, trackW = W - 2 * PAD - 96, rowH = 74;
  const top = HEADER + 14, plotH = d.items.length * rowH;
  let body = card(PAD, HEADER + 6, W - 2 * PAD, plotH + 52, uid);
  // Gridlines at 0/25/50/75/100% of the scale, labelled 0, half and max.
  for (let g = 0; g <= 4; g++) {
    const gx = x0 + trackW * g / 4;
    body += `<line x1="${n(gx)}" y1="${top + 22}" x2="${n(gx)}" y2="${top + plotH - 8}" stroke="#e3dcf5" stroke-width="2"/>`;
    if (g % 2 === 0) body += text(gx, top + plotH + 22, String(max * g / 4), 14, MUTED, 600);
  }
  d.items.forEach((item, i) => {
    const y = top + i * rowH;
    body += wrapped(x0, y + 16, item.label, 40, 17, INK, 700, 'start', 1);
    body += `<rect x="${x0}" y="${y + 26}" width="${trackW}" height="28" rx="14" fill="#efe9fb"/>`;
    const w = Math.max(item.value > 0 ? 28 : 0, trackW * item.value / max);
    if (w > 0) body += `<rect x="${x0}" y="${y + 26}" width="${n(w)}" height="28" rx="14" fill="url(#${uid}-${item.colour})"/>` +
      `<rect x="${x0 + 6}" y="${y + 31}" width="${n(Math.max(0, w - 12))}" height="9" rx="4.5" fill="#ffffff" opacity="0.35"/>`;
    body += badge(x0 + trackW + 42, y + 40, String(item.value), PALETTE[item.colour].deep);
  });
  return {body, height: HEADER + 6 + plotH + 52 + PAD};
}

function flow(d: DiagramSvgInput, uid: string): {body: string; height: number} {
  const stepH = 76, gap = 34;
  let body = '';
  d.items.forEach((item, i) => {
    const y = HEADER + 6 + i * (stepH + gap), c = PALETTE[item.colour];
    if (i > 0) {
      const cy = y - gap / 2;
      body += `<line x1="${W / 2}" y1="${y - gap}" x2="${W / 2}" y2="${y - 4}" stroke="${PURPLE}" stroke-width="4" stroke-linecap="round"/>` +
        `<circle cx="${W / 2}" cy="${cy}" r="13" fill="#35c48d"/>` +
        `<path d="M ${W / 2 - 6} ${cy - 3} L ${W / 2} ${cy + 4} L ${W / 2 + 6} ${cy - 3}" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
    }
    body += card(PAD + 22, y, W - 2 * PAD - 44, stepH, uid);
    body += `<rect x="${PAD + 22}" y="${y}" width="10" height="${stepH}" rx="5" fill="${c.fill}"/>`;
    body += `<circle cx="${PAD + 76}" cy="${y + stepH / 2}" r="23" fill="url(#${uid}-${item.colour})" stroke="${c.deep}" stroke-width="2.5"/>` +
      text(PAD + 76, y + stepH / 2 + 8, String(i + 1), 22, '#ffffff', 800);
    body += wrapped(PAD + 116, y + (wrap(item.label, 38).length > 1 ? 34 : 46), item.label, 38, 19, INK, 700, 'start');
  });
  return {body, height: HEADER + 6 + d.items.length * stepH + (d.items.length - 1) * gap + PAD};
}

const TYPE_LABEL = {counting: 'COUNTING', shapes: 'SHAPES', fractions: 'FRACTIONS', bars: 'CHART', flow: 'STEPS'};

export function basicDiagramSvg(diagram: DiagramSvgInput): string {
  // Content hash keeps gradient/filter ids unique when several diagrams
  // share a page, while staying deterministic for samples and tests.
  let hash = 0;
  const seed = JSON.stringify(diagram);
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  const uid = 'qm' + hash.toString(36);
  const render = {counting, shapes, fractions, bars, flow}[diagram.type];
  const {body, height} = render(diagram, uid);
  const gradients = (Object.keys(PALETTE) as DiagramSvgItem['colour'][]).map(colour =>
    `<linearGradient id="${uid}-${colour}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${PALETTE[colour].fill}"/><stop offset="1" stop-color="${PALETTE[colour].deep}"/></linearGradient>`).join('');
  const pill = TYPE_LABEL[diagram.type], pillW = pill.length * 8.5 + 22;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${height}" width="${W}" height="${height}" role="img" aria-hidden="true" focusable="false" font-family="${FONT}">` +
    `<title>${escapeXml(diagram.title)}</title><desc>${escapeXml(diagram.description)}</desc>` +
    `<defs><linearGradient id="${uid}-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f1ebff"/><stop offset="0.55" stop-color="#e9e2fb"/><stop offset="1" stop-color="#dcf5e8"/></linearGradient>${gradients}` +
    `<filter id="${uid}-shadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="#4c1d95" flood-opacity="0.16"/></filter></defs>` +
    `<rect width="${W}" height="${height}" rx="24" fill="url(#${uid}-bg)"/>` +
    `<circle cx="${W - 36}" cy="-18" r="74" fill="#c9b8ec" opacity="0.35"/><circle cx="${W - 104}" cy="16" r="30" fill="#9ee5c1" opacity="0.5"/><circle cx="26" cy="${height - 8}" r="46" fill="#fde68a" opacity="0.4"/>` +
    wrapped(PAD + 4, 42, diagram.title, diagram.title.length > 34 ? 46 : 34, diagram.title.length > 34 ? 20 : 25, INK, 800, 'start', 1) +
    `<rect x="${n(W - PAD - pillW)}" y="18" width="${n(pillW)}" height="28" rx="14" fill="${PURPLE}"/>` +
    text(W - PAD - pillW / 2, 37, pill, 13, '#ffffff', 800, 'middle', 'letter-spacing="1.5"') +
    body + `</svg>`;
}
