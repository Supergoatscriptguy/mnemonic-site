// what the mdx pages can use without importing each piece. every page has these two lines:
//   import { kit } from '../../components/mdx.js'
//   export const components = kit
import Code from './Code.astro'
import Excerpt from './Excerpt.astro'
import Figure from './Figure.astro'
import Heading2 from './Heading2.astro'
import Heading3 from './Heading3.astro'
import LineChart from './LineChart.astro'
import Note from './Note.astro'
import Run from './Run.astro'
import Said from './Said.astro'
import Table from './Table.astro'
import Wide from './Wide.astro'

export const kit = { h2: Heading2, h3: Heading3, table: Table, code: Code, Excerpt, Figure, LineChart, Note, Run, Said, Wide }
