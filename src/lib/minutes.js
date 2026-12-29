// minutes to read a chapter, at 200 words a minute, from its mdx file. tags, imports and
// the code between fences don't count
import { existsSync, readFileSync } from 'node:fs'

export function minutes(slug) {
  const file = `src/pages/chapters/${slug}.mdx`
  if (!existsSync(file)) return null
  const text = readFileSync(file, 'utf8')
    .replace(/^---[\s\S]*?---/, '')
    .replace(/^(import|export) .*$/gm, '')
    .replace(/```[\s\S]*?```/g, '')
    .replace(/<[^>]+>/g, ' ')
  return Math.max(1, Math.round(text.split(/\s+/).filter(w => /\w/.test(w)).length / 200))
}
