/** Оболочка показа: хранит страницы сайта, запускает кабинет, меняет страницы без мигания и ведёт историю переходов. */
import { rates } from './sample.js'

const SQL_JS = 'https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.13.0/sql-asm.js'
const el = (id) => document.getElementById(id)
const stage = el('stage'), bar = el('bar'), wait = el('wait'), line = el('line'), say = el('say'), act = el('act'), box = el('letters')

// ——— страницы сайта: по файлу на язык ———
const books = new Map()
const langOf = (path) => /^\/(ky|en)\//.exec(path)?.[1] ?? 'ru'
function book(lang) {
  if (!books.has(lang)) books.set(lang, fetch('pages/' + lang + '.json').then((r) => { if (!r.ok) throw new Error('Страницы: ответ ' + r.status); return r.json() }).then((list) => new Map(list.map((p) => [p.path, p]))).catch((e) => { books.delete(lang); throw e }))
  return books.get(lang)
}

// ——— кабинет: запускается при первом входе ———
let cabinet = null, live = null
/** Картинка вместо настоящих документов готовых клиентов. */
function sample(name) {
  const c = Object.assign(document.createElement('canvas'), { width: 800, height: 500 }), g = c.getContext('2d')
  g.fillStyle = '#F4FBF7'; g.fillRect(0, 0, 800, 500); g.fillStyle = '#1B1330'; g.font = '700 44px sans-serif'; g.textAlign = 'center'; g.fillText('Образец документа', 400, 240); g.font = '28px sans-serif'; g.fillText(name, 400, 300)
  return new Promise((done) => c.toBlob((b) => done(new File([b], name, { type: 'image/jpeg' })), 'image/jpeg', .8))
}
const boot = () => (cabinet ??= (async () => {
  if (!self.initSqlJs) await new Promise((done, fail) => document.head.append(Object.assign(document.createElement('script'), { src: SQL_JS, onload: done, onerror: () => fail(new Error('База показа не загрузилась')) })))
  const m = await import('./cab/backend.js')
  await m.start(self.initSqlJs, sample)
  return (live = m)
})().catch((e) => { cabinet = null; throw e }))

/** Кабинет готовится заранее, но только в тишине: сборка базы занимает телефон почти на секунду, и во время прокрутки страница бы дёрнулась. */
let quiet = 0
const rest = () => { clearTimeout(quiet); if (!cabinet) quiet = setTimeout(() => boot().catch(() => {}), 8000) }

// ——— рамки: новая страница готовится под текущей и показывается, когда собрана ———
const frames = new Map(), spare = {}
function frame(kind, f = Object.assign(document.createElement('iframe'), { className: 'next', title: kind === 'site' ? 'Сайт' : 'Кабинет', src: kind + '.html', tabIndex: -1 })) {
  const x = { f, kind }
  x.ready = new Promise((done) => { x.isReady = done })
  x.shown = new Promise((done, fail) => { x.isShown = done; x.isBroken = fail })
  x.shown.catch(() => {})
  if (!f.isConnected) stage.append(f)
  frames.set(f.contentWindow, x)
  return x
}
const drop = (x) => { frames.delete(x.f.contentWindow); x.f.remove() }
let cur = null, here = null, turn = 0, role = 'client', busy = 0, soon = 0
const last = { client: '/', staff: '/staff' }

const late = (ms, text) => new Promise((_, fail) => setTimeout(() => fail(new Error(text)), ms))
async function mount(kind, page, my) {
  const x = spare[kind] ?? frame(kind)
  spare[kind] = null
  try {
    await Promise.race([x.ready, late(20000, 'Страница не открылась')])
    x.f.contentWindow.postMessage({ type: 'render', page }, '*')
    await Promise.race([x.shown, late(20000, 'Страница не собралась')])
  } catch (e) { drop(x); throw e }
  if (my !== turn) return drop(x)
  const old = cur
  cur = x
  x.f.className = ''; x.f.tabIndex = 0
  document.title = page.title
  if (old) drop(old)
  wait.hidden = true
  // Клавиши прокрутки действуют там, где фокус. При первом открытии его тоже отдаём странице, если показ не вложен в чужую.
  if (old || self === top) x.f.focus({ preventScroll: true })
  // Запасные рамки готовим, когда новая страница уже показалась и ожила: раньше они отнимали бы время у неё самой.
  clearTimeout(soon)
  soon = setTimeout(() => { for (const k of ['site', 'cab']) spare[k] ??= frame(k) }, old ? 600 : 2500)
}

// ——— адреса: показ запоминает каждую открытую страницу под коротким именем в #адресе ———
const places = new Map()
const slug = (to) => (to.kind === 'cab' ? 'cabinet' + to.path : to.path === '/' ? 'home' : to.path.replace(/^\/(ky|en)\/$/, '$1-home')).replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').replace(/([0-9a-f]{6})[0-9a-f]{26}/g, '$1') || 'home'
function place(to, push) {
  if (here) places.set(slug(here), here)
  here = to
  places.set(slug(to), to)
  if (push && location.hash.slice(1) !== slug(to)) location.hash = slug(to)
}
async function open(to, push = true) {
  const my = ++turn
  line.hidden = false; busy++
  try { await (to.kind === 'site' ? openSite(to, push, my) : openCabinet(to, push, my)) } catch (e) { if (my === turn) broken(e, () => open(to, push)) } finally { if (!--busy) line.hidden = true }
}
function broken(e, again) {
  console.error(e)
  wait.hidden = !!cur
  const b = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Попробовать снова', onclick: again })
  if (cur) { bar.hidden = false; tell('Не открылось. Проверьте связь и нажмите ещё раз.'); offer('Повторить', again) } else wait.replaceChildren('Показ не загрузился. Проверьте связь.', b)
}
async function openSite(to, push, my) {
  const page = (await book(langOf(to.path))).get(to.path)
  if (!page) return open({ kind: 'site', path: '/' }, push)
  await mount('site', { ...page, attrs: [], hash: to.hash, scroll: to.scroll }, my)
  if (my !== turn) return
  bar.hidden = true
  stage.style.bottom = ''
  place(to, push)
}
async function openCabinet(to, push, my) {
  if (!live) { bar.hidden = false; tell('Запускаем кабинет. В первый раз это занимает несколько секунд.'); fitBar() }
  const m = await boot()
  if (my !== turn) return
  const who = to.path.startsWith('/staff') ? 'staff' : to.role ?? 'client'
  if (who === 'staff' && !m.signedIn('staff')) await m.signIn('staff', m.STAFF)
  const r = await m.request(who, to.entries ? 'POST' : 'GET', to.path + (to.search ?? ''), to.entries, to.multi)
  if (my !== turn) return
  role = who
  if (!String(r.type).startsWith('text/html')) return openFile(r, to, push, my)
  const doc = new DOMParser().parseFromString(r.data, 'text/html'), u = new URL(r.url, 'https://cabinet.invalid')
  for (const s of doc.body.querySelectorAll('script')) s.remove()
  for (const a of doc.body.querySelectorAll('[autofocus]')) a.removeAttribute('autofocus')
  await mount('cab', {
    lang: doc.documentElement.lang, title: doc.title, css: [], attrs: [...doc.body.attributes].map((a) => [a.name, a.value]), body: doc.body.innerHTML.replaceAll('/static/img/coin-', 'coins/').replaceAll('/static/img/', 'cab/img/'),
    scripts: [{ type: 'module', src: 'cab/app.js' }], at: u.pathname, hash: u.hash.slice(1) || to.hash, scroll: to.scroll, done: u.searchParams.get('done'),
  }, my)
  if (my !== turn) return
  // Ответ с ошибкой живёт по адресу формы: вернуться можно только на саму страницу, а не на отправку.
  const at = to.entries && !r.moved ? here : { kind: 'cab', path: u.pathname, search: u.search.replace(/([?&])done=\w+/, '$1'), role: who }
  place(at, push)
  last[who] = at.path
  await panel()
}
async function openFile(r, to, push, my) {
  const url = r.type === 'application/pdf' ? '' : await new Promise((done) => { const f = new FileReader(); f.onload = () => done(f.result); f.readAsDataURL(new Blob([r.data], { type: r.type })) })
  await mount('cab', { lang: 'ru', title: 'Файл', css: [], attrs: [['class', 't-pale']], scripts: [], body: '<main><div class="top"><div class="wrap"><h1>Файл</h1></div></div><div class="wrap sheet">' + (url ? '<img alt="Загруженный файл" style="max-width:100%;border-radius:16px" src="' + url + '">' : '<p>PDF на сайте скачивается, в показе он не открывается.</p>') + '</div></main>' }, my)
  if (my !== turn) return
  place({ ...to, kind: 'cab' }, push)
  await panel()
}

// ——— полоса управления кабинетом ———
const tell = (...x) => say.replaceChildren(...x)
const offer = (text, fn) => { act.hidden = !text; act.textContent = text ?? ''; act.onclick = fn ?? null }
const badge = (b, n) => { b.hidden = !n; b.textContent = n || '' }
const fitBar = () => { stage.style.bottom = bar.hidden ? '' : bar.offsetHeight + 'px' }
let seen = 0
async function panel() {
  bar.hidden = false
  for (const b of document.querySelectorAll('#who button')) b.setAttribute('aria-pressed', String(b.dataset.role === role))
  badge(document.querySelector('[data-role=staff] b'), await live.waiting())
  badge(document.querySelector('#post b'), live.letters.length - seen)
  offer()
  const code = live.letters.find((x) => x.code), path = here.path
  if (role === 'client' && path === '/login') {
    tell('Впишите любую почту: письмо придёт сюда, в показ. Или войдите клиентом, у которого уже есть заявки.')
    offer('Готовый клиент', async () => { await live.signIn('client', live.CLIENT).then((r) => open({ kind: 'cab', path: r.url, search: '' })).catch((e) => tell(e.message)) })
  } else if (path === '/login/code' && code) {
    const s = document.createElement('strong')
    s.textContent = code.code
    tell('Пришло письмо, код входа ', s)
    offer('Вставить код', () => cur.f.contentWindow.postMessage({ type: 'fill', field: 'code', value: code.code }, '*'))
  } else tell(role === 'staff' ? 'Вы сотрудник. Решение сразу увидит клиент: переключитесь на него.' : 'Показ: данные остаются в этой странице. На заявки отвечает сотрудник, переключитесь на него.')
  fitBar()
}
/** Сотруднику открываем то, что клиент сейчас ждёт: его заявку или очередь профилей. Клиент возвращается на свою страницу. */
document.querySelector('#who').addEventListener('click', (e) => {
  const r = e.target.closest('button')?.dataset.role, order = /^\/orders\/([0-9a-f]{32})/.exec(here?.path)
  if (r) open({ kind: 'cab', path: r === 'client' || role === r ? last[r] : order ? '/staff/orders/' + order[1] : /^\/(start.*)?$/.test(here?.path) ? '/staff' : last.staff, role: r })
})
/** Закрыли клавиатурой: фокус на кнопке «Письма». Мышью, пальцем или действием на странице: фокус у страницы, иначе её не прокрутить клавишами. */
function letters(on, back = cur.f) {
  box.hidden = !on
  el('post').setAttribute('aria-expanded', String(on))
  // Страница уже в фокусе: повторный вызов выбил бы курсор из поля, в котором пишут.
  if (!on) { if (document.activeElement !== back) back.focus({ preventScroll: true }); return }
  seen = live?.letters.length ?? 0
  badge(document.querySelector('#post b'), 0)
  const list = live?.letters ?? []
  box.querySelector('ul').replaceChildren(...(list.length ? list : [{ subject: 'Писем пока нет', to: '', text: '' }]).map((x) => {
    const li = document.createElement('li'), put = (tag, text) => { if (!text) return; const n = document.createElement(tag); n.textContent = text; li.append(n) }
    put('strong', x.subject); put('p', x.text.replace(/https:\/\/cabinet\.invalid\S*/g, '(ссылка на кабинет)')); put('small', x.to && 'Кому: ' + x.to)
    return li
  }))
  box.focus()
}
const from = (e) => (e.detail ? cur.f : el('post'))
el('post').addEventListener('click', (e) => letters(box.hidden, from(e)))
el('shut').addEventListener('click', (e) => letters(false, from(e)))
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !box.hidden) letters(false, el('post')) })
// Полоса лежит вне рамки: колесо и палец над ней прокручивают страницу.
const nudge = (dy) => cur?.f.contentWindow.postMessage({ type: 'by', dy }, '*')
let finger = 0
bar.addEventListener('wheel', (e) => { if (!e.ctrlKey) nudge(e.deltaY * [1, 40, innerHeight][e.deltaMode]) }, { passive: true })
bar.addEventListener('touchstart', (e) => { finger = e.touches[0].clientY }, { passive: true })
bar.addEventListener('touchmove', (e) => { if (e.touches.length > 1) return; const y = e.touches[0].clientY; nudge(finger - y); finger = y }, { passive: true })
addEventListener('resize', fitBar)

// ——— сообщения от страниц ———
addEventListener('message', async (e) => {
  const x = frames.get(e.source), m = e.data
  if (!x || !m) return
  if (m.type === 'ready') return x.isReady()
  if (m.type === 'shown') return x.isShown()
  if (m.type === 'broken') return x.isBroken(new Error(m.text))
  if (m.type === 'rates') { const data = live ? await live.rates() : rates(); return x.f.contentWindow?.postMessage({ type: 'reply', id: m.id, data }, '*') }
  if (x !== cur) return
  if (!box.hidden) letters(false)
  if (m.type === 'moving') rest()
  else if (m.type === 'scroll') { if (here) here.scroll = m.y; rest() }
  else if (m.type === 'say') { tell(m.text); fitBar() }
  else if (m.type === 'tone') { document.querySelector('meta[name=theme-color]').content = m.top; document.documentElement.style.background = document.body.style.background = bar.hidden ? m.bottom : '#0F0A1D' }
  else if (m.type === 'go') {
    if (m.to === 'site') return open({ kind: 'site', path: m.path, hash: m.hash })
    open({ kind: 'cab', path: m.path, search: m.search, hash: m.hash, role })
  } else if (m.type === 'send') open({ kind: 'cab', path: m.path, search: m.search, entries: m.entries, multi: m.multi, role })
})
addEventListener('hashchange', () => { const name = location.hash.slice(1); if (here && name !== slug(here)) open(places.get(name) ?? { kind: 'site', path: '/' }, false) })

// Показ обновили, а браузер держит прежнюю копию: открываем новую. Начатую в кабинете работу не прерываем.
const mine = document.documentElement.dataset.v
async function fresh() {
  if (!mine || here?.kind === 'cab') return
  const v = await fetch(new URL('version.txt', location.href), { cache: 'no-store' }).then((r) => (r.ok ? r.text() : ''), () => '')
  if (/^v[0-9a-f]{8}$/.test(v) && v !== mine && location.search !== '?' + v) location.replace(location.pathname + '?' + v + location.hash)
}
addEventListener('visibilitychange', () => { if (!document.hidden) fresh() })
addEventListener('pageshow', (e) => { if (e.persisted) fresh() })
fresh()

// Ссылка вида #license или #ky-documents-offer открывает сразу нужный раздел; кабинет всегда начинается со входа.
const name = location.hash.slice(1)
let start = { kind: 'site', path: '/' }
if (name.startsWith('cabinet')) start = { kind: 'cab', path: name.startsWith('cabinet-staff') ? '/staff' : '/login' }
else if (name && name !== 'home') { const lang = /^(ky|en)-/.exec(name)?.[1] ?? 'ru', all = await book(lang).catch(() => new Map()); for (const path of all.keys()) if (slug({ kind: 'site', path }) === name) start = { kind: 'site', path } }
// Первая рамка стоит уже в index.html и грузится вместе с этим файлом. Готова она или нет, неизвестно, поэтому спрашиваем.
spare.site = frame('site', stage.querySelector('iframe'))
spare.site.f.contentWindow.postMessage({ type: 'hello' }, '*')
await open(start, false)
rest()
