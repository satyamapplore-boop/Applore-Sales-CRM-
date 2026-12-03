// Microsoft Graph helpers for reading an Excel workbook on OneDrive / SharePoint.
// Uses app-only (client credentials) auth. Requires these env vars on Vercel:
//   MS_TENANT_ID, MS_CLIENT_ID, MS_CLIENT_SECRET   (from the Entra app registration)
//   EXCEL_SHARE_URL                                 (the file's "anyone/people with the link" URL)
//   EXCEL_SHEET (optional)                          (worksheet/tab name; defaults to the first tab)

async function graphToken() {
  const tenant = process.env.MS_TENANT_ID, id = process.env.MS_CLIENT_ID, secret = process.env.MS_CLIENT_SECRET;
  if (!tenant || !id || !secret) throw new Error('Missing MS_TENANT_ID / MS_CLIENT_ID / MS_CLIENT_SECRET');
  const body = new URLSearchParams({
    client_id: id, client_secret: secret,
    scope: 'https://graph.microsoft.com/.default', grant_type: 'client_credentials'
  }).toString();
  const res = await fetch('https://login.microsoftonline.com/' + encodeURIComponent(tenant) + '/oauth2/v2.0/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || !j.access_token) throw new Error('Graph token error: ' + (j.error_description || j.error || res.status));
  return j.access_token;
}

async function graph(token, path) {
  const res = await fetch('https://graph.microsoft.com/v1.0' + path, { headers: { Authorization: 'Bearer ' + token } });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error('Graph GET ' + path + ' -> ' + res.status + ' ' + JSON.stringify(j.error || j));
  return j;
}

// Encode a sharing URL into the Graph /shares id (per Microsoft Graph docs).
function shareId(url) {
  const b64 = Buffer.from(url, 'utf8').toString('base64').replace(/=+$/, '').replace(/\//g, '_').replace(/\+/g, '-');
  return 'u!' + b64;
}

// Resolve { driveId, itemId, name } from a file share URL.
async function resolveShare(token, url) {
  const j = await graph(token, '/shares/' + shareId(url) + '/driveItem?$select=id,name,parentReference');
  const driveId = j.parentReference && j.parentReference.driveId;
  if (!driveId || !j.id) throw new Error('Could not resolve the shared file (check EXCEL_SHARE_URL and app permissions)');
  return { driveId, itemId: j.id, name: j.name };
}

// Read a worksheet's used range as a 2D array of row values.
async function readSheet(token, driveId, itemId, sheet) {
  let ws = sheet;
  if (!ws) {
    const list = await graph(token, '/drives/' + driveId + '/items/' + itemId + '/workbook/worksheets?$select=name');
    ws = list.value && list.value[0] && list.value[0].name;
    if (!ws) throw new Error('Workbook has no worksheets');
  }
  const r = await graph(token, "/drives/" + driveId + "/items/" + itemId +
    "/workbook/worksheets('" + encodeURIComponent(ws) + "')/usedRange(valuesOnly=true)?$select=values");
  return { sheet: ws, values: r.values || [] };
}

module.exports = { graphToken, graph, shareId, resolveShare, readSheet };
