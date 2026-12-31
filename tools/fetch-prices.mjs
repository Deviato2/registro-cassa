// Scarica le chiusure giornaliere degli ETF noti e scrive prices.json
// (solo ticker/prezzo/data pubblici: nessun dato personale).
// Fonte: Yahoo Finance chart API (non ufficiale). ZPRV/ZPRX non sono
// quotati a Milano: si usa Xetra in EUR (ZPRV.DE / ZPRX.DE).
// Se una fonte fallisce, si conserva il prezzo precedente nel file.
import fs from 'node:fs';

const MAP = { XEON:'XEON.MI', SWDA:'SWDA.MI', SWRD:'SWRD.MI', AEEM:'AEEM.MI', ZPRV:'ZPRV.DE', ZPRX:'ZPRX.DE' };
const OUT = new URL('../prices.json', import.meta.url);
let prev = { prices:{} };
try { prev = JSON.parse(fs.readFileSync(OUT,'utf8')); } catch(e) {}
const prices = { ...(prev.prices||{}) };
let ok = 0;
for (const [ticker, sym] of Object.entries(MAP)) {
  let done = false;
  for (const host of ['query1.finance.yahoo.com','query2.finance.yahoo.com']) {
    try {
      const res = await fetch(`https://${host}/v8/finance/chart/${sym}?range=5d&interval=1d`,
        { headers:{ 'User-Agent':'Mozilla/5.0' } });
      if (!res.ok) throw new Error('http '+res.status);
      const j = await res.json();
      const r = j.chart.result[0];
      const closes = r.indicators.quote[0].close.filter(x=>x!=null);
      const ts = r.timestamp[r.timestamp.length-1];
      const p = closes[closes.length-1] ?? r.meta.regularMarketPrice;
      if (!(p>0)) throw new Error('prezzo assente');
      prices[ticker] = { p:+p.toFixed(4), d:new Date(ts*1000).toISOString().slice(0,10), src:'yahoo:'+sym };
      ok++; done = true; break;
    } catch(e) { console.error(ticker, host, String(e.message||e)); }
  }
  if (!done) console.error(ticker, 'conservo prezzo precedente', prices[ticker]||'nessuno');
}
const out = { updated:new Date().toISOString(), source:'yahoo-finance-chiusure', prices };
fs.writeFileSync(OUT, JSON.stringify(out,null,2)+'\n');
console.log('prezzi aggiornati:', ok, '/', Object.keys(MAP).length);
if (!ok) process.exit(1);
