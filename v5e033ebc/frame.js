/**
 * Страница внутри показа. Содержимое присылает оболочка (shell.js), ссылки и формы возвращаются к ней:
 * настоящего сервера у показа нет. Сценарии самих страниц работают без изменений.
 */
{
  const kind = document.documentElement.dataset.kind, up = (m) => parent.postMessage(m, '*'), asked = new Map()
  let turn = 0, at = '/'
  const ask = (m) => new Promise((done) => { asked.set(++turn, done); up({ ...m, id: turn }) })

  const real = window.fetch.bind(window)
  window.fetch = (u, o) => (String(u).endsWith('/api/rates') ? ask({ type: 'rates' }).then((d) => new Response(JSON.stringify(d))) : real(u, o))
  // Во вложенной странице отступы наблюдателя считаются от чужого окна и не действуют; отсчёт от самого документа возвращает их.
  const Observer = window.IntersectionObserver
  window.IntersectionObserver = class extends Observer { constructor(fn, o) { super(fn, { root: document, ...o }) } }
  window.print = () => up({ type: 'say', text: 'Печать в показе недоступна, на сайте кнопка работает.' })

  const load = (tag, set) => new Promise((done) => { const el = Object.assign(document.createElement(tag), set); if (el.src || el.href) el.onload = el.onerror = done; else setTimeout(done); (tag === 'link' ? document.head : document.body).append(el) })
  async function render(r) {
    document.documentElement.lang = r.lang
    document.title = r.title
    at = r.at ?? at
    await Promise.all(r.css.map((href) => load('link', { rel: 'stylesheet', href })))
    for (const [k, v] of r.attrs) document.body.setAttribute(k, v)
    document.body.innerHTML = r.body
    // Форма принята: её черновик больше не нужен. На сервере об этом говорит адрес страницы.
    if (r.done) try { sessionStorage.removeItem('bc:' + document.body.dataset.u + ':' + r.done) } catch { /* хранилище закрыто */ }
    for (const s of r.scripts) await load('script', { type: s.type, async: false, ...(s.src ? { src: s.src } : { textContent: s.text }) })
    await Promise.race([document.fonts.ready, new Promise((done) => setTimeout(done, 1500))])
    const mark = r.hash && document.getElementById(r.hash)
    if (mark) mark.scrollIntoView({ behavior: 'instant' })
    else if (r.scroll) scrollTo({ top: r.scroll, behavior: 'instant' })
    up({ type: 'shown' })
    // Полосы телефона над и под страницей берут её цвет: сверху цвет шапки, снизу цвет закреплённой кнопки
    const bar = document.querySelector('.nav, .bar'), dock = document.getElementById('dock')
    const tone = () => { const c = getComputedStyle(bar), top = (c.getPropertyValue('--nb') || c.getPropertyValue('--tone')).trim(); up({ type: 'tone', top, bottom: dock?.offsetHeight ? getComputedStyle(dock).backgroundColor : c.getPropertyValue('--fb').trim() || top }) }
    if (bar) { tone(); const o = new MutationObserver(tone); o.observe(bar, { attributes: true, attributeFilter: ['data-bar', 'style'] }); if (dock) o.observe(dock, { attributes: true, attributeFilter: ['hidden'] }) }
    let timer, told = 0
    addEventListener('scroll', () => { if (performance.now() - told > 2000) { told = performance.now(); up({ type: 'moving' }) } }, { passive: true })
    addEventListener('scroll', () => { clearTimeout(timer); timer = setTimeout(() => up({ type: 'scroll', y: scrollY }), 120) }, { passive: true })
  }
  addEventListener('message', (e) => {
    if (e.source !== parent) return
    const m = e.data
    if (m.type === 'hello') up({ type: 'ready' })
    else if (m.type === 'render') render(m.page).catch((err) => up({ type: 'broken', text: String(err) }))
    else if (m.type === 'by') scrollBy({ top: m.dy, behavior: 'instant' })
    else if (m.type === 'reply') { asked.get(m.id)?.(m.data); asked.delete(m.id) }
    else if (m.type === 'fill') { const el = document.getElementById(m.field); if (el) { el.value = m.value; el.dispatchEvent(new Event('input', { bubbles: true })); el.form.requestSubmit() } }
  })

  /** Куда ведёт адрес: сайт, кабинет или внешняя страница. */
  const target = (u) => {
    if (u.hostname === 'site.invalid') return 'site'
    if (u.pathname.startsWith('/cab/')) return 'cab'
    return u.origin === new URL(document.baseURI).origin ? kind : ''
  }
  addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href]')
    if (!a || e.defaultPrevented || a.getAttribute('href').startsWith('#')) return
    const u = new URL(a.href), to = target(u)
    if (!to) { a.target = '_blank'; a.rel = 'noopener'; return }
    e.preventDefault()
    up({ type: 'go', to, path: u.pathname.replace(/^\/cab(?=\/)/, ''), search: u.search, hash: u.hash.slice(1) })
  })
  function send(form, by) {
    const u = new URL(by?.getAttribute('formaction') || form.getAttribute('action') || at, new URL('/', document.baseURI)), data = new FormData(form)
    if (by?.name) data.append(by.name, by.value)
    const method = (form.getAttribute('method') ?? 'get').toUpperCase(), path = u.pathname.replace(/^\/cab(?=\/)/, '')
    if (method === 'GET') { for (const [k, v] of data) u.searchParams.set(k, v); return up({ type: 'go', to: 'cab', path, search: u.search, hash: '' }) }
    up({ type: 'send', path, search: u.search, entries: [...data], multi: form.enctype === 'multipart/form-data' })
  }
  addEventListener('submit', (e) => { if (e.defaultPrevented) return; e.preventDefault(); send(e.target, e.submitter) })
  HTMLFormElement.prototype.submit = function () { send(this) }
  up({ type: 'ready' })
}
