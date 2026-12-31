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
`;
const rec = html.match(/function occ\(r,i\)\{[\s\S]*?\n\}\nfunction recDue[\s\S]*?\n\}\nfunction recNext[\s\S]*?\n\}/)[0];
const api = new Function(pure + helpers + rec +
  ';return {parseNum,parseDate,parseCSV,parse1Money,effOf,accountsFrom,evalExpr,recDue,recNext,addMonths,monthsBetween,' +
  'sumEU,forecastCalc,heatDays,weekdayAvg,catDeltas,balanceSeries,tplClean,parseReleaseBuild,releaseNotes,' +
  'encryptBackup,decryptBackup,isEncBackup};')();
const { parseNum, parseDate, parseCSV, parse1Money, effOf, accountsFrom, evalExpr, recDue, recNext,
  sumEU, forecastCalc, heatDays, weekdayAvg, catDeltas, balanceSeries, tplClean,
  parseReleaseBuild, releaseNotes, encryptBackup, decryptBackup, isEncBackup } = api;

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

console.log(`OK: ${n} test passati`);
