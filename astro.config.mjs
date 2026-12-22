// @ts-check
import { defineConfig } from 'astro/config';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { join, relative, sep } from 'node:path';

// After each build, write dist/sw.js with every built file precached, so the whole site
// works offline after the first visit. The cache name changes whenever any file changes.
/** @returns {import('astro').AstroIntegration} */
function serviceWorker() {
  return {
    name: 'service-worker',
    hooks: {
      'astro:build:done': async ({ dir }) => {
        const root = fileURLToPath(dir);
        /** @type {string[]} */
        const files = [];
        /** @param {string} d */
        const walk = async (d) => {
          for (const e of await readdir(d, { withFileTypes: true })) {
            const p = join(d, e.name);
            if (e.isDirectory()) await walk(p);
            else files.push(p);
          }
        };
        await walk(root);
        const hash = createHash('sha256');
        const urls = [];
        for (const f of files.sort()) {
          const rel = relative(root, f).split(sep).join('/');
          if (rel === 'sw.js' || rel === '404.html' || rel === '_headers' || rel === 'og.jpg' || rel.endsWith('.woff')) continue; // og.jpg: only link previews fetch it. .woff: only browsers without service workers need it
          hash.update(rel).update(await readFile(f));
          urls.push('/' + rel.replace(/(^|\/)index\.html$/, '$1'));
        }
        const template = await readFile(new URL('./src/sw.template.js', import.meta.url), 'utf8');
        const sw = template
          .replace('__VERSION__', hash.digest('hex').slice(0, 12))
          .replace('__URLS__', JSON.stringify(urls));
        await writeFile(join(root, 'sw.js'), sw);
      },
    },
  };
}

export default defineConfig({
  site: 'https://journal.bysnstudio.com',
  trailingSlash: 'always',
  integrations: [serviceWorker()],
});
