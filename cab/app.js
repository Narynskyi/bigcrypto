import './shared/guilloche.js'

// Подписи приходят со страницы: язык выбирает клиент, а сценарий один.
const T = JSON.parse(document.body.dataset.t || '{}')
const USER = document.body.dataset.u || ''
const $ = (id) => document.getElementById(id)
const fill = (s, ...a) => String(s ?? '').replace(/\{(\d)\}/g, (_, i) => a[i] ?? '')

// ——— черновики: набранное переживает обновление страницы и истёкший сеанс, но только в этой вкладке ———
const store = (() => { try { sessionStorage.setItem('bc:probe', '1'); sessionStorage.removeItem('bc:probe'); return sessionStorage } catch { return null } })()
const draftKey = (name) => 'bc:' + USER + ':' + name
const here = new URL(location.href)
// Форма принята сервером: её черновик больше не нужен.
if (here.searchParams.has('done')) {
  store?.removeItem(draftKey(here.searchParams.get('done')))
  here.searchParams.delete('done')
  history.replaceState(null, '', here.pathname + here.search + here.hash)
}
// Отметки о согласии и рисках в черновик не попадают: их человек ставит каждый раз сам.
const SKIP = new Set(['key', 'rate', 'confirm', 'consent', 'risk'])
if (store && USER) for (const form of document.querySelectorAll('form[data-draft]')) {
  const key = draftKey(form.dataset.draft), note = form.querySelector('[data-draft-note]')
  const fields = () => [...form.elements].filter((el) => el.name && !SKIP.has(el.name) && !['BUTTON', 'FIELDSET'].includes(el.tagName) && !['file', 'hidden', 'submit', 'button'].includes(el.type))
  const read = () => { const d = {}; for (const el of fields()) { if (el.type === 'radio') { if (el.checked) d[el.name] = el.value } else d[el.name] = el.type === 'checkbox' ? el.checked : el.value } return d }
  const apply = (d) => {
    for (const el of fields()) {
      if (!(el.name in d)) continue
      if (el.type === 'radio') el.checked = d[el.name] === el.value
      else if (el.type === 'checkbox') el.checked = !!d[el.name]
      else if (el.tagName !== 'SELECT' || [...el.options].some((o) => o.value === d[el.name] && !o.disabled)) el.value = d[el.name]
    }
  }
  const told = () => { if (note) { note.hidden = false; note.textContent = T.draft } }
  // Сервер прислал чистую форму: если в этой вкладке остался черновик, возвращаем его.
  if (form.dataset.fresh === '1') { try { const d = JSON.parse(store.getItem(key) || 'null'); if (d) { apply(d); told() } } catch { /* испорченный черновик не мешает работе */ } }
  let timer
  form.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => { try { store.setItem(key, JSON.stringify(read())); told() } catch { /* хранилище переполнено или закрыто */ } }, 400) })
}
for (const form of document.querySelectorAll('form[data-logout]')) form.addEventListener('submit', () => { if (store) for (const k of Object.keys(store)) if (k.startsWith('bc:')) store.removeItem(k) })

// ——— ошибки: фокус на перечне, ссылка ведёт прямо в поле ———
document.querySelector('[data-focus]')?.focus()
for (const a of document.querySelectorAll('.note.bad a[href^="#"]')) a.addEventListener('click', (e) => {
  const el = $(a.getAttribute('href').slice(1)), target = el?.matches('input, select, textarea') ? el : el?.querySelector('input, select, textarea')
  if (target) { e.preventDefault(); target.focus(); target.scrollIntoView({ block: 'center' }) }
})

// ——— файлы: проверяем размер до отправки, фото с телефона уменьшаем ———
const MAX = T.max || 10 * 1024 * 1024
/** Сторона, на которой документ ещё хорошо читается, а файл уже невелик. */
const SIDE = 2500
async function shrink(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 1.5 * 1024 * 1024) return file
  try {
    const bmp = await createImageBitmap(file), k = Math.min(1, SIDE / Math.max(bmp.width, bmp.height))
    const c = document.createElement('canvas')
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k)
    const g = c.getContext('2d')
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height)
    const blob = await new Promise((done) => c.toBlob(done, 'image/jpeg', 0.86))
    return blob && blob.size < file.size ? new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : file
  } catch { return file }
}
async function prepare(input) {
  const msg = input.form.querySelector('[data-msg]'), say = (s) => { if (msg) msg.textContent = s }
  if (!input.files.length) { say(''); return false }
  say(T.loading)
  const file = input.files[0], small = await shrink(file)
  if (small !== file) { try { const d = new DataTransfer(); d.items.add(small); input.files = d.files } catch { /* старый браузер: отправим как есть, размер проверит сервер */ } }
  if (input.files[0].size > MAX) { input.value = ''; say(T.big); return false }
  say('')
  return true
}
for (const input of document.querySelectorAll('input[type=file][data-auto], input[type=file][data-check]')) input.addEventListener('change', async () => {
  const form = input.form
  form.dataset.preparing = '1'
  const ok = await prepare(input)
  delete form.dataset.preparing
  if ('auto' in input.dataset) {
    if (!ok) return
    const label = form.querySelector('[data-label]')
    if (label) label.textContent = T.loading
    form.classList.add('busy'); form.submit()
  } else if (form.dataset.waiting) { delete form.dataset.waiting; if (ok) form.requestSubmit(form.submitter_ ?? undefined) }
})

// ——— отправка: одна форма уходит один раз ———
for (const form of document.forms) form.addEventListener('submit', (e) => {
  // Файл ещё уменьшается: отправим, как только он будет готов.
  if (form.dataset.preparing) { e.preventDefault(); form.dataset.waiting = '1'; form.submitter_ = e.submitter; return }
  if (form.dataset.sent) { e.preventDefault(); return }
  form.dataset.sent = '1'; form.classList.add('busy')
  const b = e.submitter
  // Кнопки выключаются после того, как браузер собрал данные: иначе значение нажатой кнопки не уйдёт.
  setTimeout(() => {
    for (const x of form.querySelectorAll('button:not([type=button])')) x.disabled = true
    if (b && 'once' in b.dataset) { b.dataset.label = b.textContent; b.textContent = T.busy }
  }, 0)
})
// Человек вернулся кнопкой «назад»: форма снова рабочая.
addEventListener('pageshow', (e) => {
  if (e.persisted) for (const form of document.forms) {
    delete form.dataset.sent; form.classList.remove('busy')
    for (const x of form.querySelectorAll('button')) { x.disabled = false; if (x.dataset.label) x.textContent = x.dataset.label }
  }
})

// ——— копирование, печать, повторная отправка кода ———
async function copyText(v) {
  try { await navigator.clipboard.writeText(v); return true } catch { /* нет доступа к буферу: пробуем по-старому */ }
  const a = document.createElement('textarea')
  a.value = v; a.readOnly = true; a.className = 'vh'; document.body.append(a); a.select()
  let ok = false
  try { ok = document.execCommand('copy') } catch { ok = false }
  a.remove()
  return ok
}
for (const b of document.querySelectorAll('[data-copy]')) {
  b.hidden = false
  b.addEventListener('click', async () => {
    if (!(await copyText(b.dataset.copy))) return
    b.textContent = T.copied; b.classList.add('done')
    // Одинаковый текст программа экранного доступа второй раз не прочитает, поэтому сначала очищаем строку.
    const live = document.querySelector('[data-copied]')
    if (live) { live.textContent = ''; setTimeout(() => { live.textContent = T.copied + ': ' + b.dataset.copy }, 50) }
    clearTimeout(b.timer_); b.timer_ = setTimeout(() => { b.textContent = T.copy; b.classList.remove('done') }, 2000)
  })
}
for (const b of document.querySelectorAll('[data-print]')) { b.hidden = false; b.addEventListener('click', () => print()) }
for (const b of document.querySelectorAll('button[data-wait]')) {
  let left = Number(b.dataset.wait) || 0
  const label = b.textContent
  const tick = () => { b.disabled = left > 0; b.textContent = left > 0 ? fill(T.wait, left) : label; if (left-- > 0) setTimeout(tick, 1000) }
  tick()
}

// ——— анкета: подпись и клавиатура поля с номером зависят от страны ———
const taxBox = document.querySelector('[data-tax]')
if (taxBox) {
  const X = JSON.parse(taxBox.dataset.tax), input = $('tax_id'), land = $('citizenship'), left = $('tax_id-c')
  const sync = () => {
    const kg = land.value === 'KG'
    taxBox.querySelector('label').textContent = kg ? X.kgLabel : X.otherLabel
    $('tax_id-h').textContent = kg ? X.kgHint : X.otherHint
    if (kg) { input.inputMode = 'numeric'; input.maxLength = 14; input.pattern = X.kgPattern } else { input.removeAttribute('inputmode'); input.maxLength = 36; input.removeAttribute('pattern') }
    const phone = $('phone')
    if (phone) phone.placeholder = kg ? '+996 555 123 456' : '+'
    const n = input.value.replace(/\D/g, '').length
    left.textContent = kg && n > 0 && n < 14 ? fill(T.digits, 14 - n) : ''
  }
  land.addEventListener('change', sync); input.addEventListener('input', sync); sync()
}

// ——— новая заявка ———
const f = $('order-form')
if (f) {
  const D = JSON.parse(f.dataset.deals), E = f.elements
  const nice = (n, d) => { const s = (Math.floor(n * 10 ** d + 1e-9) / 10 ** d).toLocaleString('ru-RU', { maximumFractionDigits: d }); return D.t.point === ',' ? s : s.replace(',', D.t.point) }
  const short = (s) => (s.length > 14 ? s.slice(0, 6) + '…' + s.slice(-4) : s)
  /** Прежние кошельки и счета клиента для выбранной сети: подставляются одним касанием, проверку всё равно проходят. */
  const offer = (name, items, cut) => {
    const box = f.querySelector('[data-prev="' + name + '"]'), input = E[name]
    if (!box || !input) return
    const list = items.filter((b) => b.value !== input.value.trim()).slice(0, 3), sig = list.map((b) => b.value).join('|')
    box.hidden = !list.length
    if (box.dataset.sig === sig) return
    box.dataset.sig = sig
    box.replaceChildren(...list.map((b) => {
      const el = document.createElement('button')
      el.type = 'button'; el.className = 'link'; el.textContent = fill(D.t.use, cut(b.value), b.number)
      el.addEventListener('click', () => { input.value = b.value; input.dispatchEvent(new Event('input', { bubbles: true })); input.focus() })
      return el
    }))
  }
  const unit = (id, code) => { $(id).textContent = code; $(id).closest('.cur').dataset.cur = code }
  let touched = false
  // Точную сумму считает сервер; здесь только предварительный показ.
  const show = () => {
    const side = E.side.value, swap = side === 'swap'
    const x = swap ? D.swaps.find((s) => s.id === E.swap.value) : D.pairs.find((p) => p.id === E.pair.value)
    if (!x) return
    const rate = swap ? x.rate : side === 'buy' ? x.buy : x.sell, divide = swap ? x.buy : side === 'buy'
    const give = swap ? x.give : side === 'buy' ? x.quote : x.base, get = swap ? x.get : side === 'buy' ? x.base : x.quote
    const digits = !swap && side === 'sell' ? 2 : x.scale, lim = swap ? x.lim : x.lim[side], lo = +lim[0], hi = +lim[1]
    E.rate.value = rate
    E.payout.required = side === 'sell'
    if (E.get_wallet) E.get_wallet.required = swap
    const v = Number(E.amount.value.replace(/\s/g, '').replace(',', '.'))
    const sum = v > 0 ? nice(divide ? v / rate : v * rate, digits) : ''
    unit('unit', give); unit('get-unit', get)
    $('get-box').hidden = false; $('result').classList.toggle('long', sum.length > 10)
    // Валюту глазами видно на пилюле рядом, а программе экранного доступа она нужна вместе с числом.
    const word = document.createElement('span')
    word.className = 'vh'; word.textContent = sum && ' ' + get
    if ($('result').textContent !== (sum || '0') + word.textContent) $('result').replaceChildren(sum || '0', word)
    // Итог у кнопки повторяет обе суммы: расчёт к этому месту уже ушёл с экрана.
    $('sums').hidden = !sum
    $('sum-give').textContent = nice(v || 0, 8) + ' ' + give; $('sum-get').textContent = sum + ' ' + get
    $('rate').textContent = D.t.rate + ': ' + nice(+rate, 6) + ' ' + x.quote + ' = 1 ' + x.base
    $('updated').textContent = fill(D.t.updated, x.updated)
    // Пределы названы в той единице, которую человек вводит.
    $('limits').textContent = fill(D.t.limits, nice(lo, 8), nice(hi, 8), give)
    if (touched) {
      const bad = v > 0 && v < lo ? fill(D.t.low, nice(lo, 8), give) : v > hi ? fill(D.t.high, nice(hi, 8), give) : ''
      $('amount-e').textContent = bad
      // Сумму вне пределов браузер не отправит; сервер всё равно проверяет её сам.
      E.amount.setCustomValidity(bad)
      if (bad) E.amount.setAttribute('aria-invalid', 'true'); else E.amount.removeAttribute('aria-invalid')
    }
    // Что именно вписывать в поле кошелька, зависит от операции и сети.
    $('wallet-l').textContent = swap ? fill(D.t.from, x.give, x.giveNet) : D.t.wallet
    $('wallet-h').textContent = swap ? '' : fill(side === 'buy' ? D.t.walletBuy : D.t.walletSell, x.base, x.net)
    if (swap && $('get_wallet-l')) $('get_wallet-l').textContent = fill(D.t.to, x.get, x.getNet)
    if (swap && $('nets')) $('nets').textContent = fill(D.t.nets, x.giveNet, x.getNet)
    offer('wallet', D.book.filter((b) => b.net === (swap ? x.giveNetId : x.netId)), short)
    offer('get_wallet', swap ? D.book.filter((b) => b.net === x.getNetId) : [], short)
    offer('payout', side === 'sell' ? D.payouts : [], (s) => (s.length > 40 ? s.slice(0, 40) + '…' : s))
  }
  const changed = () => { touched = true; show() }
  f.addEventListener('input', changed); f.addEventListener('change', changed); show()
}

// ——— меню телефона: закрывается нажатием мимо и клавишей Escape ———
const menu = document.querySelector('.menu')
if (menu) {
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && menu.open) { menu.open = false; menu.querySelector('summary').focus() } })
  document.addEventListener('pointerdown', (e) => { if (menu.open && !menu.contains(e.target)) menu.open = false })
}
