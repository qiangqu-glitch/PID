#!/usr/bin/env node
// Offline / enterprise build (S4-4 of CODE_REVIEW_V1.1.9_FIRST_PRINCIPLES.md).
// Writes dist/index-offline.html: index.html without the ANALYTICS block and with a strict
// Content-Security-Policy that permits no network access at all, plus a SHA-256 checksum file so a
// plant IT/OT reviewer can verify the copy they approved. Run: npm run build:offline
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const OFFLINE_CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; " +
  "worker-src blob:; connect-src 'none'; font-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";

function buildOffline(html) {
  const begin = html.indexOf('<!-- ANALYTICS:BEGIN');
  const endMark = '<!-- ANALYTICS:END -->';
  const end = html.indexOf(endMark);
  if (begin < 0 || end < begin) throw new Error('ANALYTICS:BEGIN/END markers not found in index.html');
  let out = html.slice(0, begin) + html.slice(end + endMark.length).replace(/^\r?\n/, '');
  const cspRe = /<meta http-equiv="Content-Security-Policy" content="[^"]*">/;
  if (!cspRe.test(out)) throw new Error('Content-Security-Policy meta not found in index.html');
  out = out.replace(cspRe, `<meta http-equiv="Content-Security-Policy" content="${OFFLINE_CSP}">`);
  if (/plausible|cloudflareinsights/i.test(out)) throw new Error('analytics reference left in the offline build');
  return out;
}
function sha256(text) { return crypto.createHash('sha256').update(text, 'utf8').digest('hex'); }

module.exports = { buildOffline, sha256, OFFLINE_CSP };

if (require.main === module) {
  const root = path.join(__dirname, '..');
  const out = buildOffline(fs.readFileSync(path.join(root, 'index.html'), 'utf8'));
  fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
  fs.writeFileSync(path.join(root, 'dist', 'index-offline.html'), out);
  // the help page links back to index.html; offline copy points to the offline build
  fs.writeFileSync(path.join(root, 'dist', 'help.html'), fs.readFileSync(path.join(root, 'help.html'), 'utf8').replace(/href="index\.html"/g, 'href="index-offline.html"'));
  const help=fs.readFileSync(path.join(root,'help.html'),'utf8');
  const enHelp=help.slice(0,help.indexOf('<body>')).replace('lang="zh-CN"','lang="en"').replace(/<title>.*?<\/title>/,'<title>PID Tuning Help</title>')+'<body><div class="wrap"><header><h1>PID Tuning Help</h1><a href="index.html">Return to tool</a></header>'+help.slice(help.indexOf('<section lang="en"'),help.lastIndexOf('<p class="small"'))+'</div></body></html>\n';
  fs.writeFileSync(path.join(root,'help.en.html'),enHelp);
  fs.writeFileSync(path.join(root,'dist','help.en.html'),enHelp.replace(/href="index\.html"/g,'href="index-offline.html"'));
  // Include all local teaching assets; rewrite the app entry for the offline package.
  fs.cpSync(path.join(root,'examples'),path.join(root,'dist','examples'),{recursive:true});
  for(const name of ['index.html','index.en.html']){
    const casesPage=path.join(root,'dist','examples',name);
    fs.writeFileSync(casesPage,fs.readFileSync(casesPage,'utf8').replace(/\.\.\/index\.html/g,'../index-offline.html'));
  }
  const sum = sha256(out);
  fs.writeFileSync(path.join(root, 'dist', 'index-offline.html.sha256'), `${sum}  index-offline.html\n`);
  console.log(`dist/index-offline.html  ${Buffer.byteLength(out)} bytes  sha256 ${sum}`);
}
