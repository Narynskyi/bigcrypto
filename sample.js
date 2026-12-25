/** Курсы и тестовые данные показа. Одни и те же для сайта и кабинета. */
const at = (min) => new Date(Date.now() - min * 60000).toISOString()
export const PAIRS = [
  { coin: 'USDT:TRC20', buys: '88.5', sells: '87', min: '1000', max: '1000000' },
  { coin: 'USDT:ERC20', buys: '88.9', sells: '86.7', min: '5000', max: '1000000' },
]
export const SWAPS = [
  { base: 'BTC:BTC', quote: 'USDT:TRC20', buys: '96000', sells: '94500', min: '50', max: '100000' },
  { base: 'ETH:ERC20', quote: 'USDT:ERC20', buys: '3400', sells: '3330', min: '50', max: '100000' },
]
/** Ответ /api/rates, пока кабинет показа ещё не запущен. */
export const rates = () => ({
  open: true, now: new Date().toISOString(),
  pairs: PAIRS.map((p) => { const [asset, network] = p.coin.split(':'); return { asset, network, fiat: 'KGS', client_buys: p.buys, client_sells: p.sells, updated_at: at(25) } }),
  swaps: SWAPS.map((s) => { const [base, base_net] = s.base.split(':'), [quote, quote_net] = s.quote.split(':'); return { id: [base, base_net, quote, quote_net].join('-'), base, base_net, quote, quote_net, client_buys: s.buys, client_sells: s.sells, updated_at: at(25) } }),
})
