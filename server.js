'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const compression = require('compression');
const multer = require('multer');
const matter = require('gray-matter');
const { marked } = require('marked');

const config = require('./site.config.json');
const { Store } = require('./lib/store');
const R = require('./lib/render');
const { coverSvg, faviconSvg } = require('./lib/art');

const ROOT = __dirname;
const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || '';
const ADMIN_USER = process.env.ADMIN_USER || 'admin';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';

const store = new Store({ seedDir: path.join(ROOT, 'content'), dataDir: DATA_DIR, root: ROOT });
store.init();
console.log(`[${config.name}] ${store.articles.length} articles loaded from ${store.articlesDir}${store.persistent ? ' (persistent volume)' : ''}`);

const app = express();
app.set('trust proxy', true);
app.disable('x-powered-by');
app.use(compression());

function baseUrl(req) {
  const u =
    process.env.SITE_URL ||
    config.url ||
    (process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : `${req.protocol}://${req.get('host')}`);
  return u.replace(/\/+$/, '');
}

app.use((req, res, next) => {
  res.locals.ctx = { config, base: baseUrl(req), path: req.path, store, now: new Date() };
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// ---------- static ----------
app.use(express.static(path.join(ROOT, 'public'), { maxAge: '7d' }));
app.use('/uploads', express.static(store.uploadsDir, { maxAge: '30d', immutable: true }));

app.get('/healthz', (req, res) => res.type('text').send('ok'));

app.get('/favicon.svg', (req, res) => {
  res.type('image/svg+xml').set('Cache-Control', 'public, max-age=604800').send(faviconSvg(config.mark, config.colors.markBg, config.colors.markFg));
});
app.get('/favicon.ico', (req, res) => res.redirect(301, '/favicon.svg'));

app.get('/cover/:slug.svg', (req, res) => {
  const a = store.get(req.params.slug);
  const c = (a && config.categories.find((x) => x.slug === a.category)) || config.categories[0];
  const svg = coverSvg({ seed: req.params.slug, type: config.coverStyle || config.mark, colors: c.colors || ['#222', '#444', '#fff'] });
  res.type('image/svg+xml').set('Cache-Control', 'public, max-age=86400').send(svg);
});

// ---------- public pages ----------
const html = (res, body, status = 200) => res.status(status).type('html').send(body);
const pageNum = (req) => Math.max(1, parseInt(req.query.page, 10) || 1);

app.get('/', (req, res) => html(res, R.home(res.locals.ctx)));

app.get('/article/:slug', (req, res, next) => {
  const ctx = res.locals.ctx;
  const a = store.get(req.params.slug);
  if (!a || a.date > ctx.now) return next();
  const host = ctx.base.replace(/^https?:\/\//, '');
  html(res, R.article(ctx, a, store.html(a, host)));
});

app.get('/category/:slug', (req, res, next) => {
  const ctx = res.locals.ctx;
  const c = config.categories.find((x) => x.slug === req.params.slug);
  if (!c) return next();
  const items = store.published(ctx.now).filter((a) => a.category === c.slug);
  const href = `/category/${encodeURIComponent(c.slug)}`;
  html(res, R.listing(ctx, {
    heading: c.name, intro: c.description, items, page: pageNum(req), perPage: config.perPage || 12,
    baseHref: href, canonical: href, title: c.name, description: c.description,
  }));
});

app.get('/search', (req, res) => {
  const ctx = res.locals.ctx;
  const q = String(req.query.q || '').trim().slice(0, 100);
  const T = require('./lib/i18n')(config.lang);
  const items = q ? store.search(q) : [];
  html(res, R.listing(ctx, {
    heading: q ? T.searchResults(q) : T.search, items, page: pageNum(req), perPage: config.perPage || 12,
    baseHref: `/search?q=${encodeURIComponent(q)}`, canonical: '/search', title: q ? T.searchResults(q) : T.search,
    noindex: true, q, count: q ? T.searchCount(items.length) : '',
  }));
});

const PAGES = ['about', 'contact', 'privacy', 'advertise'];
app.get('/:page', (req, res, next) => {
  if (!PAGES.includes(req.params.page)) return next();
  const file = path.join(ROOT, 'pages', `${req.params.page}.md`);
  if (!fs.existsSync(file)) return next();
  const { data, content } = matter(fs.readFileSync(file, 'utf8'));
  const fill = (s) => String(s)
    .replaceAll('{{name}}', config.name)
    .replaceAll('{{email}}', config.contactEmail || '')
    .replaceAll('{{url}}', res.locals.ctx.base)
    .replaceAll('{{about}}', config.about || config.description)
    .replaceAll('{{audience}}', config.audience || '');
  html(res, R.staticPage(res.locals.ctx, { title: fill(data.title), html: marked.parse(fill(content)), slug: req.params.page }));
});

// ---------- SEO feeds ----------
const xmlEsc = (s) => String(s).replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]));

app.get('/robots.txt', (req, res) => {
  const b = res.locals.ctx.base;
  res.type('text/plain').send(`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /search\n\nSitemap: ${b}/sitemap.xml\nSitemap: ${b}/news-sitemap.xml\n`);
});

app.get('/sitemap.xml', (req, res) => {
  const ctx = res.locals.ctx;
  const b = ctx.base;
  const pub = store.published(ctx.now);
  const latest = pub[0] ? pub[0].date.toISOString() : new Date().toISOString();
  const urls = [
    `<url><loc>${b}/</loc><lastmod>${latest}</lastmod><changefreq>hourly</changefreq><priority>1.0</priority></url>`,
    ...config.categories.map((c) => {
      const last = pub.find((a) => a.category === c.slug);
      return `<url><loc>${b}/category/${xmlEsc(encodeURIComponent(c.slug))}</loc>${last ? `<lastmod>${last.date.toISOString()}</lastmod>` : ''}<changefreq>daily</changefreq><priority>0.8</priority></url>`;
    }),
    ...pub.map((a) => `<url><loc>${b}/article/${xmlEsc(encodeURIComponent(a.slug))}</loc><lastmod>${(a.updated || a.date).toISOString()}</lastmod>${a.image ? `<image:image><image:loc>${xmlEsc(R.abs(ctx, a.image))}</image:loc></image:image>` : ''}</url>`),
    ...PAGES.map((p) => `<url><loc>${b}/${p}</loc><changefreq>yearly</changefreq><priority>0.3</priority></url>`),
  ];
  res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls.join('\n')}\n</urlset>`);
});

// Google News sitemap: articles from the last 48 hours
app.get('/news-sitemap.xml', (req, res) => {
  const ctx = res.locals.ctx;
  const cutoff = ctx.now - 48 * 3600e3;
  const recent = store.published(ctx.now).filter((a) => a.date >= cutoff).slice(0, 1000);
  const items = recent.map((a) => `<url><loc>${ctx.base}/article/${xmlEsc(encodeURIComponent(a.slug))}</loc><news:news><news:publication><news:name>${xmlEsc(config.name)}</news:name><news:language>${config.lang}</news:language></news:publication><news:publication_date>${a.date.toISOString()}</news:publication_date><news:title>${xmlEsc(a.title)}</news:title></news:news></url>`);
  res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">\n${items.join('\n')}\n</urlset>`);
});

app.get('/feed.xml', (req, res) => {
  const ctx = res.locals.ctx;
  const b = ctx.base;
  const items = store.published(ctx.now).slice(0, 30).map((a) => {
    const cat = config.categories.find((c) => c.slug === a.category);
    return `<item><title>${xmlEsc(a.title)}</title><link>${b}/article/${xmlEsc(encodeURIComponent(a.slug))}</link><guid isPermaLink="true">${b}/article/${xmlEsc(encodeURIComponent(a.slug))}</guid><pubDate>${a.date.toUTCString()}</pubDate>${cat ? `<category>${xmlEsc(cat.name)}</category>` : ''}<description>${xmlEsc(a.excerpt)}</description><enclosure url="${xmlEsc(R.abs(ctx, a.image || '/og-default.png'))}" type="image/${(a.image || '.png').split('.').pop().replace('jpg', 'jpeg')}" length="0"/></item>`;
  });
  res.type('application/rss+xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>${xmlEsc(config.name)}</title><link>${b}/</link><description>${xmlEsc(config.description)}</description><language>${config.lang}</language><atom:link href="${b}/feed.xml" rel="self" type="application/rss+xml"/>\n${items.join('\n')}\n</channel></rss>`);
});

// ---------- admin ----------
function safeEqual(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function auth(req, res, next) {
  if (!ADMIN_PASSWORD) {
    return res.status(503).type('html').send('<meta charset="utf-8"><p style="font-family:sans-serif;padding:2rem">لوحة التحكم معطّلة. أضف متغير البيئة <b>ADMIN_PASSWORD</b> في Railway ثم أعد التشغيل.</p>');
  }
  const [type, value] = String(req.headers.authorization || '').split(' ');
  if (type === 'Basic' && value) {
    const decoded = Buffer.from(value, 'base64').toString();
    const i = decoded.indexOf(':');
    if (safeEqual(decoded.slice(0, i), ADMIN_USER) && safeEqual(decoded.slice(i + 1), ADMIN_PASSWORD)) return next();
  }
  res.set('WWW-Authenticate', 'Basic realm="admin", charset="UTF-8"').status(401).send('Authentication required');
}

const upload = multer({
  storage: multer.diskStorage({
    destination: store.uploadsDir,
    filename: (req, file, cb) => {
      const ext = (path.extname(file.originalname) || '.jpg').toLowerCase().replace(/[^.a-z0-9]/g, '');
      cb(null, `${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}${ext}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => cb(null, /^image\/(jpeg|png|webp|gif|avif)$/.test(file.mimetype)),
});

const admin = express.Router();
admin.use(auth);
admin.use((req, res, next) => { res.set('Cache-Control', 'no-store'); res.locals.ctx.noindex = true; next(); });

admin.get('/', (req, res) => html(res, R.adminList(res.locals.ctx, { flash: req.query.ok ? 'تم الحفظ بنجاح ✓' : req.query.deleted ? 'تم حذف المقال.' : '', persistent: store.persistent })));
admin.get('/new', (req, res) => html(res, R.adminForm(res.locals.ctx, { a: null })));
admin.get('/edit/:slug', (req, res, next) => {
  const a = store.get(req.params.slug);
  if (!a) return next();
  html(res, R.adminForm(res.locals.ctx, { a }));
});

function parseLocalDate(value, tz) {
  // value = "yyyy-MM-ddTHH:mm" interpreted in the site timezone
  if (!value) return new Date();
  const asUtc = new Date(value + ':00Z');
  if (isNaN(asUtc)) return new Date();
  const inTz = new Date(asUtc.toLocaleString('en-US', { timeZone: tz || 'UTC' }));
  const asUtcLocal = new Date(asUtc.toLocaleString('en-US', { timeZone: 'UTC' }));
  return new Date(asUtc.getTime() - (inTz - asUtcLocal));
}

admin.post('/save', upload.single('imageFile'), (req, res) => {
  const b = req.body || {};
  const data = {
    title: String(b.title || '').trim(),
    slug: String(b.slug || '').trim(),
    category: String(b.category || ''),
    excerpt: String(b.excerpt || '').trim(),
    author: String(b.author || '').trim(),
    date: parseLocalDate(b.date, config.timeZone),
    image: req.file ? `/uploads/${req.file.filename}` : String(b.image || '').trim(),
    imageAlt: String(b.imageAlt || '').trim(),
    tags: String(b.tags || '').split(/[,،]/).map((t) => t.trim()).filter(Boolean),
    featured: Boolean(b.featured),
    sponsored: Boolean(b.sponsored),
    body: String(b.body || ''),
  };
  const original = String(b.originalSlug || '');
  if (!data.title || !data.body.trim() || !config.categories.some((c) => c.slug === data.category)) {
    return html(res, R.adminForm(res.locals.ctx, { a: { ...data, slug: original }, error: 'العنوان والقسم ونص المقال حقول مطلوبة.' }), 400);
  }
  const slug = store.save(data, original || null);
  res.redirect(303, `/admin?ok=1#${encodeURIComponent(slug)}`);
});

admin.post('/delete/:slug', (req, res) => {
  store.remove(req.params.slug);
  res.redirect(303, '/admin?deleted=1');
});

admin.post('/preview', express.json({ limit: '2mb' }), (req, res) => {
  res.type('html').send(marked.parse(String((req.body && req.body.body) || '')));
});

app.use('/admin', admin);

// ---------- 404 / errors ----------
app.use((req, res) => html(res, R.notFound(res.locals.ctx), 404));
app.use((err, req, res, next) => {
  console.error(err);
  if (err instanceof multer.MulterError) return res.status(400).type('html').send('<meta charset="utf-8"><p>حجم الصورة أكبر من 5MB.</p><a href="javascript:history.back()">رجوع</a>');
  res.status(500).type('text').send('Server error');
});

app.listen(PORT, () => console.log(`[${config.name}] listening on :${PORT}`));
