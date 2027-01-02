const downloads = document.querySelector('.downloads')
const platform = navigator.userAgentData?.platform || navigator.platform
const os = /Win/.test(platform) ? 'windows' : /Mac/.test(platform) ? 'macos' : /Linux/.test(platform) ? 'linux' : null
if (os) downloads.prepend(downloads.querySelector('[data-os="' + os + '"]'))

const sums = document.querySelector('.sums')
sums.classList.add('wrap')
document.querySelector('main').append(sums)
const warning = document.querySelector('#smart-app-control')
function revealWarning() {
  if (location.hash === '#smart-app-control') {
    warning.closest('details').open = true
    warning.scrollIntoView()
  }
}
revealWarning()
addEventListener('hashchange', revealWarning)

const motion = matchMedia('(prefers-reduced-motion: reduce)')
const ball = document.querySelector('.rail i')
const selector = document.querySelector('.selector')
const hero = document.querySelector('.table')
const links = [...selector.querySelectorAll('a')]
const tables = links.map(link => document.querySelector(link.hash))
let x = 0, velocity = 0, target = 0, frame, last
function roll(time) {
  const dt = Math.min((time - (last || time - 16)) / 1000, .032)
  last = time
  velocity += ((target - x) * 145 - velocity * 17) * dt
  x += velocity * dt
  if (x > 1 || x < 0) {
    x = Math.max(0, Math.min(x, 1))
    velocity *= -.55
  }
  ball.style.left = x * 100 + '%'
  frame = Math.abs(velocity) + Math.abs(target - x) > .001 ? requestAnimationFrame(roll) : null
}
function track() {
  const y = selector.getBoundingClientRect().top
  target = Math.min(1, Math.max(0, 1 - y / innerHeight))
  if (!motion.matches && !frame) frame = requestAnimationFrame(roll)
  links.forEach((link, i) => {
    link.classList.toggle('lit', tables[i].getBoundingClientRect().top < innerHeight * .95)
  })
}
addEventListener('scroll', track, {passive:true})
addEventListener('resize', track)
track()
hero.closest('.hero').addEventListener('pointermove', event => {
  if (motion.matches || event.pointerType !== 'mouse') return
  hero.style.setProperty('--x', (event.clientX / innerWidth - .5) * -16 + 'px')
  hero.style.setProperty('--y', (event.clientY / innerHeight - .5) * -12 + 'px')
})
