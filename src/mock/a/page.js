// the smaller things on the page: a token lights up on both sheets, the button says what the
// cards picked, and the contents know where you are
const talk = document.getElementById('talk')
talk.addEventListener('pointerover', e => {
  const k = e.target.closest('[data-k]')?.dataset.k
  if (k) talk.querySelectorAll('[data-k]').forEach(el => el.classList.toggle('on', el.dataset.k === k))
})

const pick = document.getElementById('pick')
pick.addEventListener('change', () => (document.getElementById('go').textContent = pick.querySelector('[name=model]:checked').dataset.go))

const links = [...document.querySelectorAll('.contents ol a')]
const heads = links.map(a => document.querySelector(a.hash))
const seen = () => {
  const i = heads.reduce((best, h, i) => (h && h.getBoundingClientRect().top < innerHeight * 0.4 && (best < 0 || h.offsetTop > heads[best].offsetTop) ? i : best), -1)
  links.forEach((a, k) => (k === (i < 0 ? 1 : i) ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')))
}
addEventListener('scroll', seen, { passive: true })
