import { google } from 'googleapis';

let authClientCached = null;
const valueCache = new Map();
const metaCache = new Map();

export function getSpreadsheetId() {
  const id = process.env.NUMBER_PLATES_SHEET_ID?.trim();
  if (!id || id === 'your-number-plates-spreadsheet-id') {
    throw new Error(
      'NUMBER_PLATES_SHEET_ID is not configured. Add it to .env.local and restart the dev server.'
    );
  }
  return id;
}

export async function getSheetsClient() {
  if (!authClientCached) {
    const clientEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim();
    const privateKey = process.env.GOOGLE_PRIVATE_KEY;

    if (!clientEmail || !privateKey) {
      throw new Error(
        'Google Service Account credentials (GOOGLE_SERVICE_ACCOUNT_EMAIL / GOOGLE_PRIVATE_KEY) are missing in .env.local.'
      );
    }

    const auth = new google.auth.GoogleAuth({
      credentials: {
        client_email: clientEmail,
        private_key: privateKey.replace(/^"|"$/g, '').replace(/\\n/g, '\n'),
      },
      scopes: ['https://www.googleapis.com/auth/spreadsheets'],
    });

    authClientCached = await auth.getClient();
  }

  return google.sheets({ version: 'v4', auth: authClientCached });
}

export function getIstDate() {
  const ist = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  return ist.toISOString().split('T')[0];
}

export function getIstTimestamp() {
  const ist = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  return ist.toISOString().replace('T', ' ').slice(0, 19);
}

export function escapeSheetName(tabName) {
  const escaped = String(tabName).replace(/'/g, "''");
  return `'${escaped}'`;
}

export function sanitizeTabName(rawName) {
  const cleaned = String(rawName || '')
    .trim()
    .replace(/[:\\/?*\[\]]/g, '-')
    .replace(/\s+/g, ' ');
  return cleaned.slice(0, 95) || 'Plate';
}

export function normalizePlateKey(plate) {
  return String(plate || '').trim().toUpperCase().replace(/\s+/g, ' ');
}

export function normalizeCompactKey(plate) {
  return String(plate || '').trim().toUpperCase().replace(/\s+/g, '');
}

export function clearSpreadsheetCache(spreadsheetId, range) {
  if (range) {
    valueCache.delete(`${spreadsheetId}:${range}`);
  } else {
    for (const key of valueCache.keys()) {
      if (key.startsWith(`${spreadsheetId}:`)) {
        valueCache.delete(key);
      }
    }
    metaCache.delete(spreadsheetId);
  }
}

export async function getSheetMetaCached(spreadsheetId, ttlMs = 30000) {
  const now = Date.now();
  const cached = metaCache.get(spreadsheetId);
  if (cached && now < cached.expiry) {
    return cached.data;
  }

  const sheets = await getSheetsClient();
  const res = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: 'properties.title,sheets(properties(sheetId,title,index))',
  });

  const data = {
    title: res.data.properties?.title || 'Number Plates',
    sheets: (res.data.sheets || []).map((s) => ({
      sheetId: s.properties.sheetId,
      title: s.properties.title,
      index: s.properties.index,
    })),
  };

  metaCache.set(spreadsheetId, { data, expiry: now + ttlMs });
  return data;
}

export async function getValuesCached(spreadsheetId, range, ttlMs = 8000) {
  const cacheKey = `${spreadsheetId}:${range}`;
  const now = Date.now();
  const cached = valueCache.get(cacheKey);
  if (cached && now < cached.expiry) {
    return cached.data;
  }

  const sheets = await getSheetsClient();
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range,
  });

  const values = res.data.values || [];
  valueCache.set(cacheKey, { data: values, expiry: now + ttlMs });
  return values;
}

export async function batchGetValuesCached(spreadsheetId, ranges, ttlMs = 8000) {
  const now = Date.now();
  const result = {};
  const missing = [];

  for (const range of ranges) {
    const cacheKey = `${spreadsheetId}:${range}`;
    const cached = valueCache.get(cacheKey);
    if (cached && now < cached.expiry) {
      result[range] = cached.data;
    } else {
      missing.push(range);
    }
  }

  if (missing.length === 0) return result;

  const sheets = await getSheetsClient();
  const res = await sheets.spreadsheets.values.batchGet({
    spreadsheetId,
    ranges: missing,
  });

  (res.data.valueRanges || []).forEach((vr, idx) => {
    const range = missing[idx];
    const values = vr.values || [];
    valueCache.set(`${spreadsheetId}:${range}`, { data: values, expiry: now + ttlMs });
    result[range] = values;
  });

  return result;
}

export async function createStyledTab(spreadsheetId, tabName, headers, seedRows = []) {
  const sheets = await getSheetsClient();
  const addRes = await sheets.spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: {
      requests: [
        {
          addSheet: {
            properties: {
              title: tabName,
              gridProperties: {
                frozenRowCount: 1,
              },
            },
          },
        },
      ],
    },
  });

  const newSheetId = addRes.data.replies?.[0]?.addSheet?.properties?.sheetId;
  const values = [headers, ...seedRows];

  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `${escapeSheetName(tabName)}!A1`,
    valueInputOption: 'USER_ENTERED',
    requestBody: { values },
  });

  if (typeof newSheetId === 'number') {
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: {
        requests: [
          {
            repeatCell: {
              range: {
                sheetId: newSheetId,
                startRowIndex: 0,
                endRowIndex: 1,
                startColumnIndex: 0,
                endColumnIndex: headers.length,
              },
              cell: {
                userEnteredFormat: {
                  backgroundColor: { red: 0.09, green: 0.13, blue: 0.22 },
                  textFormat: {
                    foregroundColor: { red: 0.96, green: 0.97, blue: 0.99 },
                    bold: true,
                    fontSize: 10,
                  },
                  horizontalAlignment: 'LEFT',
                  verticalAlignment: 'MIDDLE',
                },
              },
              fields: 'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment)',
            },
          },
        ],
      },
    });
  }

  clearSpreadsheetCache(spreadsheetId);
  return newSheetId;
}

export async function deleteRowFromTab(spreadsheetId, sheetId, rowIndexOneBased) {
  const sheets = await getSheetsClient();
  await sheets.spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: {
      requests: [
        {
          deleteDimension: {
            range: {
              sheetId,
              dimension: 'ROWS',
              startIndex: rowIndexOneBased - 1,
              endIndex: rowIndexOneBased,
            },
          },
        },
      ],
    },
  });
  clearSpreadsheetCache(spreadsheetId);
}

export async function deleteTabById(spreadsheetId, sheetId) {
  const sheets = await getSheetsClient();
  await sheets.spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: {
      requests: [
        {
          deleteSheet: {
            sheetId,
          },
        },
      ],
    },
  });
  clearSpreadsheetCache(spreadsheetId);
}
