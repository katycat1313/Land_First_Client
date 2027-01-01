import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';
import { BLOG_ARTICLES } from './src/data/blogArticles';

const siteOrigin = 'https://missedrevenue.org';

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), {
      name: 'site-sitemap',
      generateBundle() {
        const urls = [siteOrigin + '/', siteOrigin + '/blog',
          ...BLOG_ARTICLES.map(article => `${siteOrigin}/blog/${article.slug}`)];
        const source = '<?xml version="1.0" encoding="UTF-8"?>\n' +
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
          urls.map(url => `  <url><loc>${url}</loc></url>`).join('\n') + '\n</urlset>\n';
        this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source });
      },
    }],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // Directs HMR WebSocket through standard HTTPS port (443) in production, or uses default local port locally
      hmr: process.env.DISABLE_HMR === 'true' ? false : (process.env.APP_URL && process.env.APP_URL !== "MY_APP_URL" ? { clientPort: 443 } : true),
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {
        ignored: ['**/data/**'],
      },
    },
  };
});
