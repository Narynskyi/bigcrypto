/**
 * Гильош: защитный узор денежных купюр. Рисунок вычисляется из строки (суммы или
 * номера заявки), поэтому у каждой свой, а у одинаковых — одинаковый.
 */
const STOPS = [[0, '#00a08a'], [0.42, '#2457f5'], [0.76, '#e0337a'], [1, '#ff9d2e']]

function params(seed) {
  let h = 2166136261
  const next = () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return (h >>> 0) / 4294967296 }
  for (const c of String(seed)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) }
  h ||= 1
  for (let i = 0; i < 4; i++) next()
  return { a: 1.5 + next() * 2.5, b: 4 + next() * 5, c: 0.4 + next() * 0.5, d: next() * 6.28, e: 0.7 + next() * 1.6, f: next() * 6.28 }
}

function draw(canvas, p) {
  const w = canvas.clientWidth, h = canvas.clientHeight
  if (!w || !h) return
  const dpr = Math.min(devicePixelRatio || 1, 2)
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr) }
  const g = canvas.getContext('2d')
  g.setTransform(dpr, 0, 0, dpr, 0, 0)
  g.clearRect(0, 0, w, h)
  const grad = g.createLinearGradient(0, 0, w, 0)
  for (const [at, color] of STOPS) grad.addColorStop(at, color)
  g.strokeStyle = grad
  g.lineWidth = 0.9
  const lines = Number(canvas.dataset.lines) || 34, step = Math.max(2, w / 520), mid = h / 2
  for (let i = 0; i < lines; i++) {
    const k = (i / lines) * Math.PI * 2
    g.beginPath()
    for (let x = 0; x <= w + step; x += step) {
      const t = (x / w) * Math.PI * 2
      const env = 0.5 + 0.34 * Math.sin(p.a * t + p.d) + 0.14 * Math.sin(p.b * t + p.f)
      const y = mid + mid * 0.96 * env * (p.c * Math.sin(p.e * t + k) + (1 - p.c) * Math.sin(p.b * t + k * 2))
      x ? g.lineTo(x, y) : g.moveTo(x, y)
    }
    g.stroke()
  }
}

export function guilloche(canvas) {
  const still = matchMedia('(prefers-reduced-motion: reduce)')
  let cur = params(canvas.dataset.seed || '0'), raf = 0
  draw(canvas, cur)
  new ResizeObserver(() => draw(canvas, cur)).observe(canvas)
  return (seed) => {
    const from = { ...cur }, to = params(seed), t0 = performance.now()
    cancelAnimationFrame(raf)
    if (still.matches) { cur = to; return draw(canvas, cur) }
    const frame = (now) => {
      const t = Math.min(1, (now - t0) / 700), e = 1 - (1 - t) ** 3
      for (const k in to) cur[k] = from[k] + (to[k] - from[k]) * e
      draw(canvas, cur)
      if (t < 1) raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
  }
}
for (const c of document.querySelectorAll('canvas[data-seed]:not([data-live])')) guilloche(c)
