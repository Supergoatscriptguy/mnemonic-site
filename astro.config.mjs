import { defineConfig } from 'astro/config'
import react from '@astrojs/react'
import mdx from '@astrojs/mdx'
import redirects from './src/data/redirects.json' with { type: 'json' }
import { langs, listing, theme } from './src/lib/code.js'

// the chat's engine runs on threads that share memory, and browsers only allow that
// on a cross-origin isolated page. vercel.json sends the same headers in production
const isolated = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
}

export default defineConfig({
  site: 'https://mnemonic-site.vercel.app',
  trailingSlash: 'never',
  // html's own whitespace rules. astro's default drops the space where a line ends before a tag
  compressHTML: true,
  redirects,
  integrations: [react(), mdx()],
  server: { headers: isolated },
  markdown: {
    shikiConfig: { theme, langs, transformers: [listing()] },
  },
})
