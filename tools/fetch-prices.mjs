// Scarica le chiusure giornaliere degli ETF (Yahoo Finance) e i prezzi
// dei bond (pagine pubbliche Teleborsa) e scrive prices.json.
// Solo ticker/prezzo/data pubblici: nessun dato personale.
// ZPRV/ZPRX non sono quotati a Milano: si usa Xetra in EUR.
// Se una fonte fallisce o il prezzo e' sospetto, si conserva il
// prezzo precedente nel file e si logga WARN senza far fallire il job
// (il job fallisce solo se non si aggiorna nessuno strumento).
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

export const ETF_MAP = { XEON:'XEON.MI', SWDA:'SWDA.MI', SWRD:'SWRD.MI', AEEM:'AEEM.MI', ZPRV:'ZPRV.DE', ZPRX:'ZPRX.DE' };
export const BONDS = {
  BTP28:'https://www.teleborsa.it/obbligazioni-titoli-di-stato/btp-tf-3-4percent-ap28-eur-it0005521981-it0005521981-SVQwMDA1NTIxOTgx',
  BUND29:'https://www.teleborsa.it/obbligazioni/bund-tf-0-25percent-fb29-eur-de0001102465-de0001102465-REUwMDAxMTAyNDY1',
  FRA29:'https://www.teleborsa.it/obbligazioni/oat-tf-0percent-nv29-eur-fr0013451507-fr0013451507-RlIwMDEzNDUxNTA3',
  ROM27:'https://www.teleborsa.it/obbligazioni/romania-tf-2-375percent-ap27-eur-xs1599193403-xs1599193403-WFMxNTk5MTkzNDAz',
};

/* numero italiano o inglese: "100,17" "1.234,56" "100.17" -> Number|null */
export function parseItNumber(s){
  if(s==null)return null;
  if(typeof s==='number')return Number.isFinite(s)?s:null;
  let t=String(s).trim().replace(/&nbsp;/gi,'').replace(/[€%\s]/g,'');
  if(!/^-?\d[\d.,]*$/.test(t))return null;
  if(t.includes(',')&&t.includes('.'))t=t.replace(/\./g,'').replace(',','.');
  else if(t.includes(','))t=t.replace(',','.');
  const n=Number(t);
  return Number.isFinite(n)?n:null;
}
/* sanity bond: prezzo percentuale plausibile e, se noto il precedente,
   scostamento massimo +-10% (oltre e' quasi certamente parsing errato) */
export function saneBondPrice(p,prev){
  if(!(p>=40&&p<=160))return false;
  if(prev>0&&Math.abs(p-prev)/prev>0.10)return false;
  return true;
}
const NUM='(\\d{1,3}(?:\\.\\d{3})*,\\d{1,6}|\\d+,\\d{1,6}|\\d+\\.\\d{1,6})';
function sane(p,prev){return saneBondPrice(p,prev)?p:null}
function jsonPrice(o,prev,depth){
  if(!o||typeof o!=='object'||depth>6)return null;
  const keys=['lastPrice','ultimoPrezzo','prezzoUltimo','price','prezzo','quotazione','closingPrice','close'];
  for(const k of keys){
    if(k in o){const p=sane(parseItNumber(o[k]),prev);if(p!=null)return p}
  }
  for(const v of Object.values(o)){
    const p=jsonPrice(v,prev,depth+1);if(p!=null)return p;
  }
  return null;
}
/* Parser difensivo pagina Teleborsa: piu' strategie in ordine, dalla
   piu' strutturata alla piu' euristica. Ritorna {p,via} o null.
   Ogni candidato passa il sanity check prima di essere accettato. */
export function parseTeleborsaPrice(html,prev){
  if(!html||typeof html!=='string')return null;
  const h=html.replace(/&nbsp;/gi,' ');
  for(const m of h.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){
    try{const p=jsonPrice(JSON.parse(m[1]),prev,0);if(p!=null)return {p,via:'json-ld'}}catch(e){}
  }
  for(const m of h.matchAll(/<meta[^>]+(?:property|name)=["'][^"']*price[^"']*["'][^>]*>/gi)){
    const c=m[0].match(/content=["']([^"']+)["']/i);
    if(c){const p=sane(parseItNumber(c[1]),prev);if(p!=null)return {p,via:'meta'}}
  }
  for(const m of h.matchAll(new RegExp('"(?:lastPrice|ultimoPrezzo|prezzoUltimo|last|price|prezzo|quotazione|closingPrice)"\\s*:\\s*"?'+NUM+'"?','gi'))){
    const p=sane(parseItNumber(m[1]),prev);if(p!=null)return {p,via:'json-incorporato'};
  }
  for(const m of h.matchAll(new RegExp('data-(?:price|prezzo|last|quotazione|value)=["\']'+NUM+'["\']','gi'))){
    const p=sane(parseItNumber(m[1]),prev);if(p!=null)return {p,via:'data-attr'};
  }
  const labels=['Ultimo prezzo','Prezzo ultimo contratto','Prezzo ultimo','Ultimo contratto',
    'Prezzo di riferimento','Prezzo ufficiale','Quotazione','Chiusura','Ultimo','Prezzo'];
  const text=h.replace(/<script[\s\S]*?<\/script>/gi,' ').replace(/<style[\s\S]*?<\/style>/gi,' ');
  for(const lab of labels){
    const re=new RegExp(lab.replace(/ /g,'\\s+')+'(?:(?![\\d.,])[\\s\\S]){0,160}?'+NUM,'i');
    const m=text.match(re);
    if(m){const p=sane(parseItNumber(m[1]),prev);if(p!=null)return {p,via:'etichetta:'+lab}}
  }
  for(const m of text.matchAll(new RegExp('class=["\'][^"\']*(?:price|prezzo|quotazione|last-value|valore)[^"\']*["\'][^>]*>(?:<[^>]+>|\\s)*'+NUM,'gi'))){
    const p=sane(parseItNumber(m[1]),prev);if(p!=null)return {p,via:'classe'};
  }
  return null;
}

const UA='Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';
async function fetchText(url,headers){
  const res=await fetch(url,{headers:{'User-Agent':UA,'Accept-Language':'it-IT,it;q=0.9',...headers},
    signal:AbortSignal.timeout(20000),redirect:'follow'});
  if(!res.ok)throw new Error('http '+res.status);
  return res.text();
}
const todayRome=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Rome'}).format(new Date());

async function main(){
  const OUT=new URL('../prices.json',import.meta.url);
  let prev={prices:{}};
  try{prev=JSON.parse(fs.readFileSync(OUT,'utf8'))}catch(e){}
  const prices={...(prev.prices||{})};
  let ok=0;const total=Object.keys(ETF_MAP).length+Object.keys(BONDS).length;
  for(const [ticker,sym] of Object.entries(ETF_MAP)){
    let done=false;
    for(const host of ['query1.finance.yahoo.com','query2.finance.yahoo.com']){
      try{
        const j=JSON.parse(await fetchText(`https://${host}/v8/finance/chart/${sym}?range=5d&interval=1d`));
        const r=j.chart.result[0];
        const closes=r.indicators.quote[0].close.filter(x=>x!=null);
        const ts=r.timestamp[r.timestamp.length-1];
        const p=closes[closes.length-1]??r.meta.regularMarketPrice;
        if(!(p>0))throw new Error('prezzo assente');
        prices[ticker]={p:+p.toFixed(4),d:new Date(ts*1000).toISOString().slice(0,10),src:'yahoo:'+sym};
        ok++;done=true;break;
      }catch(e){console.error('WARN',ticker,host,String(e.message||e))}
    }
    if(!done)console.error('WARN',ticker,'conservo prezzo precedente',prices[ticker]||'nessuno');
  }
  for(const [ticker,url] of Object.entries(BONDS)){
    const prevP=prices[ticker]&&prices[ticker].p>0?prices[ticker].p:null;
    let done=false;
    for(let attempt=1;attempt<=2&&!done;attempt++){
      try{
        const html=await fetchText(url,{Accept:'text/html,application/xhtml+xml'});
        const r=parseTeleborsaPrice(html,prevP);
        if(!r)throw new Error('prezzo non trovato nella pagina (html '+html.length+' byte)');
        prices[ticker]={p:+r.p.toFixed(4),d:todayRome(),src:'Teleborsa'};
        console.log(ticker,'Teleborsa',r.p,'via',r.via);
        ok++;done=true;
      }catch(e){
        console.error('WARN',ticker,'tentativo',attempt,String(e.message||e));
        if(attempt<2)await new Promise(r=>setTimeout(r,3000));
      }
    }
    if(!done)console.error('WARN',ticker,'conservo prezzo precedente',prices[ticker]||'nessuno');
  }
  const out={updated:new Date().toISOString(),source:'yahoo-etf+teleborsa-bond',prices};
  fs.writeFileSync(OUT,JSON.stringify(out,null,2)+'\n');
  console.log('prezzi aggiornati:',ok,'/',total);
  if(!ok)process.exit(1);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
  main().catch(e=>{console.error(e);process.exit(1)});
