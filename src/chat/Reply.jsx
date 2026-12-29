// draws a reply's markdown (markdown.js) as elements. links stay text, the models make up addresses
import { memo } from 'react'
import { markdown } from './markdown.js'

export default memo(function Reply({ text }) {
  return <Blocks list={markdown(text)} />
})

const Blocks = ({ list }) => list.map((b, i) => <Block key={i} b={b} />)

function Block({ b }) {
  if (b.kind === 'h') return <h3><Parts list={b.line} /></h3>
  if (b.kind === 'code')
    return <pre className="listing" tabIndex={0}><code>{b.text.split('\n').map((l, i) => <span key={i} className="line">{l + '\n'}</span>)}</code></pre>
  if (b.kind === 'list') {
    const items = b.items.map((item, i) => <li key={i}><Blocks list={item} /></li>)
    return b.start === null ? <ul>{items}</ul> : <ol start={b.start}>{items}</ol>
  }
  return <p>{b.lines.map((l, i) => <span key={i}>{i > 0 && <br />}<Parts list={l} /></span>)}</p>
}

const Parts = ({ list }) => list.map((p, i) => {
  if (typeof p === 'string') return p
  if (p.kind === 'code') return <code key={i}>{p.text}</code>
  const Tag = p.kind
  return <Tag key={i}><Parts list={p.parts} /></Tag>
})
