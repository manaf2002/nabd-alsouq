'use strict';
// Article storage: Markdown files with front-matter.
// If a persistent volume is available (DATA_DIR / RAILWAY_VOLUME_MOUNT_PATH) articles live there,
// seeded once from ./content. Otherwise ./content is used directly.

const fs = require('fs');
const path = require('path');
const matter = require('gray-matter');
const { marked } = require('marked');

marked.setOptions({ gfm: true, breaks: false });

function slugify(input) {
  return String(input || '')
    .trim()
    .toLowerCase()
    .replace(/[ً-ٰٟـ]/g, '') // Arabic diacritics + tatweel
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 90);
}

function toDate(v) {
  if (!v) return new Date();
  const d = v instanceof Date ? v : new Date(v);
  return isNaN(d) ? new Date() : d;
}

function wordCount(text) {
  return String(text).replace(/[#>*_`\[\]()!-]/g, ' ').split(/\s+/).filter(Boolean).length;
}

class Store {
  constructor({ seedDir, dataDir, root, defaultLang }) {
    this.defaultLang = defaultLang || 'ar';
    this.seedDir = seedDir;
    this.dataDir = dataDir || '';
    this.root = root;
    this.persistent = Boolean(this.dataDir);
    this.articlesDir = this.persistent ? path.join(this.dataDir, 'articles') : seedDir;
    this.uploadsDir = this.persistent
      ? path.join(this.dataDir, 'uploads')
      : path.join(root, 'public', 'uploads');
    this.articles = [];
  }

  init() {
    fs.mkdirSync(this.articlesDir, { recursive: true });
    fs.mkdirSync(this.uploadsDir, { recursive: true });
    if (this.persistent) {
      // Sync article files from ./content into the volume.
      // - new repo files are copied once (a file deleted in the admin is never re-added)
      // - a repo file that changed overwrites the volume copy only if nobody edited it in the admin
      const crypto = require('crypto');
      const sha = (txt) => crypto.createHash('sha1').update(txt).digest('hex');
      const listFile = path.join(this.dataDir, '.seeded.json');
      let done = {};
      if (fs.existsSync(listFile)) {
        const raw = JSON.parse(fs.readFileSync(listFile, 'utf8'));
        done = Array.isArray(raw) ? Object.fromEntries(raw.map((f) => [f, null])) : raw;
      } else if (fs.existsSync(path.join(this.dataDir, '.seeded'))) {
        for (const f of fs.readdirSync(this.articlesDir).filter((x) => x.endsWith('.md'))) done[f] = null;
      }
      if (fs.existsSync(this.seedDir)) {
        for (const f of fs.readdirSync(this.seedDir).filter((x) => x.endsWith('.md'))) {
          const repoTxt = fs.readFileSync(path.join(this.seedDir, f), 'utf8');
          const repoHash = sha(repoTxt);
          const dest = path.join(this.articlesDir, f);
          if (!(f in done)) {
            if (!fs.existsSync(dest)) fs.writeFileSync(dest, repoTxt);
            done[f] = repoHash;
            continue;
          }
          if (done[f] === repoHash || !fs.existsSync(dest)) continue;
          const volTxt = fs.readFileSync(dest, 'utf8');
          const untouched = done[f] ? sha(volTxt) === done[f] : !/^updated:/m.test(matter(volTxt).matter || '');
          if (untouched) {
            fs.writeFileSync(dest, repoTxt);
            done[f] = repoHash;
          }
        }
      }
      fs.writeFileSync(listFile, JSON.stringify(done, null, 2));
      fs.writeFileSync(path.join(this.dataDir, '.seeded'), new Date().toISOString());
    }
    this.load();
  }

  load() {
    const files = fs.readdirSync(this.articlesDir).filter((f) => f.endsWith('.md'));
    const list = [];
    for (const file of files) {
      try {
        const raw = fs.readFileSync(path.join(this.articlesDir, file), 'utf8');
        list.push(this.parse(raw, file));
      } catch (e) {
        console.error(`[store] could not parse ${file}:`, e.message);
      }
    }
    list.sort((a, b) => b.date - a.date);
    this.articles = list;
    this.bySlugMap = new Map(list.map((a) => [a.slug, a]));
    for (const a of list) a._tr = null;
    for (const a of list) {
      const o = a.translationOf && this.bySlugMap.get(a.translationOf);
      if (o && o !== a) { a._tr = o; o._tr = a; }
    }
  }

  parse(raw, file) {
    const { data, content } = matter(raw);
    const slug = slugify(data.slug || path.basename(file, '.md'));
    const words = wordCount(content);
    return {
      file,
      slug,
      title: String(data.title || slug),
      excerpt: String(data.excerpt || content.replace(/[#>*_`]/g, '').trim().slice(0, 160)),
      category: String(data.category || ''),
      author: String(data.author || ''),
      date: toDate(data.date),
      updated: data.updated ? toDate(data.updated) : null,
      image: String(data.image || ''),
      imageAlt: String(data.imageAlt || data.title || ''),
      imagePos: String(data.imagePos || ''),
      physician: data.physician && typeof data.physician === 'object' ? data.physician : null,
      lang: String(data.lang || this.defaultLang),
      translationOf: data.translationOf ? slugify(data.translationOf) : '',
      canonical: data.canonical ? String(data.canonical) : '',
      tags: Array.isArray(data.tags)
        ? data.tags.map(String)
        : String(data.tags || '').split(',').map((t) => t.trim()).filter(Boolean),
      featured: Boolean(data.featured),
      sponsored: Boolean(data.sponsored),
      quiet: Boolean(data.quiet),
      body: content.trim(),
      readingTime: Math.max(1, Math.ceil(words / 200)),
      _html: null,
    };
  }

  html(article, siteHost) {
    if (article._html) return article._html;
    let html = marked.parse(article.body);
    // External links: new tab + rel (sponsored articles get rel="sponsored")
    html = html.replace(/<a href="(https?:\/\/[^"]+)"/g, (m, href) => {
      if (siteHost && href.includes(siteHost)) return m;
      const rel = article.sponsored ? 'sponsored noopener' : 'noopener';
      return `<a href="${href}" target="_blank" rel="${rel}"`;
    });
    // Lazy images + wrap tables for horizontal scroll
    html = html.replace(/<img /g, '<img loading="lazy" decoding="async" ');
    html = html.replace(/<table>/g, '<div class="table-wrap"><table>').replace(/<\/table>/g, '</table></div>');
    article._html = html;
    return html;
  }

  published(now = new Date()) {
    return this.articles.filter((a) => a.date <= now);
  }

  translation(a) {
    return (a && a._tr) || null;
  }

  get(slug) {
    return this.bySlugMap.get(slug) || null;
  }

  search(q) {
    const terms = String(q).toLowerCase().split(/\s+/).filter(Boolean);
    if (!terms.length) return [];
    return this.published().filter((a) => {
      const hay = `${a.title} ${a.excerpt} ${a.tags.join(' ')} ${a.body}`.toLowerCase();
      return terms.every((t) => hay.includes(t));
    });
  }

  save(data, originalSlug) {
    let slug = slugify(data.slug || data.title);
    if (!slug) slug = 'article-' + Date.now();
    const clash = this.get(slug);
    if (clash && slug !== originalSlug) {
      let i = 2;
      while (this.get(`${slug}-${i}`)) i++;
      slug = `${slug}-${i}`;
    }
    const fm = {
      title: data.title,
      slug,
      category: data.category,
      excerpt: data.excerpt || '',
      author: data.author || '',
      date: toDate(data.date).toISOString(),
      image: data.image || '',
      imageAlt: data.imageAlt || '',
      imagePos: data.imagePos || (originalSlug && this.get(originalSlug) ? this.get(originalSlug).imagePos : '') || '',
      ...(originalSlug && this.get(originalSlug) && this.get(originalSlug).physician ? { physician: this.get(originalSlug).physician } : {}),
      tags: data.tags || [],
      featured: Boolean(data.featured),
      sponsored: Boolean(data.sponsored),
      ...(data.quiet ? { quiet: true } : {}),
      lang: data.lang || this.defaultLang,
      ...(data.translationOf ? { translationOf: slugify(data.translationOf) } : {}),
      ...(originalSlug && this.get(originalSlug) && this.get(originalSlug).canonical ? { canonical: this.get(originalSlug).canonical } : {}),
    };
    if (originalSlug) fm.updated = new Date().toISOString();
    const out = matter.stringify('\n' + String(data.body || '').trim() + '\n', fm);
    if (originalSlug) {
      const old = this.get(originalSlug);
      if (old && old.file !== `${slug}.md`) {
        try { fs.unlinkSync(path.join(this.articlesDir, old.file)); } catch (_) {}
      }
    }
    fs.writeFileSync(path.join(this.articlesDir, `${slug}.md`), out, 'utf8');
    this.load();
    return slug;
  }

  remove(slug) {
    const a = this.get(slug);
    if (!a) return false;
    fs.unlinkSync(path.join(this.articlesDir, a.file));
    this.load();
    return true;
  }
}

module.exports = { Store, slugify };
