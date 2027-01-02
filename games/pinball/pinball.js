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
const [town, rave, space] = tables
const rail = ball.parentElement
const orbit = space.querySelector('.orbit')
const clamp = n => Math.max(0, Math.min(n, 1))
const smooth = n => n * n * (3 - 2 * n)
const timers = new Map()

function strike(table) {
  table.classList.add('hit')
  clearTimeout(timers.get(table))
  timers.set(table, setTimeout(() => table.classList.remove('hit'), 2450))
  if (table !== town) return
  const bell = town.querySelector('.bumper')
  for (let i = 0; i < 22; i++) {
    const spark = bell.appendChild(document.createElement('i'))
    const dx = (Math.random() - .6) * 220
    const dy = 35 + Math.random() * 95
    const flight = spark.animate(Array.from({length: 12}, (_, j) => {
      const t = j / 11
      return {
        transform: 'translate(' + dx * t + 'px,' + (165 * t * t - 2 * dy * t) + 'px)',
        opacity: 1 - t * t
      }
    }), 440 + Math.random() * 450)
    flight.onfinish = () => spark.remove()
  }
}

// Coordinates relative to the rail keep the ball in the document as it falls.
// Cross the page only at the seam between Town and Rave.
let stops, seam, end, width, position, destination, speed = 0, frame, last
function measure() {
  const railBox = rail.getBoundingClientRect()
  width = railBox.width
  const point = element => {
    const box = element.getBoundingClientRect()
    return {x: box.left + box.width / 2 - railBox.left,
            y: box.top + box.height / 2 - railBox.top - railBox.height / 2}
  }
  stops = [...document.querySelectorAll('.bumper, .lens:first-of-type')].map(point)
  seam = rave.getBoundingClientRect().top - railBox.top - 5
  end = stops[2].y + orbit.offsetHeight * .18
  track()
}
function paint(y) {
  const [bell, bass, hole] = stops
  const crossing = smooth(clamp((y - seam + 28) / 56))
  let x = width * (1 - crossing)
  let scale = 1
  if (y <= 0) x *= clamp(1 + y / (innerHeight * .48))
  for (const stop of [bell, bass]) {
    const d = y - stop.y
    const reach = Math.min(105, Math.abs(seam - stop.y) * .55)
    x += (stop.x - x) * smooth(clamp(1 - Math.abs(d) / reach))
  }
  const bend = clamp((y - hole.y + orbit.offsetHeight * .30) / (orbit.offsetHeight * .30))
  if (bend > 0) {
    const sink = clamp((y - hole.y) / (end - hole.y))
    x = hole.x * smooth(bend) + Math.sin(sink * Math.PI * 2) * 32 * (1 - sink)
    y = Math.min(y, hole.y) + Math.sin(sink * Math.PI) * 26
    scale = 1 - smooth(sink)
  }
  ball.style.transform = 'translate(-50%,-50%) translate3d(' + x + 'px,' + Math.max(0,y) + 'px,0) scale(' + scale + ')'
}
function roll(time) {
  frame = null
  if (motion.matches) return
  const dt = Math.min((time - (last || time - 16)) / 1000, .032)
  last = time
  const prev = position
  const spring = position > stops[2].y - 180 ? 8 : 16
  speed += ((destination - position) * spring ** 2 - speed * 1.75 * spring) * dt
  position += speed * dt
  for (const [i, stop] of stops.entries()) {
    if (prev < stop.y && position >= stop.y && !tables[i].dataset.bounced) {
      tables[i].dataset.bounced = 'true'
      strike(tables[i])
      if (i < 2 && destination - stop.y < 240) {
        position = stop.y
        speed = -950
      }
    }
    if (destination < stop.y - 55 && position < stop.y - 55) delete tables[i].dataset.bounced
  }
  paint(position)
  if (Math.abs(speed) + Math.abs(destination - position) > .1) frame = requestAnimationFrame(roll)
}
function track() {
  destination = Math.min(end, Math.max(-innerHeight * .48, innerHeight * .52 - rail.getBoundingClientRect().top))
  links.forEach((link, i) => {
    link.classList.toggle('lit', tables[i].getBoundingClientRect().top < innerHeight * .95)
  })
  if (motion.matches) {
    ball.style.transform = ''
    position = destination
    speed = 0
    return
  }
  if (position === undefined || Math.abs(destination - position) > innerHeight * 1.5) {
    position = destination
    speed = 0
  }
  if (!frame) frame = requestAnimationFrame(roll)
}
addEventListener('scroll', track, {passive:true})
addEventListener('resize', measure)
new ResizeObserver(measure).observe(document.querySelector('.tables'))
measure()

// Paint only the surrounding sky. The real table sits above it.
const sky = space.querySelector('canvas')
const ctx = sky.getContext('2d')
const starColors = ['', '#7283ac', '#9abcec', '#fff6e5']
const stars = Array.from({length: 640}, (_, i) => ({
  x: Math.random(), y: Math.random(), depth: 1 + i % 3
}))
let visible = false, skyFrame, skyTime = 0, previousTime
function drawSky(time) {
  skyFrame = null
  if (!visible || document.hidden) return
  if (!motion.matches) skyTime += Math.min(50, time - (previousTime || time)) / 1000
  previousTime = time
  const w = sky.width, h = sky.height
  ctx.clearRect(0, 0, w, h)
  for (const star of stars) {
    const d = star.depth
    const x = (star.x * w + skyTime * d * 2) % w
    const y = (star.y * h + skyTime * d * d) % h
    ctx.fillStyle = starColors[d]
    ctx.globalAlpha = .23 + d * .17
    ctx.fillRect(x, y, .5 + .36 * d, .5 + .36 * d)
  }
  if (!motion.matches) skyFrame = requestAnimationFrame(drawSky)
}
function refreshSky() {
  cancelAnimationFrame(skyFrame)
  sky.width = Math.min(space.clientWidth, 1800)
  sky.height = space.clientHeight
  drawSky(performance.now())
}
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting
  refreshSky()
}).observe(space)
new ResizeObserver(refreshSky).observe(space)
document.addEventListener('visibilitychange', refreshSky)
motion.addEventListener('change', () => {
  track()
  refreshSky()
})
hero.closest('.hero').addEventListener('pointermove', event => {
  if (motion.matches || event.pointerType !== 'mouse') return
  hero.style.setProperty('--x', (event.clientX / innerWidth - .5) * -16 + 'px')
  hero.style.setProperty('--y', (event.clientY / innerHeight - .5) * -12 + 'px')
})
