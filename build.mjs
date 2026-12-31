// Prepara la cartella www/ (pagina + ponte nativo + font) per Capacitor.
import { build } from 'esbuild';
import fs from 'node:fs';

fs.rmSync('www', { recursive: true, force: true });
fs.mkdirSync('www/fonts', { recursive: true });

await build({
  entryPoints: ['src/native.js'],
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2019',
  outfile: 'www/native.js',
  logLevel: 'warning',
});

for (const w of ['400', '500', '600']) {
  const f = `outfit-latin-${w}-normal.woff2`;
  fs.copyFileSync(`node_modules/@fontsource/outfit/files/${f}`, `www/fonts/${f}`);
}

let page = fs.readFileSync('src/app.html', 'utf8');
const title = (page.match(/<title>(.*?)<\/title>/) || [, 'Registro Cassa'])[1];
page = page.replace(/<title>.*?<\/title>/, '');
// il ponte nativo deve caricarsi prima dello script dell'app
const i = page.indexOf('<script>');
if (i < 0) throw new Error('script dell\'app non trovato');
page = page.slice(0, i) + '<script src="native.js"></script>\n' + page.slice(i);

const html = `<!doctype html>
<html lang="it" data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="color-scheme" content="dark">
<title>${title}</title>
<style>
:root{color-scheme:dark;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}
body{margin:0;font:14px system-ui,sans-serif}
img{max-width:100%}
[hidden]{display:none!important}
</style>
</head>
<body>
${page}
</body>
</html>
`;
fs.writeFileSync('www/index.html', html);
console.log('www/ pronto:', (html.length / 1024).toFixed(0), 'KB di pagina');
