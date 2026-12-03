// Read an Excel workbook from a OneDrive / SharePoint "anyone with the link" URL —
// no Microsoft sign-in, no Entra app. Follows the anonymous share redirect, carrying the
// tenant-anonymous FedAuth cookie, downloads the .xlsx, and parses it with SheetJS.
//
// SharePoint hands an "anyone with the link" request a 302 that sets a FedAuth cookie and
// points at the real file; the file only returns if that cookie rides along. Node's fetch
// does not keep a cookie jar across redirects, so we follow them by hand.

const XLSX = require('xlsx');

async function downloadShare(url) {
  let current = url;
  if (!/[?&]download=1/i.test(current)) current += (current.includes('?') ? '&' : '?') + 'download=1';
  const jar = {};
  for (let hop = 0; hop < 8; hop++) {
    const cookie = Object.keys(jar).map(k => k + '=' + jar[k]).join('; ');
    const res = await fetch(current, {
      redirect: 'manual',
      headers: Object.assign(
        { 'User-Agent': 'ApploreCRMSync/1.0', 'Accept': '*/*' },
        cookie ? { Cookie: cookie } : {}
      )
    });
    const setCookies = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
    for (const line of setCookies) {
      const m = /^\s*([^=;\s]+)=([^;]*)/.exec(line);
      if (m) jar[m[1]] = m[2];
    }
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc) throw new Error('share redirect had no Location (HTTP ' + res.status + ')');
      current = new URL(loc, current).toString();
      continue;
    }
    if (!res.ok) throw new Error('share download failed: HTTP ' + res.status);
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    const buf = Buffer.from(await res.arrayBuffer());
    // A tiny HTML/text body means we were bounced to a sign-in page, not given the file.
    if (/text\/html|text\/plain/.test(ct) || (buf.length && buf[0] === 0x3c /* '<' */)) {
      throw new Error('share link did not return a file (got ' + (ct || 'text') + ', ' + buf.length + ' bytes) — check that the link is set to "Anyone with the link can view"');
    }
    return buf;
  }
  throw new Error('too many redirects following the share link');
}

// Parse a workbook buffer into { sheet, values } where values is a 2D array of cell text.
function parseWorkbook(buf, sheetName) {
  const wb = XLSX.read(buf, { type: 'buffer', cellDates: true });
  let name = sheetName && wb.Sheets[sheetName] ? sheetName : null;
  if (!name) name = wb.SheetNames.find(n => /lead\s*tracker/i.test(n));
  if (!name) name = wb.SheetNames.find(n => /lead|pipeline|tracker/i.test(n));
  if (!name) name = wb.SheetNames[0];
  const ws = wb.Sheets[name];
  // raw:true keeps date cells as JS Date objects (so a format that hides the year,
  // like "19-Aug", can't be misread). Numbers/strings come through as-is.
  const values = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '', blankrows: false });
  return { sheet: name, values, sheets: wb.SheetNames };
}

// Parse EVERY sheet in the workbook. Returns [{ name, values }] (values = 2D array).
function parseAllSheets(buf) {
  const wb = XLSX.read(buf, { type: 'buffer', cellDates: true });
  return wb.SheetNames.map(name => ({
    name,
    values: XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: '', blankrows: false }),
  }));
}

// Download + parse in one call. Returns { sheet, values, sheets, file }.
async function readShareWorkbook(url, sheetName) {
  const buf = await downloadShare(url);
  const out = parseWorkbook(buf, sheetName);
  return Object.assign(out, { file: 'shared workbook' });
}

// Download + parse all sheets. Returns { sheets:[{name,values}], names, file }.
async function readShareAllSheets(url) {
  const buf = await downloadShare(url);
  const sheets = parseAllSheets(buf);
  return { sheets, names: sheets.map(s => s.name), file: 'shared workbook' };
}

module.exports = { downloadShare, parseWorkbook, parseAllSheets, readShareWorkbook, readShareAllSheets };
