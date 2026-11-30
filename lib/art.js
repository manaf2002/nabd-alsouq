'use strict';
// Generated artwork: logo marks, favicon and abstract article covers (used when an article has no image).

function hash(str) {
  let h = 2166136261;
  for (const ch of String(str)) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rng(seed) {
  let s = seed || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// 32x32 logo marks
function mark(type, c1, c2) {
  switch (type) {
    case 'bars':
      return `<rect x="1" y="1" width="30" height="30" rx="7" fill="${c1}"/>
<rect x="7" y="17" width="4.5" height="8" rx="1.5" fill="${c2}" opacity=".55"/>
<rect x="13.75" y="12" width="4.5" height="13" rx="1.5" fill="${c2}" opacity=".8"/>
<rect x="20.5" y="7" width="4.5" height="18" rx="1.5" fill="${c2}"/>`;
    case 'pitch':
      return `<rect x="1" y="1" width="30" height="30" rx="7" fill="${c1}"/>
<rect x="6" y="8" width="20" height="16" rx="2" fill="none" stroke="${c2}" stroke-width="2"/>
<line x1="16" y1="8" x2="16" y2="24" stroke="${c2}" stroke-width="2"/>
<circle cx="16" cy="16" r="3.6" fill="none" stroke="${c2}" stroke-width="2"/>`;
    case 'orbit':
    default:
      return `<rect x="1" y="1" width="30" height="30" rx="7" fill="${c1}"/>
<circle cx="16" cy="16" r="5.5" fill="${c2}"/>
<ellipse cx="16" cy="16" rx="11" ry="4.6" fill="none" stroke="${c2}" stroke-width="1.8" transform="rotate(-28 16 16)"/>
<circle cx="25" cy="10.4" r="1.9" fill="${c2}"/>`;
  }
}

function markSvg(type, c1, c2, size = 32) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="${size}" height="${size}" aria-hidden="true">${mark(type, c1, c2)}</svg>`;
}

function faviconSvg(type, c1, c2) {
  return `<?xml version="1.0" encoding="UTF-8"?>\n${markSvg(type, c1, c2, 64)}`;
}

// Motifs per site type
function motif(type, r, ink) {
  const W = 1200, H = 675;
  let s = '';
  if (type === 'bars') {
    // candlesticks + trend line
    const n = 26;
    let y = H * (0.45 + r() * 0.2);
    const pts = [];
    for (let i = 0; i < n; i++) {
      const x = 60 + (i * (W - 120)) / (n - 1);
      const open = y;
      y = Math.min(H - 90, Math.max(90, y + (r() - 0.55) * 70));
      const close = y;
      const hi = Math.min(open, close) - r() * 40;
      const lo = Math.max(open, close) + r() * 40;
      const up = close < open;
      s += `<line x1="${x}" y1="${hi}" x2="${x}" y2="${lo}" stroke="${ink}" stroke-width="2" opacity=".35"/>`;
      s += `<rect x="${x - 9}" y="${Math.min(open, close)}" width="18" height="${Math.max(4, Math.abs(close - open))}" rx="2" fill="${ink}" opacity="${up ? 0.5 : 0.22}"/>`;
      pts.push(`${x},${close}`);
    }
    s += `<polyline points="${pts.join(' ')}" fill="none" stroke="${ink}" stroke-width="4" opacity=".7" stroke-linejoin="round"/>`;
    for (let i = 1; i < 6; i++) s += `<line x1="0" y1="${(H / 6) * i}" x2="${W}" y2="${(H / 6) * i}" stroke="${ink}" opacity=".08"/>`;
  } else if (type === 'pitch') {
    const o = 0.22;
    s += `<g fill="none" stroke="${ink}" stroke-width="4" opacity="${o + 0.1}">
<rect x="60" y="50" width="1080" height="575" rx="6"/>
<line x1="600" y1="50" x2="600" y2="625"/>
<circle cx="600" cy="337" r="92"/>
<rect x="60" y="190" width="170" height="295"/><rect x="970" y="190" width="170" height="295"/>
<rect x="60" y="262" width="60" height="150"/><rect x="1080" y="262" width="60" height="150"/>
<path d="M230 285 a70 70 0 0 1 0 105"/><path d="M970 285 a70 70 0 0 0 0 105"/></g>`;
    for (let i = 0; i < 12; i++) s += `<rect x="${i * 100}" y="0" width="50" height="${H}" fill="${ink}" opacity=".035"/>`;
    const bx = 200 + r() * 800, by = 140 + r() * 400;
    s += `<circle cx="${bx}" cy="${by}" r="16" fill="${ink}" opacity=".75"/>`;
    s += `<path d="M${bx - 260 + r() * 100} ${by + 160 - r() * 300} Q ${bx - 120} ${by - 160} ${bx} ${by}" fill="none" stroke="${ink}" stroke-width="3" stroke-dasharray="10 12" opacity=".5"/>`;
  } else {
    // globe grid
    const cx = 760 + r() * 160, cy = 340, R = 300;
    s += `<g fill="none" stroke="${ink}" stroke-width="2.5" opacity=".28">`;
    s += `<circle cx="${cx}" cy="${cy}" r="${R}"/>`;
    for (let i = 1; i < 6; i++) s += `<ellipse cx="${cx}" cy="${cy}" rx="${(R * i) / 6}" ry="${R}"/>`;
    for (let i = -2; i <= 2; i++) {
      const yy = cy + (i * R) / 3;
      const w = Math.sqrt(Math.max(0, R * R - (yy - cy) ** 2));
      s += `<line x1="${cx - w}" y1="${yy}" x2="${cx + w}" y2="${yy}"/>`;
    }
    s += `</g>`;
    for (let i = 0; i < 5; i++) {
      const a = r() * Math.PI * 2, d = r() * R * 0.85;
      s += `<circle cx="${cx + Math.cos(a) * d}" cy="${cy + Math.sin(a) * d}" r="${6 + r() * 6}" fill="${ink}" opacity=".6"/>`;
    }
  }
  return s;
}

function coverSvg({ seed, type, colors }) {
  const r = rng(hash(seed));
  const [c1, c2, ink] = colors;
  const angle = Math.round(r() * 360);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 675" width="1200" height="675" preserveAspectRatio="xMidYMid slice">
<defs>
<linearGradient id="g" gradientTransform="rotate(${angle} .5 .5)"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>
<radialGradient id="v" cx=".5" cy=".5" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".28"/></radialGradient>
</defs>
<rect width="1200" height="675" fill="url(#g)"/>
${motif(type, r, ink)}
<rect width="1200" height="675" fill="url(#v)"/>
</svg>`;
}

module.exports = { markSvg, faviconSvg, coverSvg, hash };
