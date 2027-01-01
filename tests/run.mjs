// Test delle funzioni critiche di Registro Cassa.
// Estrae la sezione "pura" da src/app.html (tra //#PURE-START e //#PURE-END)
// e le funzioni ricorrenze, senza eseguire il resto dell'app.
import fs from 'node:fs';
import assert from 'node:assert';

const html = fs.readFileSync(new URL('../src/app.html', import.meta.url), 'utf8');
const pure = html.split('//#PURE-START')[1].split('//#PURE-END')[0];
// helper data usati dalle ricorrenze (definiti fuori dalla sezione pura)
const helpers = `
const addDays=(d,n)=>{const x=new Date(Date.UTC(+d.slice(0,4),+d.slice(5,7)-1,+d.slice(8,10)+n));return x.getUTCFullYear()+'-'+pad(x.getUTCMonth()+1)+'-'+pad(x.getUTCDate())};
const daysIn=(y,m)=>new Date(y,m,0).getDate();
const daysBetween=(a,b)=>(Date.UTC(+b.slice(0,4),+b.slice(5,7)-1,+b.slice(8,10))-Date.UTC(+a.slice(0,4),+a.slice(5,7)-1,+a.slice(8,10)))/864e5;
`;
const rec = html.match(/function occ\(r,i\)\{[\s\S]*?\n\}\nfunction recDue[\s\S]*?\n\}\nfunction recNext[\s\S]*?\n\}/)[0];
const api = new Function(pure + helpers + rec +
  ';return {parseNum,parseDate,parseCSV,parse1Money,effOf,accountsFrom,evalExpr,recDue,recNext,addMonths,monthsBetween,addDays,daysBetween,' +
  'sumEU,amtFitPx,sameDaysWindow,spendCompare,forecastCalc,medianCents,monthlyNet,patForecastCalc,heatDays,weekdayAvg,catDeltas,balanceSeries,tplClean,parseReleaseBuild,releaseNotes,' +
  'encryptBackup,decryptBackup,isEncBackup,normLook,homeLayoutClean,swipeAction,scrubIndex,seasonHue,sheetScrollKeep,invClean,posPrice,priceSrcLabel,posValue,posPMC,posGain,posSortList,POS_SORTS,invTotals,patrimonioCalc,patLiq,applyBuy,applySell,pacSuggest,snapUpsert,incomeTotals,maturityList,invCsvParse,invCsvExport,invPackParse,invPackExport,invPackSummary,invSectionEmpty};')();
const { addDays, daysBetween, parseNum, parseDate, parseCSV, parse1Money, effOf, accountsFrom, evalExpr, recDue, recNext,
  sumEU, amtFitPx, sameDaysWindow, spendCompare, forecastCalc, medianCents, monthlyNet, patForecastCalc, heatDays, weekdayAvg, catDeltas, balanceSeries, tplClean,
  parseReleaseBuild, releaseNotes, encryptBackup, decryptBackup, isEncBackup,
  normLook, homeLayoutClean, swipeAction, scrubIndex, seasonHue, sheetScrollKeep } = api;

let n = 0;
const eq = (a, b, msg) => { assert.deepStrictEqual(a, b, msg); n++; };

// --- parsing importi italiani ---
eq(parseNum('1.234,56'), 1234.56);
eq(parseNum('12,50'), 12.5);
eq(parseNum('1.234'), 1234);            // migliaia senza decimali
eq(parseNum('€ 45,00'), 45);
eq(parseNum('-30,5'), -30.5);
eq(parseNum('(20,00)'), -20);           // parentesi = negativo
eq(parseNum('1,234.56'), 1234.56);      // formato inglese
eq(parseNum(''), null);
eq(parseNum('abc'), null);
eq(parseNum('12a'), null);

// --- parsing date ---
eq(parseDate('05/01/2026', true), '2026-01-05');
eq(parseDate('2026-01-05', true), '2026-01-05');
eq(parseDate('31/02/2026', true), null); // data inesistente
eq(parseDate('29/02/2024', true), '2024-02-29'); // bisestile
eq(parseDate('29/02/2026', true), null);

// --- espressioni calcolatrice ---
eq(evalExpr('12,5+7,5'.replace(/,/g, '.')), 20);
eq(evalExpr('10×3'), 30);
eq(evalExpr('10÷0'), null);

// --- CSV ---
eq(parseCSV('a;b;c\n1;2;3').rows, [['a','b','c'],['1','2','3']]);
eq(parseCSV('a,"b,c",d').rows, [['a','b,c','d']]);

// --- import 1Money ---
const csv = [
  'DATA;TIPOLOGIA;CONTO;CATEGORIA;IMPORTO;VALUTA;IMPORTO VALUTA;TASSO;TAG;NOTA',
  '05/01/2026;Entrata;Banca;Stipendio;1500,00;EUR;;;;gennaio',
  '06/01/2026;Spesa;Banca;Alimentari (Spesa);50,25;EUR;;;;',
  '07/01/2026;Trasferimento;Banca;Contanti;100,00;EUR;;;;prelievo',
  '32/01/2026;Spesa;Banca;Alimentari;10,00;EUR;;;;data rotta',
  'NOME;BILANCIO',
  'Banca;1349,75',
  'Contanti;100,00',
].join('\n');
const imp = parse1Money(csv);
eq(imp.tx.length, 3);
eq(imp.bad, 1);
eq(imp.tx[0], { d:'2026-01-05', m:150000, t:'e', ac:'Banca', c:'Stipendio', s:'', n:'gennaio', to:'' });
eq(imp.tx[1].c, 'Alimentari'); eq(imp.tx[1].s, 'Spesa'); eq(imp.tx[1].m, 5025);
eq(imp.tx[2].t, 't'); eq(imp.tx[2].to, 'Contanti');
eq(imp.bal, { Banca: 134975, Contanti: 10000 });
eq(parse1Money('foo;bar\n1;2'), null);

// --- saldi: apertura ricavata dal bilancio 1Money ---
const accs = accountsFrom(imp.tx, imp.bal, null);
const banca = accs.find(a => a.name === 'Banca');
eq(banca.open + effOf(imp.tx, 'Banca'), 134975);
eq(effOf(imp.tx, 'Contanti'), 10000);

// --- ricorrenze ---
const mensile = { f:'m', start:'2026-01-31', last:null, end:null };
eq(recDue(mensile, '2026-04-30'), ['2026-01-31','2026-02-28','2026-03-31','2026-04-30']);
eq(recNext({ ...mensile, last:'2026-02-28' }), '2026-03-31');
const sett = { f:'w', start:'2026-01-05', last:'2026-01-12', end:'2026-01-26' };
eq(recDue(sett, '2026-12-31'), ['2026-01-19','2026-01-26']);
eq(recNext({ ...sett, last:'2026-01-26' }), '');
const annuale = { f:'y', start:'2024-02-29', last:null, end:null };
eq(recDue(annuale, '2027-03-01'), ['2024-02-29','2025-02-28','2026-02-28','2027-02-28']);


// --- dashboard: totali entrate/spese ---
const dashTx = [
  { d:'2026-12-01', m:200000, t:'e', ac:'Banca', c:'Stipendio', s:'', n:'', to:'' },
  { d:'2026-12-02', m:5000, t:'u', ac:'Banca', c:'Alimentari', s:'Spesa', n:'', to:'' },
  { d:'2026-12-03', m:1500, t:'u', ac:'Banca', c:'Uscite', s:'', n:'', to:'' },
  { d:'2026-12-04', m:10000, t:'t', ac:'Banca', c:'', s:'', n:'', to:'Contanti' },
];
eq(sumEU(dashTx), { e:200000, u:6500, net:193500 });
eq(sumEU([]), { e:0, u:0, net:0 });

// --- previsione fine mese ---
const fc = forecastCalc({ balance:100000, spentSoFar:31000, earnedSoFar:200000,
  daysElapsed:10, daysTotal:31, plannedIn:0, plannedOut:60000 });
eq(fc.daily, 3100); eq(fc.remaining, 21); eq(fc.rhythm, 65100);
eq(fc.projSpend, 31000 + 60000 + 65100);
eq(fc.projBalance, 100000 - 60000 - 65100);
eq(fc.projNet, 200000 - fc.projSpend);
// ultimo giorno: nessun ritmo residuo
const fcEnd = forecastCalc({ balance:5000, spentSoFar:9000, earnedSoFar:10000,
  daysElapsed:31, daysTotal:31, plannedIn:1000, plannedOut:2000 });
eq(fcEnd.remaining, 0); eq(fcEnd.rhythm, 0); eq(fcEnd.projBalance, 4000);

// --- previsione patrimonio: mediana risparmio netto 6 mesi ---
eq(medianCents([100,300,200]),200);
eq(medianCents([100,200,300,400]),250);
eq(medianCents([-50000,100000,150000]),100000);      // mesi negativi ok
eq(medianCents([]),0);
eq(monthlyNet([
  {d:'2026-10-05',m:200000,t:'e'},{d:'2026-10-06',m:50000,t:'u'},
  {d:'2026-10-07',m:50000,t:'i',s:'buy'},{d:'2026-10-08',m:99900,t:'t'},
  {d:'2026-11-05',m:10000,t:'u'},
],['2026-10','2026-11','2026-12']),[150000,-10000,0]);
// a mano: storia [1000,1200,800,1100,900,5000]€ mediana=(1000+1100)/2=1050€
// giorno 1, già risparmiato 0: atteso residuo 1050, proj 50000+1050
const pf1=patForecastCalc({patrimonio:5000000,history:[100000,120000,80000,110000,90000,500000],currentNet:0,daysElapsed:1,daysTotal:31});
eq(pf1.median,105000); eq(pf1.expectedRemaining,105000); eq(pf1.proj,5105000); eq(pf1.sufficient,true);
// stipendio già arrivato: già +1800€, residuo atteso 1050-1800=-750 (spese in arrivo)
const pf2=patForecastCalc({patrimonio:5000000,history:[100000,120000,80000,110000,90000,500000],currentNet:180000,daysElapsed:10,daysTotal:31});
eq(pf2.expectedRemaining,-75000); eq(pf2.proj,4925000);
// ultimo giorno: residuo 0 qualunque cosa sia successo
eq(patForecastCalc({patrimonio:5000000,history:[100000,120000],currentNet:300000,daysElapsed:31,daysTotal:31}).expectedRemaining,0);
eq(patForecastCalc({patrimonio:5000000,history:[100000,120000],currentNet:300000,daysElapsed:31,daysTotal:31}).proj,5000000);
// storico corto/vuoto: fallback trasparente
eq(patForecastCalc({patrimonio:100000,history:[],currentNet:0,daysElapsed:1,daysTotal:30}).sufficient,false);
eq(patForecastCalc({patrimonio:100000,history:[],currentNet:0,daysElapsed:1,daysTotal:30}).proj,100000);
eq(patForecastCalc({patrimonio:100000,history:[-20000],currentNet:0,daysElapsed:1,daysTotal:30}).proj,80000);
// UI: niente tab Conti, header pulito col nome app (patrimonio solo in dashboard/tab), 5 tab
eq(html.includes("['acc','Conti'"),false);
eq(html.includes('class="hname">Registro Cassa</span>'),true);
eq(html.includes('<span class="hl">Patrimonio totale</span>'),false);
eq(html.includes('Patrimonio totale · ${monthName}'),true);
eq(html.includes('Saldo conti inclusi'),false);
eq(html.includes('Patrimonio previsto fine mese'),true);
eq(html.includes('Composizione patrimonio'),false);
eq(html.includes('Hai messo da parte'),false);
eq(html.includes('Investimenti e patrimonio'),false);

// --- calendario-heatmap ---
const heat = heatDays(dashTx.concat([
  { d:'2026-12-02', m:2500, t:'u', ac:'Banca', c:'Alimentari', s:'', n:'', to:'' },
  { d:'2026-11-02', m:9999, t:'u', ac:'Banca', c:'Alimentari', s:'', n:'', to:'' },
]), 2026, 12, 31);
eq(heat.length, 31); eq(heat[1], 7500); eq(heat[2], 1500); eq(heat[0], 0);

// --- media per giorno della settimana (2026-12-07 è lunedì) ---
const dowT = d => (new Date(d + 'T12:00:00Z').getUTCDay() + 6) % 7;
const addDaysT = (d, n) => { const x = new Date(Date.UTC(+d.slice(0,4), +d.slice(5,7)-1, +d.slice(8,10)+n));
  return x.getUTCFullYear() + '-' + String(x.getUTCMonth()+1).padStart(2,'0') + '-' + String(x.getUTCDate()).padStart(2,'0'); };
const daysBetweenT = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5;
const wd = weekdayAvg([
  { d:'2026-12-07', m:700, t:'u' }, { d:'2026-12-14', m:1400, t:'u' },
  { d:'2026-12-12', m:3000, t:'u' },
], '2026-12-07', '2026-12-20', dowT, daysBetweenT, addDaysT);
eq(wd.avg[0], 1050);            // lunedì: (700+1400)/2
eq(wd.avg[5], 1500);            // sabato: 3000/2 settimane
eq(wd.top, 5);
eq(weekdayAvg([], '2026-12-07', '2026-12-13', dowT, daysBetweenT, addDaysT).any, false);

// --- categorie in crescita/calo ---
eq(catDeltas({ A:100, B:50, C:10 }, { A:80, B:90, D:5 }),
  [ { n:'B', cur:50, prev:90, d:-40 }, { n:'A', cur:100, prev:80, d:20 },
    { n:'C', cur:10, prev:0, d:10 }, { n:'D', cur:0, prev:5, d:-5 } ]);
eq(catDeltas({}, {}), []);

// --- serie del saldo ---
const bs = balanceSeries(dashTx, 1000, ['Banca'],
  [{ k:'2026-12-02', end:'2026-12-02' }, { k:'2026-12-31', end:'2026-12-31' }]);
eq(bs[0].v, 1000 + 200000 - 5000);
eq(bs[1].v, 1000 + 200000 - 6500 - 10000);   // trasferimento fuori da Banca

// --- modelli rapidi: normalizzazione e scarti ---
eq(tplClean({ name:' Caffè ', t:'u', m:150, ac:'Banca', c:'Uscite', s:'Bar', n:'', id:'x1' }),
  { id:'x1', name:'Caffè', t:'u', m:150, ac:'Banca', c:'Uscite', s:'Bar', n:'' });
eq(tplClean({ name:'', t:'u', m:100, ac:'Banca', c:'Uscite' }), null);
eq(tplClean({ name:'X', t:'u', m:-5, ac:'Banca', c:'Uscite' }).m, 0);
eq(tplClean(null), null);

// --- updater: parsing build e novità ---
eq(parseReleaseBuild({ name:'Registro Cassa - APK (build 101)', body:'' }), 101);
eq(parseReleaseBuild({ name:'Registro Cassa - APK', body:'build: 102\n\nNovità: x' }), 102);
eq(parseReleaseBuild({ name:'altro', body:'niente' }), null);
eq(releaseNotes('build: 102\n\nNovità:\n- Home nuova\n- Widget'), '- Home nuova\n- Widget');
eq(releaseNotes('build: 102'), '');

// --- backup cifrato: andata/ritorno, password sbagliata, formato ---
const plain = JSON.stringify({ app:'registro-cassa', version:2, tx:dashTx, meta:{ accounts:[] } });
const enc = await encryptBackup(plain, 'password-di-prova-123');
eq(isEncBackup(enc), true);
eq(isEncBackup(plain), false);
eq(enc.includes('Stipendio'), false);          // niente dati in chiaro nel file
eq(await decryptBackup(enc, 'password-di-prova-123'), plain);
let encErr = false;
try { await decryptBackup(enc, 'password-sbagliata'); } catch (e) { encErr = true; }
eq(encErr, true);
let fmtErr = false;
try { await decryptBackup('{"app":"altro"}', 'x'); } catch (e) { fmtErr = true; }
eq(fmtErr, true);
// due cifrature dello stesso testo danno file diversi (salt/iv casuali)
const enc2 = await encryptBackup(plain, 'password-di-prova-123');
eq(enc === enc2, false);

// --- migrazione meta vecchia: i nuovi campi hanno default sicuri ---
const normSrc = html.match(/function freshMeta\(\)\{[\s\S]*?\n\}/)[0] + '\n' +
  html.match(/function normMeta\(m\)\{[\s\S]*?\n\}/)[0];
const normApi = new Function(pure + normSrc + ';return {freshMeta, normMeta};')();
const oldMeta = { lastBackup:null, rec:[], goals:[], mstart:1,
  accounts:[{ name:'Banca', open:100, inc:true }],
  cats:{ u:[{ name:'Alimentari', color:'#111', icon:'cart', subs:[] }], e:[] } };
const migrated = normApi.normMeta(oldMeta);
eq(migrated.accounts, oldMeta.accounts);       // dati esistenti intatti
eq(migrated.tpl, []);
eq(migrated.theme, 'auto');
eq(migrated.priv.lock, false);                 // blocco OFF di default
eq(migrated.priv.hide, false);
eq(migrated.priv.secure, false);
eq(migrated.priv.widgetHide, false);
eq(migrated.updDismissed, 0);
// meta con modelli rotti: scartati, validi tenuti
const withTpl = normApi.normMeta({ ...oldMeta, tpl:[
  { name:'Caffè', t:'u', m:150, ac:'Banca', c:'Alimentari', id:'a' },
  { name:'', t:'u', m:1, ac:'Banca', c:'Alimentari' }, null, 'x'] });
eq(withTpl.tpl.length, 1); eq(withTpl.tpl[0].name, 'Caffè');
// lock senza hash non deve mai chiudere fuori
eq(normApi.normMeta({ ...oldMeta, priv:{ lock:true, pinHash:'', pinSalt:'' } }).priv.lock, false);

// --- REGRESSIONE bug utente 2026-12-31: confronto mese scorso ---
// Novembre spesi 1500, dicembre spesi 1600 con spesa grossa il 1° dic.
// Al 31 dic deve dare +100 (speso di più), NON un valore negativo:
// la finestra del mese scorso è cappata al 30 nov.
const regTx = [
  { d:'2026-11-05', m:100000, t:'u', ac:'Banca', c:'Casa', s:'', n:'', to:'' },
  { d:'2026-11-20', m:50000,  t:'u', ac:'Banca', c:'Alimentari', s:'', n:'', to:'' },
  { d:'2026-12-01', m:80000,  t:'u', ac:'Banca', c:'Casa', s:'', n:'', to:'' },
  { d:'2026-12-15', m:80000,  t:'u', ac:'Banca', c:'Alimentari', s:'', n:'', to:'' },
  { d:'2026-12-10', m:99900,  t:'e', ac:'Banca', c:'Stipendio', s:'', n:'', to:'' },
  { d:'2026-12-20', m:77700,  t:'u', ac:'Escluso', c:'Casa', s:'', n:'', to:'' },
];
const cmpReg = spendCompare(regTx, '2026-12-01', '2026-12-31', '2026-11-01', '2026-11-30', addDays, daysBetween, ['Banca']);
eq(cmpReg.cur, 160000); eq(cmpReg.prev, 150000); eq(cmpReg.delta, 10000);
eq(cmpReg.win, { from:'2026-11-01', to:'2026-11-30', days:30, prevLen:30 });
eq(cmpReg.elapsed, 31);
// senza filtro conti il conto escluso entra (comportamento dichiarato)
eq(spendCompare(regTx,'2026-12-01','2026-12-31','2026-11-01','2026-11-30',addDays,daysBetween,null).cur, 237700);
// mese corrente più corto: 28 feb vs gennaio, finestra 1-28 gen
eq(sameDaysWindow('2026-01-01','2026-01-31',28,addDays,daysBetween),
   { from:'2026-01-01', to:'2026-01-28', days:28, prevLen:31 });
// febbraio bisestile: 29 feb 2024, mese prima gennaio 31 giorni
const febTx=[{d:'2024-01-30',m:1000,t:'u',ac:'B',c:'X'},{d:'2024-02-29',m:2000,t:'u',ac:'B',c:'X'}];
const cmpFeb=spendCompare(febTx,'2024-02-01','2024-02-29','2024-01-01','2024-01-31',addDays,daysBetween,null);
eq(cmpFeb.cur,2000); eq(cmpFeb.prev,0); eq(cmpFeb.win.to,'2024-01-29');
// primo giorno del mese: confronto 1 giorno vs 1 giorno
const cmp1=spendCompare(regTx,'2026-12-01','2026-12-01','2026-11-01','2026-11-30',addDays,daysBetween,['Banca']);
eq(cmp1.cur,80000); eq(cmp1.prev,0); eq(cmp1.win.days,1);
// mese personalizzato che inizia il 27: periodo 27 nov-26 dic, prima 27 ott-26 nov
const mstTx=[{d:'2026-10-27',m:5000,t:'u',ac:'B',c:'X'},{d:'2026-11-25',m:7000,t:'u',ac:'B',c:'X'},
             {d:'2026-11-27',m:9000,t:'u',ac:'B',c:'X'},{d:'2026-12-26',m:11000,t:'u',ac:'B',c:'X'}];
const cmpMst=spendCompare(mstTx,'2026-11-27','2026-12-26','2026-10-27','2026-11-26',addDays,daysBetween,null);
eq(cmpMst.cur,20000); eq(cmpMst.prev,12000); eq(cmpMst.delta,8000);
// heatmap: pianificate future escluse col cap
eq(heatDays([{d:'2026-12-31',m:5000,t:'u'},{d:'2026-12-10',m:3000,t:'u'}],2026,12,31,'2026-12-15')[30],0);
eq(heatDays([{d:'2026-12-10',m:3000,t:'u'}],2026,12,31,'2026-12-15')[9],3000);
// weekdayAvg: entrate e trasferimenti NON contano nelle spese
const wd2=weekdayAvg([{d:'2026-12-07',m:700,t:'u'},{d:'2026-12-07',m:99900,t:'e'},
  {d:'2026-12-07',m:55500,t:'t'}],'2026-12-07','2026-12-13',dowT,daysBetweenT,addDaysT);
eq(wd2.tot[0],700); eq(wd2.avg[0],700);
eq(weekdayAvg([{d:'2026-12-07',m:99900,t:'e'}],'2026-12-07','2026-12-13',dowT,daysBetweenT,addDaysT,'e').tot[0],99900);
// balanceSeries: trasferimento tra conti entrambi inclusi = neutro
eq(balanceSeries([{d:'2026-01-02',m:10000,t:'t',ac:'A',to:'B',c:''}],5000,['A','B'],
  [{k:'2026-01-31',end:'2026-01-31'}])[0].v,5000);
// forecast: ultimo giorno mese corto
eq(forecastCalc({balance:0,spentSoFar:28000,earnedSoFar:0,daysElapsed:28,daysTotal:28,plannedIn:0,plannedOut:0}).rhythm,0);

// amtFitPx: importi grandi mai tagliati (bug build 103: € fuori dalla card, chip con ellipsis)
// card previsione Home: base 30, ref 8 -> saldo 5 cifre+centesimi (11 car.) ridotto, delta corto pieno
eq(amtFitPx('+96,74 €',30,8),30);
eq(amtFitPx('76.571,95 €',30,8),21.5);
eq(amtFitPx('1.234.567,89 €',30,8),17);
// chip hero: base 17.5, ref 8.8 -> entrate 4 cifre+centesimi ridotte, niente ellipsis
eq(amtFitPx('550 €',17.5,7.9),17.5);
eq(amtFitPx('3.809,39 €',17.5,7.9),13.5);
// header saldo 6-7 cifre
eq(amtFitPx('76.571,95 €',34,11.5),34);
eq(amtFitPx('1.234.567,89 €',34,11.5),27.5);
// hero e centro donut
eq(amtFitPx('123.456,78 €',44,12),44);
eq(amtFitPx('1.234.567,89 €',44,12),37.5);
eq(amtFitPx('12.345,67 €',23,10.5),21.5);
// mai sotto il minimo leggibile, monotona crescente con la lunghezza
eq(amtFitPx('123.456.789,01 €',17.5,7.9),11);
eq(amtFitPx('1.000,00 €',30,8) > amtFitPx('100.000,00 €',30,8),true);


// --- grafica v5: temi/testo/layout Home (migrazione sicura) ---
eq(normLook(null),{theme:'petrolio',text:'m',home:{order:['confronto','previsione','modelli','scadenze','recenti'],hidden:[]},widgetBg:'petrolio',widgetPat:true});
eq(normLook({theme:'blu',text:'l',widgetBg:'trasparente'}).theme,'blu');
eq(normLook({theme:'boh',text:'xxl',widgetBg:'rosso'}).theme,'petrolio');
eq(normLook({theme:'boh',text:'xxl',widgetBg:'rosso'}).text,'m');
eq(normLook('vecchio').home.order.length,5);
// layout: ordine parziale completato, duplicati e chiavi ignote rimossi, hidden filtrata
eq(homeLayoutClean({order:['recenti','recenti','xxx','modelli'],hidden:['modelli','xxx','modelli']}),
   {order:['recenti','modelli','confronto','previsione','scadenze'],hidden:['modelli']});
eq(homeLayoutClean(null).hidden,[]);
eq(homeLayoutClean({order:'no',hidden:'no'}).order,
   ['confronto','previsione','modelli','scadenze','recenti']);
// swipe: soglia, direzione, gesto verticale ignorato
eq(swipeAction(90,10),'dup');
eq(swipeAction(-90,10),'del');
eq(swipeAction(71,0),'');
eq(swipeAction(-71,0),'');
eq(swipeAction(90,80),'');       // troppo verticale: è scroll, non swipe
eq(swipeAction(0,0),'');
// scrub grafico: estremi, centro, fuori area
eq(scrubIndex(100,100,300,31),0);
eq(scrubIndex(400,100,300,31),30);
eq(scrubIndex(250,100,300,31),15);
eq(scrubIndex(0,100,300,31),0);
eq(scrubIndex(999,100,300,31),30);
eq(scrubIndex(200,100,0,31),0);
// header stagionale: valori validi e clamp
eq(seasonHue(1),205); eq(seasonHue(12),240); eq(seasonHue(0),205); eq(seasonHue(99),240);

// --- glitch fogli: scroll tenuto solo per lo stesso foglio ---
eq(sheetScrollKeep('settings','settings',true),true);
eq(sheetScrollKeep('settings','disp',true),false);   // altro foglio: si riparte dall'alto
eq(sheetScrollKeep(null,'settings',false),false);    // apertura da chiuso
eq(sheetScrollKeep('settings','settings',false),false);
// regressione glitch apertura: classe anim gia' nel markup, non aggiunta dopo
// l'inserimento (in WebView un frame a posizione finale = flash)
eq(html.includes(`html=html.replace('class="sbd"','class="sbd anim"')`),true);
eq(html.includes("sb.classList.add('anim')"),false);
eq(html.includes('body.sheet-open .top'),true);      // niente backdrop-filter sotto il foglio
eq(html.includes("setTimeout(()=>v.classList.remove('anim','tabin'),520)"),true); // anim view one-shot
eq(html.includes('#view.anim .donut svg'),true);     // donut non riparte a ogni re-render

// --- investimenti / patrimonio ---
const { invClean, posPrice, priceSrcLabel, posValue, posPMC, posGain, posSortList, POS_SORTS, invTotals, patrimonioCalc, patLiq, applyBuy,
  applySell, pacSuggest, snapUpsert, incomeTotals, maturityList, invCsvParse, invCsvExport, invPackParse, invPackExport, invPackSummary, invSectionEmpty } = api;
// migrazione: backup vecchio senza inv -> sezione vuota, niente crash
eq(invClean(undefined).pos, []); eq(invClean(null).pacAmt, 50000);
eq(invClean({pos:[{ticker:'xeon',shares:'10',invested:150000,kind:'etf',bucket:'casa'}]}).pos[0].ticker,'XEON');
const posA={id:'a',name:'XEON',ticker:'XEON',isin:'',kind:'etf',bucket:'casa',group:'XEON',shares:10,invested:150000,manualPrice:0,manualDate:'',maturity:'',nominal:0,coupon:0,color:'#000000'};
const prices={XEON:{p:160,d:'2026-12-30',src:'auto'}};
eq(posValue(posA,prices),160000); eq(posPMC(posA),150);
eq(posGain(posA,prices),{value:160000,gain:10000,pct:10000/150000});
// precedenza prezzi: vince il piu' recente tra cache auto e manuale
eq(posValue({...posA,manualPrice:155,manualDate:'2026-12-31'},prices),155000); // manuale piu' nuovo
eq(posValue({...posA,manualPrice:155,manualDate:'2026-12-30'},prices),160000); // pari data: cache
eq(posValue({...posA,manualPrice:155,manualDate:'2026-12-01'},prices),160000); // cache piu' nuova
eq(posValue({...posA,manualPrice:155},prices),160000); // manuale senza data: cache
eq(posPrice({...posA,manualPrice:155,manualDate:'2026-12-31'},{}).src,'manuale'); // fallback
eq(posPrice(posA,{}),{p:0,d:'',src:''});
// bond Teleborsa in cache supera il manuale vecchio, etichetta fonte
const bondT={...posA,ticker:'BTP28',kind:'bond',manualPrice:99.5,manualDate:'2026-12-31'};
const qT=posPrice(bondT,{BTP28:{p:100.17,d:'2027-01-04',src:'Teleborsa'}});
eq(qT.p,100.17); eq(priceSrcLabel(qT),'Teleborsa');
eq(priceSrcLabel({src:'yahoo:XEON.MI'}),'Yahoo'); eq(priceSrcLabel({src:'manuale'}),'manuale');
eq(html.includes('bond da Teleborsa'),true);
// acquisto 500 euro a 160: quote calcolate, investito cresce
const buy=applyBuy(posA,50000,160,0,0);
eq(Math.round(buy.bought*10000),31250); eq(buy.invested,200000);
// acquisto con commissioni: quote su importo netto
eq(Math.round(applyBuy(posA,50000,160,0,500).bought*10000),30938);
// vendita meta' quote: investito si riduce in proporzione al PMC
const sell=applySell(posA,80000,160,5,0);
eq(sell.shares,5); eq(sell.invested,75000); eq(sell.realized,5000);
// vendita oltre le quote: clamp
eq(applySell(posA,999999,160,999,0).shares,0);
// patrimonio: liquidita + investimenti + pensione + crediti - debiti
const pat=patrimonioCalc(400000,[posA],prices,[
  {name:'P',kind:'pensione',amount:100000},{name:'C',kind:'credito',amount:20000},
  {name:'D',kind:'debito',amount:30000}]);
eq(pat.total,400000+160000+100000+20000-30000); eq(pat.casa,160000); eq(pat.lungo,0);
// PAC: target 80/20, valori 800/0, PAC 100 -> tutto al gruppo sotto target
const sug=pacSuggest([{name:'A',value:80000},{name:'B',value:0}],{A:80,B:20},10000);
eq(sug.A+sug.B,10000); eq(sug.B,10000);
// PAC gia' in target: divisione proporzionale
const sug2=pacSuggest([{name:'A',value:80000},{name:'B',value:20000}],{A:80,B:20},10000);
eq(sug2,{A:8000,B:2000});
// snapshot mensile: upsert stesso mese sostituisce
eq(snapUpsert([{k:'2026-11',total:1} ],{k:'2026-12',total:2}).length,2);
eq(snapUpsert([{k:'2026-12',total:1}],{k:'2026-12',total:9})[0].total,9);
// cedole/dividendi totali
eq(incomeTotals([{kind:'coupon',d:'2026-03-01',amount:5000},{kind:'div',d:'2025-06-01',amount:3000},{kind:'buy',d:'2026-01-01',amount:999}],2026),{total:8000,year:5000});
// scadenze ordinate, nominale
eq(maturityList([{...posA,maturity:'2027-04-01',nominal:200000},{...posA,id:'b',maturity:'2026-01-01'}],'2026-12-31').length,1);
// CSV posizioni round-trip con virgole italiane
const parsed=invCsvParse('ticker;nome;tipo;bucket;gruppo;quote;investito\nXEON;Monetario;etf;casa;XEON;10,5;1500,00\nSWDA;World;etf;lungo;MSCI World;5;500\nRIGA ROTTA;;;;;abc;');
eq(parsed.pos.length,2); eq(parsed.bad,1); eq(parsed.pos[0].shares,10.5);
eq(parsed.pos[0].isin,'LU0290358497'); // ISIN noto completato
eq(invCsvParse('foo;bar\n1;2'),null);
eq(invCsvExport([posA],prices).includes('"XEON"'),true);

// pacchetto patrimonio JSON: parse, validazione, prezzi cache, round-trip
const packFixture={kind:'registro-cassa-investimenti',version:1,
  pos:[{id:'x1',name:'Monetario esempio',ticker:'XEON',isin:'LU0290358497',kind:'etf',bucket:'casa',group:'XEON',shares:10,invested:150000,manualPrice:0,manualDate:'',maturity:'',nominal:0,coupon:0,color:'#f5a623'},
       {id:'x2',name:'Bond esempio',ticker:'BTP28',isin:'',kind:'bond',bucket:'casa',group:'Bond',shares:20,invested:205000,manualPrice:101.2,manualDate:'2026-12-31',maturity:'2028-04-01',nominal:200000,coupon:3.5,color:'#3fa4f0'}],
  manual:[{id:'m1',name:'Fondo pensione esempio',kind:'pensione',amount:900000,updated:'2026-12-31'},
          {id:'m2',name:'Caparra esempio',kind:'credito',amount:100000,updated:'2026-12-31'}],
  targets:{'MSCI World':83,'XEON':17},houseTarget:5500000,pacAmt:50000,
  prices:{XEON:{p:151.28,d:'2026-12-31',src:'file patrimonio'}},
  snaps:[{k:'2026-11',total:100,inv:90,liq:10,pens:0,cred:0,debt:0,at:'2026-11-30'},
         {k:'2026-12',total:200,inv:180,liq:20,pens:0,cred:0,debt:0,at:'2026-12-31'},
         {k:'2026-12',total:210,inv:190,liq:20,pens:0,cred:0,debt:0,at:'2026-12-31'}]};
const pack=invPackParse(JSON.stringify(packFixture));
eq(pack.error,undefined); eq(pack.summary.pos,2); eq(pack.summary.manual,2);
eq(pack.summary.invValue,151280+202400); // XEON a prezzo importato + bond a manualPrice
eq(pack.summary.pens,900000); eq(pack.summary.cred,100000);
eq(pack.data.prices.XEON.p,151.28); eq(pack.data.priceSrc,'file patrimonio');
eq(pack.data.snaps.length,2); eq(pack.data.snaps[1].total,210); // dedupe mese, ultimo vince
eq(invPackParse('non json').error.includes('JSON'),true);
eq(invPackParse('{"kind":"altro","version":1}').error.includes('non riconosciuto'),true);
eq(invPackParse('{"kind":"registro-cassa-investimenti","version":2,"pos":[]}').error.includes('version 1'),true);
eq(invPackParse('{"kind":"registro-cassa-investimenti","version":1,"pos":[],"manual":[]}').error.includes('vuoto'),true);
eq(invPackParse(JSON.stringify({kind:'registro-cassa-investimenti',version:1,pos:[{shares:'abc'}]})).error.includes('posizioni'),true);
eq(invSectionEmpty(invClean(null)),true); eq(invSectionEmpty(pack.data),false);
// export simmetrico -> reimport identico nei totali
const pack2=invPackParse(JSON.stringify(invPackExport(pack.data,'2026-12-31T00:00:00Z')));
eq(pack2.summary,pack.summary); eq(pack2.data.targets,{'MSCI World':83,'XEON':17});
eq(invPackSummary(pack.data).houseTarget,5500000);
// liquidita' patrimonio: default conti, manuale separata (niente doppio conteggio)
eq(invClean(null).liqMode,'conti'); eq(invClean({}).liqManual,0);
eq(invClean({liqMode:'manuale',liqManual:426000}).liqMode,'manuale');
eq(invClean({liqMode:'boh',liqManual:'x'}).liqMode,'conti');
// caso utente: conti inclusi con dentro il valore investimenti (saldo alto),
// pacchetto con liquidita' manuale piccola -> totale NON doppio
const contiAlti=8000000; // 80.000 euro nei conti inclusi (fixture finta)
eq(patLiq({liqMode:'conti',liqManual:426000},contiAlti),contiAlti);
eq(patLiq({liqMode:'manuale',liqManual:426000},contiAlti),426000);
const patMan=patrimonioCalc(patLiq({liqMode:'manuale',liqManual:426000},contiAlti),[posA],prices,
  [{name:'P',kind:'pensione',amount:100000}],'manuale');
eq(patMan.liq,426000); eq(patMan.liqMode,'manuale');
eq(patMan.total,426000+160000+100000);
// pacchetto con liquidita' manuale: summary con totale risultante
const packLiq=invPackParse(JSON.stringify({...packFixture,liqMode:'manuale',liqManual:426000}));
eq(packLiq.error,undefined); eq(packLiq.summary.liqMode,'manuale'); eq(packLiq.summary.liq,426000);
eq(packLiq.summary.total,426000+packLiq.summary.invValue+900000+100000);
eq(pack.summary.liqMode,'conti'); eq(pack.summary.total,null); // senza campo: conti, totale dai conti
eq(invPackParse(JSON.stringify({...packFixture,liqMode:'boh'})).error.includes('liqMode'),true);
eq(invPackParse(JSON.stringify({...packFixture,liqManual:'abc'})).error.includes('liqManual'),true);
// export/import conserva modalita' e importo manuale
const packLiq2=invPackParse(JSON.stringify(invPackExport(packLiq.data,'')));
eq(packLiq2.data.liqMode,'manuale'); eq(packLiq2.data.liqManual,426000);
eq(packLiq2.summary.total,packLiq.summary.total);
// snapshot: liq secondo modalita' (manuale, non somma conti)
const snapMan={k:'2026-12',total:patMan.total,inv:patMan.inv,liq:patMan.liq,pens:patMan.pens,cred:0,debt:0,at:'2026-12-31'};
eq(snapUpsert([],snapMan)[0].liq,426000);
eq(html.includes('La aggiorni tu; acquisti e cedole'),true);
// nomi UI: niente "secchio", Fondo casa / Fondo lungo termine
eq(/secchio/i.test(html),false);
eq(html.includes('Fondo casa')&&html.includes('Fondo lungo termine'),true);
eq(html.includes('Fondi lungo termine'),false);
// REGRESSIONE statistiche: movimento investimento NON e' entrata/spesa
const invTx=[
  {d:'2026-12-01',m:200000,t:'e',ac:'Banca',c:'Stipendio',s:'',n:'',to:''},
  {d:'2026-12-02',m:50000,t:'i',ac:'Banca',c:'XEON',s:'buy',n:'',to:''},
  {d:'2026-12-03',m:10000,t:'i',ac:'Banca',c:'BTP',s:'coupon',n:'',to:''},
  {d:'2026-12-04',m:5000,t:'u',ac:'Banca',c:'Alimentari',s:'',n:'',to:''}];
eq(sumEU(invTx),{e:200000,u:5000,net:195000});
// ma muove il saldo conto: 2000 -500 acquisto +100 cedola -50 spesa
eq(effOf(invTx,'Banca'),155000);
// serie saldo coerente
eq(balanceSeries(invTx,0,['Banca'],[{k:'2026-12',end:'2026-12-31'}])[0].v,155000);
// heatmap spese non inquinata dall'acquisto
eq(heatDays(invTx,2026,12,31)[1],0); eq(heatDays(invTx,2026,12,31)[3],5000);
// home layout: card patrimonio presente, vecchi layout la ricevono in coda
eq(homeLayoutClean(null).order.includes('composizione'),false);
eq(homeLayoutClean({order:['recenti','composizione'],hidden:['composizione']}).order.includes('composizione'),false);


// --- parser Teleborsa (fixture finte, offline) ---
const { parseTeleborsaPrice, parseItNumber, saneBondPrice, BONDS } =
  await import('../tools/fetch-prices.mjs');
eq(Object.keys(BONDS),['BTP28','BUND29','FRA29','ROM27']);
eq(parseItNumber('100,17'),100.17); eq(parseItNumber('1.234,56'),1234.56);
eq(parseItNumber('100.17'),100.17); eq(parseItNumber('abc'),null);
eq(saneBondPrice(100.17,100.15),true); eq(saneBondPrice(39,100),false);
eq(saneBondPrice(161,null),false); eq(saneBondPrice(120,100),false); // +20% sospetto
eq(parseTeleborsaPrice('<script type="application/ld+json">{"@type":"Product","offers":{"price":"100,17"}}</script>',100).p,100.17);
eq(parseTeleborsaPrice('<meta property="product:price:amount" content="94,33">',94).via,'meta');
eq(parseTeleborsaPrice('<script>window.x={"lastPrice":90.10,"variazione":0.5}</script>',90).p,90.1);
eq(parseTeleborsaPrice('<div data-price="99,72"></div>',99).p,99.72);
eq(parseTeleborsaPrice('<table><tr><td>Ultimo prezzo</td><td><b>100,17</b></td></tr><tr><td>Variazione</td><td>+0,01%</td></tr></table>',100).p,100.17);
eq(parseTeleborsaPrice('<div>Quotazione</div><span>94,330</span>',94).p,94.33);
eq(parseTeleborsaPrice('<span class="quotazione-valore">90,10</span>',90).p,90.1);
// sospetti/rifiuti: fuori range, salto >10%, nessuna etichetta prezzo
eq(parseTeleborsaPrice('<div>Ultimo prezzo</div><span>1.788,00</span>',100),null);
eq(parseTeleborsaPrice('<div>Ultimo prezzo</div><span>125,00</span>',100),null);
eq(parseTeleborsaPrice('<div>Rendimento 3,40% Cedola 1,70</div>',100),null);
eq(parseTeleborsaPrice('',100),null); eq(parseTeleborsaPrice(null,100),null);
// senza precedente noto: solo range 40-160
eq(parseTeleborsaPrice('<div>Chiusura</div><span>99,72</span>',null).p,99.72);

// --- donut Categorie: importi dentro il cerchio interno (~106px a 390px) ---
// riferimenti fit reali: principale base 23 ref 6.8, secondario base 15 ref 7.2
eq(amtFitPx('1.661,47 €',23,6.8),15.5);
eq(amtFitPx('3.809,39 €',23,6.8),15.5);
eq(amtFitPx('123.456,78 €',23,6.8),13);
eq(amtFitPx('1.234.567,89 €',23,6.8),11);
eq(amtFitPx('1.661,47 €',15,7.2),10.5+0.5); // min 11
eq(amtFitPx('123.456,78 €',15,7.2),11);
eq(html.includes('fitFs(fmtE(tot),23,6.8)')&&html.includes('fitFs(fmtE(oth),15,7.2)'),true);
eq(html.includes('-webkit-line-clamp:2'),true); // nomi categoria su due righe, niente ellipsis

// --- ordinamento posizioni Patrimonio ---
eq(Object.keys(POS_SORTS),['valore','tipo','nome','guadagno']);
eq(invClean(null).posSort,'valore');
eq(invClean({posSort:'tipo'}).posSort,'tipo');
eq(invClean({posSort:'boh'}).posSort,'valore');
const mkPos=(ticker,kind,shares,invested,price)=>({id:ticker,name:ticker+' esempio',ticker,isin:'',kind,
  bucket:kind==='bond'?'casa':'lungo',group:ticker,shares,invested,manualPrice:price,manualDate:'2026-12-31',
  maturity:'',nominal:0,coupon:0,color:'#000000'});
const sortPos=[mkPos('BTP28','bond',20,190000,100),mkPos('XEON','etf',10,150000,160),
  mkPos('AEEM','etf',100,50000,7),mkPos('BUND29','bond',30,280000,95),mkPos('ALT1','altro',5,40000,100)];
const tickers=g=>g.items.map(p=>p.ticker);
// valore: decrescente unico elenco
eq(posSortList(sortPos,{},'valore').map(g=>g.head),['']);
eq(tickers(posSortList(sortPos,{},'valore')[0]),['BUND29','BTP28','XEON','AEEM','ALT1']);
// tipo: ETF poi Bond poi Altro, dentro per valore, con intestazioni
const byTipo=posSortList(sortPos,{},'tipo');
eq(byTipo.map(g=>g.head),['ETF','Bond','Altro']);
eq(byTipo.map(tickers),[['XEON','AEEM'],['BUND29','BTP28'],['ALT1']]);
// nome A-Z
eq(tickers(posSortList(sortPos,{},'nome')[0]),['AEEM','ALT1','BTP28','BUND29','XEON']);
// guadagno %: XEON +6,7%, AEEM +40%, BTP +5,3%, BUND +1,8%, ALT +25%
eq(tickers(posSortList(sortPos,{},'guadagno')[0]),['AEEM','ALT1','XEON','BTP28','BUND29']);
// modo ignoto = valore; lista vuota senza gruppi vuoti in tipo
eq(tickers(posSortList(sortPos,{},'boh')[0]),tickers(posSortList(sortPos,{},'valore')[0]));
eq(posSortList([],{},'tipo'),[]);
eq(posSortList([mkPos('XEON','etf',1,100,100)],{},'tipo').map(g=>g.head),['ETF']);
// scelta ricordata: pacchetto export/import conserva posSort (backup meta.inv idem)
const packSort=invPackParse(JSON.stringify({...packFixture,posSort:'tipo'}));
eq(packSort.data.posSort,'tipo');
eq(invPackParse(JSON.stringify(invPackExport(packSort.data,''))).data.posSort,'tipo');
eq(html.includes('data-act="invsort"')&&html.includes('Ordina posizioni'),true);

// --- copia automatica SAF + nav 5 tab (bug build 119) ---
eq(html.includes('writeDocs'),false); // niente scrittura diretta in Documenti (EACCES)
eq(html.includes('backupFolder')&&html.includes('Scegli cartella')&&html.includes('Cambia cartella'),true);
eq(html.includes('EACCES')||html.includes('/storage/emulated'),false); // mai errori tecnici a schermo
eq(html.includes("m.state==='fail'?'Ultimo salvataggio non riuscito"),true);
eq(html.includes('grid-template-columns:repeat(5,1fr)'),true); // 5 tab equidistanti
eq(html.includes('repeat(6,1fr)'),false); // niente buco della sesta colonna
const nativeJs=fs.readFileSync(new URL('../src/native.js',import.meta.url),'utf8');
eq(nativeJs.includes("registerPlugin('BackupFolder')")&&nativeJs.includes('Directory.Documents'),false);
const safJava=fs.readFileSync(new URL('../android/app/src/main/java/it/registrocassa/app/BackupFolderPlugin.java',import.meta.url),'utf8');
eq(safJava.includes('ACTION_OPEN_DOCUMENT_TREE')&&safJava.includes('takePersistableUriPermission')&&safJava.includes('DocumentsContract.createDocument'),true);
const mainJava=fs.readFileSync(new URL('../android/app/src/main/java/it/registrocassa/app/MainActivity.java',import.meta.url),'utf8');
eq(mainJava.includes('registerPlugin(BackupFolderPlugin.class)'),true);

console.log(`OK: ${n} test passati`);
