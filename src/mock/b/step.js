// steps through hello.asm in the scene. without this file the scene stands still and the
// panel explains the longest instruction
const all = s => [...document.querySelectorAll(s)]
const scenes = all('.scene'), reads = all('.read'), count = reads.length
const still = matchMedia('(prefers-reduced-motion: reduce)')
let at = 7, timer

function show(i) {
  at = i
  for (const el of reads) el.classList.toggle('on', +el.dataset.row === i)
  for (const s of scenes) {
    for (const el of s.querySelectorAll('[data-row]')) el.classList.toggle('on', +el.dataset.row === i)
    const rip = s.querySelector('.rip')
    if (rip) rip.style.transform = `translate(${rip.dataset.at.split(' ')[i]})`
  }
}

// at the call to WriteFile the text comes up, letter by letter
function print() {
  for (const s of scenes) { s.classList.remove('print'); s.getBoundingClientRect(); s.classList.add('print') }
}

function go(i) { show(i); if (i === 8 && !still.matches) print() }
const stop = () => { clearInterval(timer); timer = 0; run.textContent = 'Run it' }

const step = document.getElementById('step'), run = document.getElementById('run')
step.onclick = () => { stop(); go((at + 1) % count) }
run.onclick = () => {
  if (timer) return stop()
  let i = 0
  go(0)
  run.textContent = 'Stop'
  timer = setInterval(() => { if (++i >= count) return stop(); go(i) }, 700)
}
for (const s of scenes)
  for (const el of s.querySelectorAll('.row')) {
    el.addEventListener('pointerenter', ev => { if (ev.pointerType === 'mouse' && !timer) show(+el.dataset.row) })
    el.addEventListener('click', () => { stop(); show(+el.dataset.row) })
  }
show(at)
// the blocks have been set down by now, and must not fall again when an animation is over
setTimeout(() => scenes.forEach(s => s.classList.add('done')), 2600)
