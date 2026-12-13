'use strict';
// Server-side HTML views (plain template literals – no template engine needed).

const T = require('./i18n');
const { markSvg } = require('./art');

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
const ASSET_V = Date.now().toString(36);

const fmt = (ctx, d, opts = { dateStyle: 'long' }) =>
  new Intl.DateTimeFormat(ctx.config.locale || 'ar', { timeZone: ctx.config.timeZone || 'UTC', ...opts }).format(d);
const cat = (ctx, slug) => ctx.config.categories.find((c) => c.slug === slug) || { slug, name: slug || '—' };
const cover = (a) => a.image || `/cover/${encodeURIComponent(a.slug)}.svg`;
const P = (ctx) => (ctx && ctx.prefix) || '';
const aUrl = (a) => `${a.lang === 'en' ? '/en' : ''}/article/${encodeURIComponent(a.slug)}`;
const cUrl = (ctx, slug) => `${P(ctx)}/category/${encodeURIComponent(slug)}`;
const abs = (ctx, p) => (/^https?:/.test(p) ? p : ctx.base + p);
const truncate = (s, n) => (s.length > n ? s.slice(0, n - 1).trim() + '…' : s);
const ogImage = (ctx, a) => abs(ctx, a && a.image ? a.image : '/og-default.png');

const ICON = {
  search: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><line x1="16.5" y1="16.5" x2="21" y2="21" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  menu: '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  clock: '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 7v5l3 2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
};

const SOCIAL_LABELS = { x: 'X', facebook: 'Facebook', instagram: 'Instagram', telegram: 'Telegram', youtube: 'YouTube', tiktok: 'TikTok', linkedin: 'LinkedIn' };

/* ---------- small components ---------- */

function badge(ctx, slug, cls = '') {
  const c = cat(ctx, slug);
  return `<a class="badge ${cls}" href="${cUrl(ctx, c.slug)}">${esc(c.name)}</a>`;
}

function meta(ctx, a, { author = false } = {}) {
  const t = T(ctx.config.lang);
  return `<div class="meta">${author && a.author ? `<span>${esc(a.author)}</span>` : ''}<time datetime="${a.date.toISOString()}">${esc(fmt(ctx, a.date))}</time><span class="rt">${ICON.clock}${esc(t.minRead(a.readingTime))}</span></div>`;
}

function img(a, { eager = false, sizes = '' } = {}) {
  const src = cover(a);
  const tag = `<img src="${esc(src)}" alt="${esc(a.imageAlt || a.title)}" width="1200" height="675" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async"${a.image ? ' class="fit"' : (a.imagePos ? ` style="object-position:${esc(a.imagePos)}"` : '')}${sizes ? ` sizes="${sizes}"` : ''}>`;
  // real photos are shown whole (no cropping) over a blurred copy of themselves
  return a.image ? `<span class="bgblur" aria-hidden="true" style="background-image:url('${esc(src)}')"></span>${tag}` : tag;
}

function homeVideos(ctx) {
  const v = ctx.config.homeVideos;
  if (!v || !(v.items || []).length) return '';
  return `<section class="home-videos">${sectionHead(v.title)}
    <div class="promo-videos">${v.items.map((x) => `<figure class="promo-video"><video controls playsinline preload="metadata" poster="${esc(x.poster)}"><source src="${esc(x.src)}" type="video/mp4"></video><figcaption><a href="${esc(x.href)}">${esc(x.title)}</a></figcaption></figure>`).join('')}</div>
  </section>`;
}

function promo(ctx) {
  const p = ctx.config.promo;
  if (!p) return '';
  const vids = (p.videos || []).map((v) => `<figure class="promo-video"><video controls playsinline preload="metadata" poster="${esc(v.poster)}"><source src="${esc(v.src)}" type="video/mp4"></video><figcaption><a href="${esc(v.href)}">${esc(v.title)}</a></figcaption></figure>`).join('');
  return `<section class="container promo${p.compact ? ' promo-compact' : ''}" aria-labelledby="promo-title">
  <div class="promo-card">
    <a class="promo-media" href="${esc(p.href)}" tabindex="-1" aria-hidden="true"><img src="${esc(p.image)}" alt="${esc(p.imageAlt || p.title)}" width="600" height="800" loading="eager" decoding="async"></a>
    <div class="promo-body">
      <span class="promo-kicker">${esc(p.kicker || '')}</span>
      <h2 id="promo-title" class="promo-title"><a href="${esc(p.href)}">${esc(p.title)}</a></h2>
      <p class="promo-text">${esc(p.text || '')}</p>
      ${(p.points || []).length ? `<ul class="promo-points">${p.points.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      <div class="promo-cta"><a class="btn" href="${esc(p.href)}">${esc(p.cta)}</a>${p.whatsapp ? `<a class="btn btn-wa" href="${esc(p.whatsapp)}" rel="nofollow noopener" target="_blank">${esc(p.whatsappLabel || 'WhatsApp')}</a>` : ''}</div>
    </div>
  </div>
  ${vids ? `<div class="promo-videos">${vids}</div>` : ''}
</section>`;
}

function card(ctx, a, { excerpt = true, level = 3 } = {}) {
  return `<article class="card">
  <a class="card-media" href="${aUrl(a)}" tabindex="-1" aria-hidden="true">${img(a)}</a>
  <div class="card-body">
    ${badge(ctx, a.category)}
    <h${level} class="card-title"><a href="${aUrl(a)}">${esc(a.title)}</a></h${level}>
    ${excerpt ? `<p class="card-excerpt">${esc(truncate(a.excerpt, 150))}</p>` : ''}
    ${meta(ctx, a)}
  </div>
</article>`;
}

function cardH(ctx, a) {
  return `<article class="card-h">
  <a class="card-h-media" href="${aUrl(a)}" tabindex="-1" aria-hidden="true">${img(a)}</a>
  <div class="card-h-body">
    <span class="kicker">${esc(cat(ctx, a.category).name)}</span>
    <h3 class="card-h-title"><a href="${aUrl(a)}">${esc(a.title)}</a></h3>
    <time datetime="${a.date.toISOString()}">${esc(fmt(ctx, a.date))}</time>
  </div>
</article>`;
}

function numberedList(ctx, list) {
  return `<ol class="num-list">${list
    .map((a) => `<li><a href="${aUrl(a)}">${esc(a.title)}</a><time datetime="${a.date.toISOString()}">${esc(fmt(ctx, a.date))}</time></li>`)
    .join('')}</ol>`;
}

function sectionHead(title, href, moreLabel) {
  return `<div class="section-head"><h2>${esc(title)}</h2>${href ? `<a class="section-more" href="${href}">${esc(moreLabel)}</a>` : ''}</div>`;
}

function adBox(ctx) {
  const t = T(ctx.config.lang);
  return `<div class="ad-box"><strong>${esc(t.adBoxTitle)}</strong><p>${esc(t.adBoxText)}</p><a class="btn" href="${P(ctx)}/advertise">${esc(t.adBoxCta)}</a></div>`;
}

function sidebar(ctx, { exclude } = {}) {
  const t = T(ctx.config.lang);
  const pub = ctx.store.published(ctx.now).filter((a) => a !== exclude);
  const loud = pub.filter((a) => !a.quiet);
  const picks = [...loud.filter((a) => a.featured), ...loud.filter((a) => !a.featured)].slice(0, 5);
  const counts = ctx.config.categories.map((c) => ({ ...c, n: pub.filter((a) => a.category === c.slug).length + (exclude && exclude.category === c.slug ? 1 : 0) }));
  return `<aside class="sidebar">
  <section class="widget"><h2 class="widget-title">${esc(t.editorsPick)}</h2>${numberedList(ctx, picks)}</section>
  ${adBox(ctx)}
  <section class="widget"><h2 class="widget-title">${esc(t.categories)}</h2>
    <ul class="cat-list">${counts.map((c) => `<li><a href="${cUrl(ctx, c.slug)}"><span>${esc(c.name)}</span><b>${c.n}</b></a></li>`).join('')}</ul>
  </section>
</aside>`;
}

function pagination(ctx, page, pages, baseHref) {
  if (pages <= 1) return '';
  const t = T(ctx.config.lang);
  const href = (p) => (p === 1 ? baseHref : `${baseHref}${baseHref.includes('?') ? '&' : '?'}page=${p}`);
  let nums = '';
  for (let p = 1; p <= pages; p++) {
    nums += p === page ? `<span class="current" aria-current="page">${p}</span>` : `<a href="${href(p)}">${p}</a>`;
  }
  return `<nav class="pagination" aria-label="pagination">
  ${page > 1 ? `<a rel="prev" href="${href(page - 1)}">${esc(t.prev)}</a>` : ''}${nums}${page < pages ? `<a rel="next" href="${href(page + 1)}">${esc(t.next)}</a>` : ''}
</nav>`;
}

/* ---------- layout ---------- */

function defaultAlternates(ctx) {
  const rest = ctx.path.replace(/^\/en(?=\/|$)/, '') || '/';
  return { ar: rest, en: rest === '/' ? '/en/' : '/en' + rest };
}

function layout(ctx, o) {
  const c = ctx.config;
  const t = T(c.lang);
  const title = o.title ? `${o.title} | ${c.name}` : (o.homeTitle || `${c.name} | ${c.tagline}`);
  const desc = o.description || c.description;
  const canonical = abs(ctx, o.canonical || ctx.path);
  const pub = ctx.store.published(ctx.now);
  const ticker = pub.filter((a) => !a.quiet).slice(0, 8);
  const tickerItems = ticker.map((a) => `<a href="${aUrl(a)}">${esc(a.title)}</a>`).join('<span class="dot" aria-hidden="true">•</span>');
  const social = Object.entries(c.social || {}).filter(([, v]) => v);
  const jsonld = (o.jsonld || []).map((j) => `<script type="application/ld+json">${JSON.stringify(j).replace(/</g, '\\u003c')}</script>`).join('\n');
  const alt = o.alternates || defaultAlternates(ctx);
  const otherLang = c.lang === 'en' ? 'ar' : 'en';
  const otherHref = alt[otherLang] || (otherLang === 'en' ? '/en/' : '/');
  const hreflang = Object.keys(alt).length > 1 && !o.noindex && !o.noHreflang
    ? Object.entries(alt).map(([l, h]) => `<link rel="alternate" hreflang="${l}" href="${esc(abs(ctx, h))}">`).join('\n') + (alt.ar ? `\n<link rel="alternate" hreflang="x-default" href="${esc(abs(ctx, alt.ar))}">` : '')
    : '';
  const active = (href) => (ctx.path === href || ctx.path.startsWith(href + '/') ? ' aria-current="page"' : '');

  return `<!doctype html>
<html lang="${c.lang}" dir="${c.dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(truncate(desc, 170))}">
<link rel="canonical" href="${esc(canonical)}">
${o.noindex ? '<meta name="robots" content="noindex, follow">' : '<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">'}
${o.prev ? `<link rel="prev" href="${esc(abs(ctx, o.prev))}">` : ''}${o.next ? `<link rel="next" href="${esc(abs(ctx, o.next))}">` : ''}
<meta property="og:site_name" content="${esc(c.name)}">
<meta property="og:locale" content="${c.lang === 'en' ? 'en_US' : 'ar_AR'}">
<meta property="og:type" content="${o.ogType || 'website'}">
<meta property="og:title" content="${esc(o.title || c.name)}">
<meta property="og:description" content="${esc(truncate(desc, 200))}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:image" content="${esc(o.ogImage || abs(ctx, '/og-default.png'))}">
<meta name="twitter:card" content="summary_large_image">
${c.social && c.social.x ? `<meta name="twitter:site" content="@${esc(String(c.social.x).replace(/.*\//, '').replace('@', ''))}">` : ''}
${o.extraHead || ''}
<meta name="theme-color" content="${esc(c.colors.themeColor)}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="alternate" type="application/rss+xml" title="${esc(c.name)}" href="${P(ctx)}/feed.xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${esc(c.fonts)}">
${c.lang === 'en' && c.fonts_en ? `<link rel="stylesheet" href="${esc(c.fonts_en)}">` : ''}
${hreflang}
<link rel="stylesheet" href="/css/base.css?v=${ASSET_V}">
<link rel="stylesheet" href="/css/theme.css?v=${ASSET_V}">
${c.googleVerification ? `<meta name="google-site-verification" content="${esc(c.googleVerification)}">` : ''}
${jsonld}
</head>
<body data-theme="${esc(c.theme)}">
<a class="skip" href="#main">${c.lang === 'en' ? 'Skip to content' : 'تخطَّ إلى المحتوى'}</a>
<div class="topbar"><div class="container topbar-inner">
  <span class="today">${esc(fmt(ctx, ctx.now, { dateStyle: 'full' }))}</span>
  <nav class="toplinks" aria-label="${esc(t.links)}"><a href="${P(ctx)}/about">${esc(t.about)}</a><a href="${P(ctx)}/advertise">${esc(t.advertise)}</a><a href="${P(ctx)}/contact">${esc(t.contact)}</a><a class="lang-switch" href="${esc(otherHref)}" hreflang="${otherLang}" lang="${otherLang}">${otherLang === 'en' ? 'English' : 'العربية'}</a></nav>
</div></div>
<header class="site-header">
  <div class="container header-inner">
    <a class="brand" href="${P(ctx)}/" aria-label="${esc(c.name)}">${markSvg(c.mark, c.colors.markBg, c.colors.markFg, 44)}<span class="brand-text"><span class="brand-name">${esc(c.name)}</span><span class="brand-tag">${esc(c.tagline)}</span></span></a>
    <form class="header-search" action="${P(ctx)}/search" role="search">
      <input type="search" name="q" placeholder="${esc(t.searchPlaceholder)}" aria-label="${esc(t.search)}" value="${esc(o.q || '')}">
      <button type="submit" aria-label="${esc(t.search)}">${ICON.search}</button>
    </form>
    <button class="menu-toggle" type="button" aria-expanded="false" aria-controls="main-nav" aria-label="${esc(t.menu)}">${ICON.menu}</button>
  </div>
</header>
<div class="sticky-bar">
  <nav id="main-nav" class="main-nav" aria-label="${esc(t.categories)}"><div class="container"><ul>
    <li><a href="${P(ctx)}/"${ctx.path === P(ctx) + '/' || ctx.path === '/' ? ' aria-current="page"' : ''}>${esc(t.home)}</a></li>
    ${c.categories.map((x) => `<li><a href="${cUrl(ctx, x.slug)}"${active(cUrl(ctx, x.slug))}>${esc(x.name)}</a></li>`).join('')}
  </ul></div></nav>
${ticker.length ? `<div class="ticker" aria-label="${esc(t.tickerLabel)}"><div class="container ticker-inner"><span class="ticker-label">${esc(t.tickerLabel)}</span><div class="ticker-track"><div class="ticker-move">${tickerItems}<span class="dot" aria-hidden="true">•</span><span class="ticker-dup" aria-hidden="true">${tickerItems}<span class="dot">•</span></span></div></div></div></div>` : ''}
</div>
<main id="main">
${o.body}
</main>
<footer class="site-footer">
  <div class="container footer-grid">
    <div class="footer-about">
      <a class="brand brand-footer" href="${P(ctx)}/">${markSvg(c.mark, c.colors.markBg, c.colors.markFg, 36)}<span class="brand-name">${esc(c.name)}</span></a>
      <p>${esc(c.description)}</p>
      ${social.length ? `<ul class="social">${social.map(([k, v]) => `<li><a href="${esc(v)}" target="_blank" rel="noopener me">${esc(SOCIAL_LABELS[k] || k)}</a></li>`).join('')}</ul>` : ''}
    </div>
    <div><p class="footer-title">${esc(t.categories)}</p><ul>${c.categories.map((x) => `<li><a href="${cUrl(ctx, x.slug)}">${esc(x.name)}</a></li>`).join('')}</ul></div>
    <div><p class="footer-title">${esc(t.links)}</p><ul>
      <li><a href="${P(ctx)}/about">${esc(t.about)}</a></li><li><a href="${P(ctx)}/advertise">${esc(t.advertise)}</a></li>
      <li><a href="${P(ctx)}/contact">${esc(t.contact)}</a></li><li><a href="${P(ctx)}/privacy">${esc(t.privacy)}</a></li>
      <li><a href="${P(ctx)}/feed.xml">RSS</a></li>
    </ul></div>
  </div>
  <div class="footer-bottom"><div class="container">© ${ctx.now.getFullYear()} ${esc(c.name)} — ${esc(t.rights)}</div></div>
</footer>
<script src="/js/main.js?v=${ASSET_V}" defer></script>
</body>
</html>`;
}

function orgLd(ctx) {
  const c = ctx.config;
  return {
    '@type': 'NewsMediaOrganization',
    '@id': ctx.base + '/#org',
    name: c.name,
    url: ctx.base + '/',
    logo: { '@type': 'ImageObject', url: ctx.base + '/logo.png', width: 512, height: 512 },
    sameAs: Object.values(c.social || {}).filter(Boolean),
  };
}

/* ---------- pages ---------- */

function promoPhysician(ctx) {
  const p = ctx.config.promo;
  if (!p || !p.href) return [];
  const a = ctx.store.get(p.href.split('/').pop());
  if (!a || !a.physician) return [];
  const d = a.physician;
  return [{
    '@context': 'https://schema.org',
    '@type': 'Physician',
    name: d.name,
    alternateName: d.alternateName || undefined,
    description: p.text,
    medicalSpecialty: d.specialty || 'Dermatology',
    image: abs(ctx, p.image),
    url: abs(ctx, p.href),
    address: { '@type': 'PostalAddress', addressLocality: d.city || 'Amman', addressCountry: d.country || 'JO', streetAddress: d.street || undefined },
    telephone: d.phone || undefined,
    sameAs: d.sameAs || undefined,
    availableService: (d.services || []).map((n) => ({ '@type': 'MedicalTherapy', name: n })),
  }];
}

function home(ctx) {
  const t = T(ctx.config.lang);
  const all = ctx.store.published(ctx.now);
  if (!all.length) {
    return layout(ctx, { body: `<div class="container empty"><p>${esc(t.emptyCategory)}</p></div>`, jsonld: [] });
  }
  const lead = all.find((a) => a.featured) || all[0];
  const rest = all.filter((a) => a !== lead && !a.quiet);
  const side = rest.slice(0, 3);
  const latest = rest.slice(3, 12);
  const shown = new Set([lead, ...side, ...latest]);
  const cats = ctx.config.categories.map((c) => ({ ...c, items: all.filter((a) => a.category === c.slug && !a.quiet && !shown.has(a)) })).filter((c) => c.items.length);
  const bigEnough = all.length >= 16;

  const sectionsBlock = bigEnough
    ? cats.filter((c) => c.items.length >= 2).map((c) => `<section class="cat-block">
        ${sectionHead(c.name, cUrl(ctx, c.slug), t.moreIn(c.name))}
        <div class="grid grid-4">${c.items.slice(0, 4).map((a) => card(ctx, a, { excerpt: false })).join('')}</div>
      </section>`).join('')
    : `<section class="cat-block">${sectionHead(t.categories)}
        <div class="sections-strip">${cats.map((c) => `<div class="section-tile" style="--tile:${esc((c.colors || [])[0] || '')}">
          <a class="section-tile-head" href="${cUrl(ctx, c.slug)}"><span>${esc(c.name)}</span><small>${esc(t.articlesCount(c.items.length))}</small></a>
          <ul>${c.items.slice(0, 2).map((a) => `<li><a href="${aUrl(a)}">${esc(a.title)}</a></li>`).join('')}</ul>
        </div>`).join('')}</div>
      </section>`;

  const body = `
<section class="container hero">
  <article class="hero-main">
    <a class="hero-media" href="${aUrl(lead)}" tabindex="-1" aria-hidden="true">${img(lead, { eager: true })}</a>
    <div class="hero-body">
      ${badge(ctx, lead.category, 'badge-lg')}
      <h1 class="hero-title"><a href="${aUrl(lead)}">${esc(lead.title)}</a></h1>
      <p class="hero-excerpt">${esc(truncate(lead.excerpt, 220))}</p>
      ${meta(ctx, lead, { author: true })}
    </div>
  </article>
  <div class="hero-side">${side.map((a) => cardH(ctx, a)).join('')}</div>
</section>
${promo(ctx)}
<div class="container layout">
  <div class="main-col">
    ${latest.length ? `<section>${sectionHead(t.latest)}<div class="grid grid-2">${latest.map((a) => card(ctx, a)).join('')}</div></section>` : ''}
    ${homeVideos(ctx)}
    ${sectionsBlock}
  </div>
  ${sidebar(ctx, { exclude: null })}
</div>`;

  return layout(ctx, {
    canonical: P(ctx) + '/',
    homeTitle: ctx.config.homeTitle,
    description: ctx.config.homeDescription || ctx.config.description,
    body,
    jsonld: [
      {
        '@context': 'https://schema.org',
        '@graph': [
          orgLd(ctx),
          {
            '@type': 'WebSite',
            '@id': ctx.base + '/#website',
            url: ctx.base + '/',
            name: ctx.config.name,
            inLanguage: ctx.config.lang,
            publisher: { '@id': ctx.base + '/#org' },
            potentialAction: { '@type': 'SearchAction', target: ctx.base + P(ctx) + '/search?q={search_term_string}', 'query-input': 'required name=search_term_string' },
          },
        ],
      },
      ...promoPhysician(ctx),
    ],
  });
}

function articleAlternates(ctx, a) {
  const alt = { [a.lang || 'ar']: aUrl(a) };
  const tr = ctx.store.translation && ctx.store.translation(a);
  if (tr && tr.date <= ctx.now) alt[tr.lang] = aUrl(tr);
  return alt;
}

function article(ctx, a, html) {
  const c = ctx.config;
  const t = T(c.lang);
  const cc = cat(ctx, a.category);
  const url = abs(ctx, aUrl(a));
  const pub = ctx.store.published(ctx.now);
  let related = pub.filter((x) => x !== a && x.category === a.category);
  if (related.length < 3) related = related.concat(pub.filter((x) => x !== a && x.category !== a.category)).slice(0, 3);
  else related = related.slice(0, 3);
  const enc = encodeURIComponent;
  const shareText = enc(a.title);
  const shareUrl = enc(url);

  const body = `
<div class="container article-layout">
  <article class="article">
    <nav class="breadcrumbs" aria-label="breadcrumb"><a href="${P(ctx)}/">${esc(t.home)}</a><span aria-hidden="true">›</span><a href="${cUrl(ctx, cc.slug)}">${esc(cc.name)}</a></nav>
    <div class="article-labels">${badge(ctx, a.category, 'badge-lg')}${a.sponsored ? `<span class="sponsored-label">${esc(t.sponsoredLabel)}</span>` : ''}</div>
    <h1 class="article-title">${esc(a.title)}</h1>
    ${a.excerpt ? `<p class="article-dek">${esc(a.excerpt)}</p>` : ''}
    <div class="article-meta">
      ${a.author ? `<span class="author">${esc(t.by)} <strong>${esc(a.author)}</strong></span>` : ''}
      <time datetime="${a.date.toISOString()}">${esc(fmt(ctx, a.date, { dateStyle: 'long', timeStyle: 'short' }))}</time>
      ${a.updated && a.updated - a.date > 3600e3 ? `<span>${esc(t.updated)}: <time datetime="${a.updated.toISOString()}">${esc(fmt(ctx, a.updated))}</time></span>` : ''}
      <span class="rt">${ICON.clock}${esc(t.minRead(a.readingTime))}</span>
    </div>
    <figure class="article-cover">${img(a, { eager: true })}</figure>
    <div class="prose">${html}</div>
    ${a.tags.length ? `<div class="article-tags"><span>${esc(t.tags)}:</span>${a.tags.map((x) => `<a href="${P(ctx)}/search?q=${enc(x)}">${esc(x)}</a>`).join('')}</div>` : ''}
    <div class="share" data-copied="${esc(t.copied)}">
      <span class="share-label">${esc(t.share)}:</span>
      <a href="https://wa.me/?text=${shareText}%20${shareUrl}" target="_blank" rel="noopener">WhatsApp</a>
      <a href="https://www.facebook.com/sharer/sharer.php?u=${shareUrl}" target="_blank" rel="noopener">Facebook</a>
      <a href="https://twitter.com/intent/tweet?text=${shareText}&url=${shareUrl}" target="_blank" rel="noopener">X</a>
      <a href="https://t.me/share/url?url=${shareUrl}&text=${shareText}" target="_blank" rel="noopener">Telegram</a>
      <button type="button" class="copy-link" data-url="${esc(url)}">${esc(t.copy)}</button>
    </div>
  </article>
  ${sidebar(ctx, { exclude: a })}
</div>
${related.length ? `<section class="container related">${sectionHead(t.related)}<div class="grid grid-3">${related.map((x) => card(ctx, x, { excerpt: false })).join('')}</div></section>` : ''}`;

  const image = ogImage(ctx, a);
  return layout(ctx, {
    title: a.title,
    description: a.excerpt,
    canonical: a.canonical || aUrl(a),
    alternates: articleAlternates(ctx, a),
    noHreflang: Boolean(a.canonical),
    ogType: 'article',
    ogImage: image,
    extraHead: `<meta property="article:published_time" content="${a.date.toISOString()}">
${a.updated ? `<meta property="article:modified_time" content="${a.updated.toISOString()}">` : ''}
<meta property="article:section" content="${esc(cc.name)}">
${a.tags.map((x) => `<meta property="article:tag" content="${esc(x)}">`).join('\n')}`,
    body,
    jsonld: [
      {
        '@context': 'https://schema.org',
        '@type': 'NewsArticle',
        headline: truncate(a.title, 110),
        description: a.excerpt,
        image: [image],
        datePublished: a.date.toISOString(),
        dateModified: (a.updated || a.date).toISOString(),
        inLanguage: c.lang,
        articleSection: cc.name,
        keywords: a.tags.join(', '),
        mainEntityOfPage: { '@type': 'WebPage', '@id': url },
        author: { '@type': 'Organization', name: a.author || c.name, url: ctx.base + P(ctx) + '/about' },
        publisher: orgLd(ctx),
      },
      ...(a.physician ? [{
        '@context': 'https://schema.org',
        '@type': 'Physician',
        name: a.physician.name,
        alternateName: a.physician.alternateName || undefined,
        description: a.physician.description || a.excerpt,
        medicalSpecialty: a.physician.specialty || 'Dermatology',
        image: image,
        url: url,
        address: { '@type': 'PostalAddress', addressLocality: a.physician.city || 'Amman', addressCountry: a.physician.country || 'JO', streetAddress: a.physician.street || undefined },
        telephone: a.physician.phone || undefined,
        sameAs: a.physician.sameAs || undefined,
        availableService: (a.physician.services || []).map((n) => ({ '@type': 'MedicalTherapy', name: n })),
      }] : []),
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: t.home, item: ctx.base + P(ctx) + '/' },
          { '@type': 'ListItem', position: 2, name: cc.name, item: abs(ctx, cUrl(ctx, cc.slug)) },
          { '@type': 'ListItem', position: 3, name: a.title, item: url },
        ],
      },
    ],
  });
}

function listing(ctx, { heading, intro, items, page, perPage, baseHref, canonical, title, description, noindex, q, count }) {
  const t = T(ctx.config.lang);
  const pages = Math.max(1, Math.ceil(items.length / perPage));
  const slice = items.slice((page - 1) * perPage, page * perPage);
  const pHref = (p) => (p === 1 ? baseHref : `${baseHref}${baseHref.includes('?') ? '&' : '?'}page=${p}`);
  const body = `
<div class="container page-head">
  <h1>${esc(heading)}</h1>
  ${intro ? `<p>${esc(intro)}</p>` : ''}
  ${count ? `<span class="page-count">${esc(count)}</span>` : ''}
</div>
<div class="container layout">
  <div class="main-col">
    ${slice.length ? `<div class="grid grid-2">${slice.map((a) => card(ctx, a, { level: 2 })).join('')}</div>` : `<p class="empty">${esc(q !== undefined ? t.noResults : t.emptyCategory)}</p>`}
    ${pagination(ctx, page, pages, baseHref)}
  </div>
  ${sidebar(ctx)}
</div>`;
  return layout(ctx, {
    title: page > 1 ? `${title} – ${t.page(page)}` : title,
    description,
    canonical: page > 1 ? pHref(page) : canonical,
    prev: page > 1 ? pHref(page - 1) : null,
    next: page < pages ? pHref(page + 1) : null,
    noindex,
    q,
    body,
    jsonld: [{ '@context': 'https://schema.org', '@type': 'CollectionPage', name: title, url: abs(ctx, canonical), isPartOf: { '@id': ctx.base + '/#website' } }],
  });
}

function staticPage(ctx, { title, html, slug }) {
  const body = `<div class="container narrow"><article class="article static-page"><h1 class="article-title">${esc(title)}</h1><div class="prose">${html}</div></article></div>`;
  return layout(ctx, { title, canonical: P(ctx) + '/' + slug, body });
}

function notFound(ctx) {
  const t = T(ctx.config.lang);
  const body = `<div class="container narrow notfound"><span class="nf-code">404</span><h1>${esc(t.notFound)}</h1><p>${esc(t.notFoundText)}</p>
  <form class="nf-search" action="${P(ctx)}/search" role="search"><input type="search" name="q" placeholder="${esc(t.searchPlaceholder)}" aria-label="${esc(t.search)}"><button class="btn" type="submit">${esc(t.search)}</button></form>
  <a class="btn btn-ghost" href="${P(ctx)}/">${esc(t.backHome)}</a></div>`;
  return layout(ctx, { title: t.notFound, body, noindex: true });
}

/* ---------- admin ---------- */

function adminLayout(ctx, title, body) {
  const c = ctx.config;
  return `<!doctype html><html lang="${c.lang}" dir="${c.dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} – ${esc(c.name)}</title><meta name="robots" content="noindex, nofollow">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${esc(c.fonts)}"><link rel="stylesheet" href="/css/base.css?v=${ASSET_V}"><link rel="stylesheet" href="/css/theme.css?v=${ASSET_V}">
</head><body data-theme="${esc(c.theme)}" class="admin">
<header class="admin-bar"><div class="container admin-bar-inner">
  <a class="brand" href="/admin">${markSvg(c.mark, c.colors.markBg, c.colors.markFg, 32)}<span class="brand-name">${esc(c.name)}</span><span class="admin-tag">لوحة التحكم</span></a>
  <nav><a href="/admin">المقالات</a><a href="/admin/new" class="btn btn-sm">+ مقال جديد</a><a href="/" target="_blank">عرض الموقع ↗</a></nav>
</div></header>
<main class="container admin-main">${body}</main>
<script src="/js/admin.js?v=${ASSET_V}" defer></script>
</body></html>`;
}

function adminList(ctx, { flash, persistent }) {
  const rows = ctx.store.articles
    .map((a) => {
      const scheduled = a.date > ctx.now;
      return `<tr>
  <td class="t-title"><a href="/admin/edit/${encodeURIComponent(a.slug)}">${esc(a.title)}</a>${a.lang === 'en' ? ' <span class="pill">EN</span>' : ''}${a.featured ? ' <span class="pill">رئيسي</span>' : ''}${a.sponsored ? ' <span class="pill pill-alt">برعاية</span>' : ''}</td>
  <td>${esc(cat(ctx, a.category).name)}</td>
  <td><time>${esc(fmt(ctx, a.date, { dateStyle: 'medium', timeStyle: 'short' }))}</time></td>
  <td>${scheduled ? '<span class="status s-sched">مجدول</span>' : '<span class="status s-live">منشور</span>'}</td>
  <td class="t-actions"><a href="/admin/edit/${encodeURIComponent(a.slug)}">تعديل</a><a href="${aUrl(a)}" target="_blank">عرض</a>
    <form method="post" action="/admin/delete/${encodeURIComponent(a.slug)}" class="del-form"><button type="submit" class="link-danger">حذف</button></form></td>
</tr>`;
    })
    .join('');
  const warn = !persistent && process.env.RAILWAY_ENVIRONMENT
    ? `<div class="alert alert-warn"><strong>تنبيه:</strong> لم يتم ربط Volume بهذه الخدمة، لذلك المقالات الجديدة ستُحذف عند إعادة النشر. أضف Volume من Railway (Mount path: <code>/data</code>).</div>`
    : '';
  return adminLayout(ctx, 'المقالات', `
${warn}
${flash ? `<div class="alert alert-ok">${esc(flash)}</div>` : ''}
<div class="admin-head"><h1>المقالات <small>(${ctx.store.articles.length})</small></h1><a class="btn" href="/admin/new">+ مقال جديد</a></div>
<div class="table-wrap"><table class="admin-table"><thead><tr><th>العنوان</th><th>القسم</th><th>التاريخ</th><th>الحالة</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="5">لا توجد مقالات بعد.</td></tr>'}</tbody></table></div>`);
}

function toLocalInput(ctx, d) {
  // yyyy-MM-ddTHH:mm in the site timezone
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: ctx.config.timeZone || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(d).map((p) => [p.type, p.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

function adminForm(ctx, { a, error }) {
  const c = ctx.config;
  const isNew = !a || !a.slug;
  a = a || {};
  const date = a.date instanceof Date ? a.date : ctx.now;
  return adminLayout(ctx, isNew ? 'مقال جديد' : 'تعديل مقال', `
<div class="admin-head"><h1>${isNew ? 'مقال جديد' : 'تعديل المقال'}</h1>${!isNew ? `<a href="${aUrl(a)}" target="_blank">عرض المقال ↗</a>` : ''}</div>
${error ? `<div class="alert alert-err">${esc(error)}</div>` : ''}
<form class="admin-form" method="post" action="/admin/save" enctype="multipart/form-data">
  <input type="hidden" name="originalSlug" value="${esc(isNew ? '' : a.slug)}">
  <div class="form-main">
    <label class="field"><span>العنوان *</span><input name="title" required maxlength="160" value="${esc(a.title || '')}" data-count="70"><small class="counter"></small><small class="hint">الأفضل لـ Google: 50–70 حرفاً، والكلمة المفتاحية في البداية.</small></label>
    <label class="field"><span>المقتطف / وصف الميتا *</span><textarea name="excerpt" rows="2" required maxlength="300" data-count="160">${esc(a.excerpt || '')}</textarea><small class="counter"></small><small class="hint">يظهر في نتائج Google وتحت العنوان. الأفضل 120–160 حرفاً.</small></label>
    <div class="field">
      <span>نص المقال * <small>(Markdown – يدعم HTML أيضاً)</small></span>
      <div class="editor-toolbar" data-target="body">
        <button type="button" data-md="## " title="عنوان فرعي">عنوان H2</button>
        <button type="button" data-md="### " title="عنوان أصغر">H3</button>
        <button type="button" data-wrap="**" title="عريض"><b>B</b></button>
        <button type="button" data-link title="رابط">🔗 رابط</button>
        <button type="button" data-md="- " title="قائمة">• قائمة</button>
        <button type="button" data-md="> " title="اقتباس">❝ اقتباس</button>
        <button type="button" data-img title="صورة">🖼 صورة</button>
        <button type="button" class="preview-btn">معاينة</button>
      </div>
      <textarea id="body" name="body" rows="22" required class="mono">${esc(a.body || '')}</textarea>
      <div class="preview prose" hidden></div>
    </div>
  </div>
  <aside class="form-side">
    <div class="panel">
      <button class="btn btn-block" type="submit">${isNew ? 'نشر المقال' : 'حفظ التعديلات'}</button>
      <label class="field"><span>تاريخ ووقت النشر</span><input type="datetime-local" name="date" value="${toLocalInput(ctx, date)}"><small class="hint">تاريخ مستقبلي = جدولة تلقائية.</small></label>
      <label class="check"><input type="checkbox" name="featured" ${a.featured ? 'checked' : ''}> خبر رئيسي (يظهر بالأعلى)</label>
      <label class="check"><input type="checkbox" name="quiet" ${a.quiet ? 'checked' : ''}> إخفاء من الصفحة الرئيسية (يبقى في القسم والبحث)</label>
      <label class="check"><input type="checkbox" name="sponsored" ${a.sponsored ? 'checked' : ''}> محتوى برعاية</label>
      <small class="hint">عند التفعيل تظهر شارة «محتوى برعاية» وتأخذ الروابط الخارجية rel="sponsored" حسب إرشادات Google.</small>
    </div>
    <div class="panel">
      <label class="field"><span>القسم *</span><select name="category" required>${c.categories.map((x) => `<option value="${esc(x.slug)}" ${a.category === x.slug ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
      <label class="field"><span>اللغة</span><select name="lang"><option value="ar" ${(a.lang || 'ar') === 'ar' ? 'selected' : ''}>العربية</option><option value="en" ${a.lang === 'en' ? 'selected' : ''}>English</option></select></label>
      <label class="field"><span>ترجمة لمقال (slug)</span><input name="translationOf" value="${esc(a.translationOf || '')}" dir="ltr" placeholder="مثال: dr-adam-almuhaisen"><small class="hint">للمقال الإنجليزي: اكتب رابط (slug) المقال العربي الأصلي ليربط Google النسختين.</small></label>
      <label class="field"><span>الكاتب</span><input name="author" value="${esc(a.author || c.defaultAuthor || '')}"></label>
      <label class="field"><span>الرابط (slug)</span><input name="slug" value="${esc(a.slug || '')}" placeholder="يُنشأ تلقائياً من العنوان" dir="auto"></label>
      <label class="field"><span>الوسوم (افصل بفاصلة)</span><input name="tags" value="${esc((a.tags || []).join('، '))}"></label>
    </div>
    <div class="panel">
      <span class="field-label">الصورة الرئيسية</span>
      ${a.image ? `<img class="thumb-preview" src="${esc(a.image)}" alt="">` : ''}
      <label class="field"><span>رفع صورة (JPG/PNG/WebP – حتى 5MB)</span><input type="file" name="imageFile" accept="image/*"></label>
      <label class="field"><span>أو رابط صورة</span><input name="image" value="${esc(a.image || '')}" dir="ltr" placeholder="https://..."></label>
      <label class="field"><span>وصف الصورة (alt)</span><input name="imageAlt" value="${esc(a.imageAlt && a.imageAlt !== a.title ? a.imageAlt : '')}"></label>
      <small class="hint">بدون صورة؟ يُنشأ غلاف تلقائي بألوان القسم.</small>
    </div>
  </aside>
</form>`);
}

module.exports = { home, article, listing, staticPage, notFound, adminList, adminForm, esc, abs, aUrl, cUrl, cover };
