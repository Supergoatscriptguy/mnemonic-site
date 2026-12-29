// the files the chat can load. data/models.json has their names and exact sizes
import files from '../data/models.json' with { type: 'json' }
import { links } from '../data/site.js'

// a file that was replaced under its old name has a higher rev. it goes into the address,
// so a browser that still keeps the old one gets the new one
export const models = files.map(m => ({ ...m, url: `${links.huggingface}/resolve/main/${m.file}${m.rev > 1 ? `?v=${m.rev}` : ''}` }))

export const byId = id => models.find(m => m.id === id)

export const rows = [
  ['300M', 'Fine for small talk and short explanations.'],
  ['755M', 'The best answers, but a big download, and it writes less than half as fast.'],
  ['126M', 'The first version. Quick and small, and wrong more often.'],
].map(([name, about]) => ({ name, about, files: models.filter(m => m.model === name) }))
