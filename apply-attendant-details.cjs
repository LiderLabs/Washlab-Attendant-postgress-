// Run from the ATTENDANT repo root, AFTER apply-voucher-attendant.cjs: node apply-attendant-details.cjs
// Adds a large, easy-to-read details strip under each voucher in the search results:
// code, phone, when it was bought, and when it expires. Display only.
const fs = require('fs');
const path = require('path');

function findFile() {
  const skip = /node_modules|\.next|\.git/;
  const hits = [];
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (skip.test(p)) continue;
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.tsx') && fs.readFileSync(p, 'utf8').includes('export function SubscriptionsContent')) hits.push(p);
    }
  })('.');
  return hits;
}
const hits = findFile();
if (hits.length !== 1) { console.error('Expected exactly 1 file with SubscriptionsContent, found ' + hits.length + '. Nothing changed.'); process.exit(1); }
const file = hits[0];

const raw = fs.readFileSync(file, 'utf8');
const crlf = raw.includes('\r\n');
let src = raw.replace(/\r\n/g, '\n');
if (src.includes('wl-details')) { console.log('Already applied. Nothing to do.'); process.exit(0); }

const anchor = '            <OwnedVoucher sub={s} titleMode="customer" />';
const n = src.split(anchor).length - 1;
if (n !== 1) { console.error('Anchor mismatch (voucher line): found ' + n + ', expected 1. Run apply-voucher-attendant.cjs first. Nothing changed.'); process.exit(1); }

const block = [
  anchor,
  '            <div className="wl-details rounded-xl border border-border bg-card p-4 space-y-3">',
  '              <div className="flex items-center justify-between gap-3">',
  '                <span className="text-xs uppercase tracking-wider text-muted-foreground">Code</span>',
  '                <span className="font-mono text-2xl font-bold tracking-widest text-foreground">{s.code}</span>',
  '              </div>',
  '              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">',
  '                <div>',
  '                  <p className="text-xs text-muted-foreground">Phone</p>',
  '                  <p className="text-base font-medium text-foreground">{s.phoneNumber}</p>',
  '                </div>',
  '                <div>',
  '                  <p className="text-xs text-muted-foreground">Bought</p>',
  "                  <p className=\"text-base font-medium text-foreground\">{(s.paidAt ?? s.activatedAt ?? s.createdAt) ? format(new Date(s.paidAt ?? s.activatedAt ?? s.createdAt), 'MMM d, yyyy, h:mm a') : '-'}</p>",
  '                </div>',
  '                <div>',
  "                  <p className=\"text-xs text-muted-foreground\">{s.status === 'expired' ? 'Expired' : 'Valid until'}</p>",
  "                  <p className=\"text-base font-medium text-foreground\">{s.expiresAt ? format(new Date(s.expiresAt), 'MMM d, yyyy') : '-'}</p>",
  "                  {s.expiresAt && s.status === 'active' && Math.ceil((s.expiresAt - Date.now()) / 86400000) <= 7 ? (",
  '                    <p className="text-xs text-amber-600 font-medium">Expires soon</p>',
  '                  ) : null}',
  '                </div>',
  '              </div>',
  '            </div>',
].join('\n');

let out = src.replace(anchor, () => block);
fs.writeFileSync(file, crlf ? out.replace(/\n/g, '\r\n') : out, 'utf8');
console.log('Applied to ' + file + '. (git is your backup: git checkout to undo)');
