import {
  getSpreadsheetId,
  getSheetsClient,
  getSheetMetaCached,
  batchGetValuesCached,
  getValuesCached,
  createStyledTab,
  deleteRowFromTab,
  deleteTabById,
  clearSpreadsheetCache,
  escapeSheetName,
  sanitizeTabName,
  normalizePlateKey,
  normalizeCompactKey,
  getIstDate,
  getIstTimestamp,
} from './googleSheets';

export const PLATES_TAB = 'Plates';
export const LISTS_TAB = 'Lists';

export const PLATE_HEADERS = [
  'Plate Number',
  'Tab Name',
  'State',
  'Plate Status',
  'Current Team',
  'Current Holder',
  'Requestor Number',
  'Vehicle ID',
  'Date Given',
  'Expected Return Date',
  'Remarks',
  'Updated At',
  'Allocated By',
  'Received By',
];

export const LISTS_HEADERS = ['Category', 'Value', 'Created At'];

export const HISTORY_HEADERS = [
  'Record ID',
  'Record Type',
  'Team Name',
  'Date Given',
  'Expected Return Date',
  'Actual Return Date',
  'Requestor Name',
  'Requestor Number',
  'Vehicle ID',
  'Plate Status',
  'State',
  'Remarks',
  'Recorded At',
  'Allocated By',
  'Received By',
];

const DEFAULT_PLATE_STATUSES = ['Good', 'Minor Scratch', 'Bent', 'Faded'];

export const VALID_STATES = ['Available', 'Taken', 'Missing', 'Damaged'];
export const VALID_CATEGORIES = ['Team', 'Plate Status'];

export function createHttpError(message, status = 400) {
  const err = new Error(message);
  err.status = status;
  return err;
}

export async function ensureCoreTabs() {
  const spreadsheetId = getSpreadsheetId();
  let meta = await getSheetMetaCached(spreadsheetId);
  const titles = new Set(meta.sheets.map((s) => s.title));
  let createdAny = false;

  if (!titles.has(PLATES_TAB)) {
    await createStyledTab(spreadsheetId, PLATES_TAB, PLATE_HEADERS);
    createdAny = true;
  }

  if (!titles.has(LISTS_TAB)) {
    const now = getIstTimestamp();
    const seedRows = DEFAULT_PLATE_STATUSES.map((status) => ['Plate Status', status, now]);
    await createStyledTab(spreadsheetId, LISTS_TAB, LISTS_HEADERS, seedRows);
    createdAny = true;
  }

  if (createdAny) {
    clearSpreadsheetCache(spreadsheetId);
    meta = await getSheetMetaCached(spreadsheetId, 0);
  }

  return { spreadsheetId, meta };
}

function parsePlateRow(row, rowIndexOneBased) {
  return {
    rowIndex: rowIndexOneBased,
    plateNumber: row[0] || '',
    tabName: row[1] || sanitizeTabName(row[0] || ''),
    state: VALID_STATES.includes(row[2]) ? row[2] : 'Available',
    plateStatus: row[3] || '',
    currentTeam: row[4] || '',
    currentHolder: row[5] || '',
    requestorNumber: row[6] || '',
    vehicleId: row[7] || '',
    dateGiven: row[8] || '',
    expectedReturnDate: row[9] || '',
    remarks: row[10] || '',
    updatedAt: row[11] || '',
    allocatedBy: row[12] || '',
    receivedBy: row[13] || '',
  };
}

function parseListsRows(rows) {
  const teams = [];
  const plateStatuses = [];
  const raw = [];

  for (let i = 1; i < rows.length; i++) {
    const category = (rows[i][0] || '').trim();
    const value = (rows[i][1] || '').trim();
    const createdAt = rows[i][2] || '';
    if (!category || !value) continue;
    raw.push({ rowIndex: i + 1, category, value, createdAt });
    if (category === 'Team') {
      teams.push(value);
    } else if (category === 'Plate Status') {
      plateStatuses.push(value);
    }
  }

  teams.sort((a, b) => a.localeCompare(b));
  plateStatuses.sort((a, b) => a.localeCompare(b));

  return { teams, plateStatuses, raw };
}

function parseHistoryRow(row, rowIndexOneBased) {
  return {
    rowIndex: rowIndexOneBased,
    recordId: row[0] || '',
    recordType: row[1] || '',
    teamName: row[2] || '',
    dateGiven: row[3] || '',
    expectedReturnDate: row[4] || '',
    actualReturnDate: row[5] || '',
    requestorName: row[6] || '',
    requestorNumber: row[7] || '',
    vehicleId: row[8] || '',
    plateStatus: row[9] || '',
    state: row[10] || '',
    remarks: row[11] || '',
    recordedAt: row[12] || '',
    allocatedBy: row[13] || '',
    receivedBy: row[14] || '',
  };
}

function computeStats(plates) {
  const stats = {
    total: plates.length,
    available: 0,
    taken: 0,
    missing: 0,
    damaged: 0,
    missingOrDamaged: 0,
  };

  for (const plate of plates) {
    if (plate.state === 'Available') stats.available++;
    else if (plate.state === 'Taken') stats.taken++;
    else if (plate.state === 'Missing') stats.missing++;
    else if (plate.state === 'Damaged') stats.damaged++;
  }

  stats.missingOrDamaged = stats.missing + stats.damaged;
  return stats;
}

export async function getDashboardData() {
  const { spreadsheetId } = await ensureCoreTabs();
  const platesRange = `${escapeSheetName(PLATES_TAB)}!A:N`;
  const listsRange = `${escapeSheetName(LISTS_TAB)}!A:C`;

  const valuesMap = await batchGetValuesCached(spreadsheetId, [platesRange, listsRange]);
  const plateRows = valuesMap[platesRange] || [];
  const listRows = valuesMap[listsRange] || [];

  const plates = [];
  for (let i = 1; i < plateRows.length; i++) {
    const row = plateRows[i];
    if (!row || !row[0] || !String(row[0]).trim()) continue;
    plates.push(parsePlateRow(row, i + 1));
  }

  const lists = parseListsRows(listRows);
  const stats = computeStats(plates);

  return { plates, stats, lists: { teams: lists.teams, plateStatuses: lists.plateStatuses } };
}

export async function getListsData() {
  const { spreadsheetId } = await ensureCoreTabs();
  const listsRange = `${escapeSheetName(LISTS_TAB)}!A:C`;
  const rows = await getValuesCached(spreadsheetId, listsRange);
  return parseListsRows(rows);
}

async function ensureUniqueTabForPlate(spreadsheetId, meta, rawPlateNumber) {
  const baseName = sanitizeTabName(rawPlateNumber);
  const existingTitles = new Set(meta.sheets.map((s) => s.title.toLowerCase()));
  let candidate = baseName;

  if (candidate.toLowerCase() === PLATES_TAB.toLowerCase() || candidate.toLowerCase() === LISTS_TAB.toLowerCase()) {
    candidate = `Plate - ${baseName}`;
  }

  let counter = 2;
  while (existingTitles.has(candidate.toLowerCase())) {
    candidate = `${baseName} (${counter})`.slice(0, 95);
    counter++;
  }

  await createStyledTab(spreadsheetId, candidate, HISTORY_HEADERS);
  return candidate;
}

async function ensurePlateSubsheetExists(spreadsheetId, tabName) {
  const meta = await getSheetMetaCached(spreadsheetId);
  const exists = meta.sheets.find((s) => s.title === tabName);
  if (!exists) {
    await createStyledTab(spreadsheetId, tabName, HISTORY_HEADERS);
  }
}

export async function addPlate({ plateNumber, plateStatus = 'Good', remarks = '' }) {
  const displayPlate = normalizePlateKey(plateNumber);
  if (!displayPlate) {
    throw createHttpError('Plate number is required.');
  }

  const { spreadsheetId, meta } = await ensureCoreTabs();
  const platesRange = `${escapeSheetName(PLATES_TAB)}!A:N`;
  const rows = await getValuesCached(spreadsheetId, platesRange, 0);

  const compactNew = normalizeCompactKey(displayPlate);
  for (let i = 1; i < rows.length; i++) {
    if (normalizeCompactKey(rows[i][0]) === compactNew) {
      throw createHttpError(`Number plate "${displayPlate}" already exists.`, 409);
    }
  }

  const tabName = await ensureUniqueTabForPlate(spreadsheetId, meta, displayPlate);
  const now = getIstTimestamp();
  const cleanStatus = String(plateStatus || '').trim();
  const cleanRemarks = String(remarks || '').trim();

  const sheets = await getSheetsClient();
  const newRow = [
    displayPlate,
    tabName,
    'Available',
    cleanStatus,
    '',
    '',
    '',
    '',
    '',
    '',
    cleanRemarks,
    now,
    '',
    '',
  ];

  await sheets.spreadsheets.values.append({
    spreadsheetId,
    range: `${escapeSheetName(PLATES_TAB)}!A:N`,
    valueInputOption: 'USER_ENTERED',
    requestBody: { values: [newRow] },
  });

  // Add initial registration record to the plate's own subsheet
  const initRecord = [
    `REG-${Date.now().toString(36).toUpperCase()}`,
    'Plate Added',
    '',
    getIstDate(),
    '',
    '',
    '',
    '',
    '',
    cleanStatus,
    'Available',
    cleanRemarks || 'Added to inventory',
    now,
    '',
    '',
  ];

  await sheets.spreadsheets.values.append({
    spreadsheetId,
    range: `${escapeSheetName(tabName)}!A:O`,
    valueInputOption: 'USER_ENTERED',
    requestBody: { values: [initRecord] },
  });

  clearSpreadsheetCache(spreadsheetId);
  return parsePlateRow(newRow, rows.length + 1);
}

export async function removePlate(plateNumber) {
  const targetCompact = normalizeCompactKey(plateNumber);
  if (!targetCompact) {
    throw createHttpError('Plate number is required.');
  }

  const { spreadsheetId, meta } = await ensureCoreTabs();
  const platesSheetMeta = meta.sheets.find((s) => s.title === PLATES_TAB);
  if (!platesSheetMeta) {
    throw createHttpError('Master Plates tab not found.', 500);
  }

  const platesRange = `${escapeSheetName(PLATES_TAB)}!A:N`;
  const rows = await getValuesCached(spreadsheetId, platesRange, 0);

  let foundPlate = null;
  for (let i = 1; i < rows.length; i++) {
    if (normalizeCompactKey(rows[i][0]) === targetCompact) {
      foundPlate = parsePlateRow(rows[i], i + 1);
      break;
    }
  }

  if (!foundPlate) {
    throw createHttpError(`Number plate "${plateNumber}" not found.`, 404);
  }

  await deleteRowFromTab(spreadsheetId, platesSheetMeta.sheetId, foundPlate.rowIndex);

  const subMeta = meta.sheets.find((s) => s.title === foundPlate.tabName);
  if (subMeta && subMeta.title !== PLATES_TAB && subMeta.title !== LISTS_TAB) {
    await deleteTabById(spreadsheetId, subMeta.sheetId);
  }

  clearSpreadsheetCache(spreadsheetId);
  return { removed: foundPlate.plateNumber };
}

async function findPlateRow(spreadsheetId, identifier) {
  const targetCompact = normalizeCompactKey(identifier);
  const platesRange = `${escapeSheetName(PLATES_TAB)}!A:N`;
  const rows = await getValuesCached(spreadsheetId, platesRange, 0);

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (
      normalizeCompactKey(row[0]) === targetCompact ||
      normalizeCompactKey(row[1]) === targetCompact
    ) {
      return parsePlateRow(row, i + 1);
    }
  }

  return null;
}

export async function getPlateDetail(identifier) {
  const { spreadsheetId } = await ensureCoreTabs();
  const plate = await findPlateRow(spreadsheetId, identifier);
  if (!plate) {
    throw createHttpError(`Number plate "${identifier}" not found.`, 404);
  }

  await ensurePlateSubsheetExists(spreadsheetId, plate.tabName);

  const historyRange = `${escapeSheetName(plate.tabName)}!A:O`;
  const listsRange = `${escapeSheetName(LISTS_TAB)}!A:C`;
  const valuesMap = await batchGetValuesCached(spreadsheetId, [historyRange, listsRange]);

  const histRows = valuesMap[historyRange] || [];
  const history = [];
  for (let i = 1; i < histRows.length; i++) {
    if (!histRows[i] || histRows[i].every((c) => !String(c || '').trim())) continue;
    history.push(parseHistoryRow(histRows[i], i + 1));
  }

  // Show newest first on UI
  history.reverse();

  const lists = parseListsRows(valuesMap[listsRange] || []);
  return {
    plate,
    history,
    lists: { teams: lists.teams, plateStatuses: lists.plateStatuses },
  };
}

async function updateMasterPlateRow(spreadsheetId, plateRowIndex, updatedFields) {
  const sheets = await getSheetsClient();
  const rowValues = [
    updatedFields.plateNumber,
    updatedFields.tabName,
    updatedFields.state,
    updatedFields.plateStatus || '',
    updatedFields.currentTeam || '',
    updatedFields.currentHolder || '',
    updatedFields.requestorNumber || '',
    updatedFields.vehicleId || '',
    updatedFields.dateGiven || '',
    updatedFields.expectedReturnDate || '',
    updatedFields.remarks || '',
    updatedFields.updatedAt || getIstTimestamp(),
    updatedFields.allocatedBy || '',
    updatedFields.receivedBy || '',
  ];

  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `${escapeSheetName(PLATES_TAB)}!A${plateRowIndex}:N${plateRowIndex}`,
    valueInputOption: 'USER_ENTERED',
    requestBody: { values: [rowValues] },
  });

  return parsePlateRow(rowValues, plateRowIndex);
}

export async function allocatePlate({
  plateNumber,
  teamName,
  dateGiven,
  returnDate,
  requestorName,
  requestorNumber,
  vehicleId,
  plateStatus,
  allocatedBy,
  remarks = '',
}) {
  if (!plateNumber) throw createHttpError('Please select a number plate.');
  if (!String(teamName || '').trim()) throw createHttpError('Team name is required.');
  if (!String(dateGiven || '').trim()) throw createHttpError('Date given is required.');
  if (!String(requestorName || '').trim()) throw createHttpError('Requestor name is required.');
  if (!String(requestorNumber || '').trim()) throw createHttpError('Requestor number is required.');
  if (!String(vehicleId || '').trim()) throw createHttpError('Vehicle ID is required.');
  if (!String(plateStatus || '').trim()) throw createHttpError('Plate status is required.');
  if (!String(allocatedBy || '').trim()) throw createHttpError('Allocator name is required.');

  const { spreadsheetId } = await ensureCoreTabs();
  const plate = await findPlateRow(spreadsheetId, plateNumber);
  if (!plate) {
    throw createHttpError(`Number plate "${plateNumber}" not found.`, 404);
  }

  if (plate.state !== 'Available') {
    throw createHttpError(
      `Number plate "${plate.plateNumber}" is currently ${plate.state}. Only Available plates can be allocated.`,
      409
    );
  }

  await ensurePlateSubsheetExists(spreadsheetId, plate.tabName);

  const now = getIstTimestamp();
  const recordId = `AL-${Date.now().toString(36).toUpperCase()}`;
  const cleanTeam = String(teamName).trim();
  const cleanDateGiven = String(dateGiven).trim();
  const cleanReturnDate = String(returnDate || '').trim();
  const cleanRequestor = String(requestorName).trim();
  const cleanNumber = String(requestorNumber).trim();
  const cleanVehicleId = String(vehicleId).trim();
  const cleanStatus = String(plateStatus).trim();
  const cleanAllocatedBy = String(allocatedBy).trim();
  const cleanRemarks = String(remarks || '').trim();

  const sheets = await getSheetsClient();
  const historyRow = [
    recordId,
    'Allocated',
    cleanTeam,
    cleanDateGiven,
    cleanReturnDate,
    '',
    cleanRequestor,
    cleanNumber,
    cleanVehicleId,
    cleanStatus,
    'Taken',
    cleanRemarks,
    now,
    cleanAllocatedBy,
    '',
  ];

  await sheets.spreadsheets.values.append({
    spreadsheetId,
    range: `${escapeSheetName(plate.tabName)}!A:O`,
    valueInputOption: 'USER_ENTERED',
    requestBody: { values: [historyRow] },
  });

  const updatedPlate = await updateMasterPlateRow(spreadsheetId, plate.rowIndex, {
    ...plate,
    state: 'Taken',
    plateStatus: cleanStatus,
    currentTeam: cleanTeam,
    currentHolder: cleanRequestor,
    requestorNumber: cleanNumber,
    vehicleId: cleanVehicleId,
    dateGiven: cleanDateGiven,
    expectedReturnDate: cleanReturnDate,
    remarks: cleanRemarks,
    updatedAt: now,
    allocatedBy: cleanAllocatedBy,
    receivedBy: '',
  });

  clearSpreadsheetCache(spreadsheetId);
  return { plate: updatedPlate, recordId };
}

export async function returnPlate({
  plateNumber,
  actualReturnDate,
  plateStatus,
  receivedBy,
  remarks = '',
}) {
  if (!plateNumber) throw createHttpError('Please select a number plate.');
  if (!String(receivedBy || '').trim()) throw createHttpError('Receiver name is required.');

  const { spreadsheetId } = await ensureCoreTabs();
  const plate = await findPlateRow(spreadsheetId, plateNumber);
  if (!plate) {
    throw createHttpError(`Number plate "${plateNumber}" not found.`, 404);
  }

  if (plate.state !== 'Taken') {
    throw createHttpError(
      `Number plate "${plate.plateNumber}" is currently ${plate.state} and is not checked out.`,
      409
    );
  }

  await ensurePlateSubsheetExists(spreadsheetId, plate.tabName);

  const now = getIstTimestamp();
  const cleanActualReturn = String(actualReturnDate || getIstDate()).trim();
  const cleanRemarks = String(remarks || '').trim();
  const cleanStatus = String(plateStatus || plate.plateStatus || '').trim();
  const cleanReceivedBy = String(receivedBy).trim();

  const sheets = await getSheetsClient();
  const histRange = `${escapeSheetName(plate.tabName)}!A:O`;
  const histRows = await getValuesCached(spreadsheetId, histRange, 0);

  let activeRowIndex = -1;
  let activeRow = null;
  for (let i = histRows.length - 1; i >= 1; i--) {
    const r = histRows[i];
    if ((r[1] || '').trim() === 'Allocated' && !(r[5] || '').trim()) {
      activeRowIndex = i + 1;
      activeRow = r;
      break;
    }
  }

  if (activeRowIndex !== -1 && activeRow) {
    const mergedRemarks = cleanRemarks
      ? activeRow[11]
        ? `${activeRow[11]} | Return: ${cleanRemarks}`
        : `Return: ${cleanRemarks}`
      : activeRow[11] || '';

    const updatedHistoryRow = [
      activeRow[0] || '',
      'Returned',
      activeRow[2] || plate.currentTeam,
      activeRow[3] || plate.dateGiven,
      activeRow[4] || plate.expectedReturnDate,
      cleanActualReturn,
      activeRow[6] || plate.currentHolder,
      activeRow[7] || plate.requestorNumber,
      activeRow[8] || plate.vehicleId,
      cleanStatus,
      'Available',
      mergedRemarks,
      now,
      activeRow[13] || plate.allocatedBy || '',
      cleanReceivedBy,
    ];

    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `${escapeSheetName(plate.tabName)}!A${activeRowIndex}:O${activeRowIndex}`,
      valueInputOption: 'USER_ENTERED',
      requestBody: { values: [updatedHistoryRow] },
    });
  } else {
    const returnEventRow = [
      `RET-${Date.now().toString(36).toUpperCase()}`,
      'Returned',
      plate.currentTeam,
      plate.dateGiven,
      plate.expectedReturnDate,
      cleanActualReturn,
      plate.currentHolder,
      plate.requestorNumber,
      plate.vehicleId,
      cleanStatus,
      'Available',
      cleanRemarks || 'Returned to inventory',
      now,
      plate.allocatedBy || '',
      cleanReceivedBy,
    ];

    await sheets.spreadsheets.values.append({
      spreadsheetId,
      range: `${escapeSheetName(plate.tabName)}!A:O`,
      valueInputOption: 'USER_ENTERED',
      requestBody: { values: [returnEventRow] },
    });
  }

  const updatedPlate = await updateMasterPlateRow(spreadsheetId, plate.rowIndex, {
    ...plate,
    state: 'Available',
    plateStatus: cleanStatus,
    currentTeam: '',
    currentHolder: '',
    requestorNumber: '',
    vehicleId: '',
    dateGiven: '',
    expectedReturnDate: '',
    remarks: cleanRemarks,
    updatedAt: now,
    allocatedBy: '',
    receivedBy: cleanReceivedBy,
  });

  clearSpreadsheetCache(spreadsheetId);
  return { plate: updatedPlate };
}

export async function markPlateState({
  plateNumber,
  state,
  plateStatus,
  remarks = '',
}) {
  if (!['Available', 'Missing', 'Damaged'].includes(state)) {
    throw createHttpError('State must be Available, Missing, or Damaged.');
  }

  const { spreadsheetId } = await ensureCoreTabs();
  const plate = await findPlateRow(spreadsheetId, plateNumber);
  if (!plate) {
    throw createHttpError(`Number plate "${plateNumber}" not found.`, 404);
  }

  await ensurePlateSubsheetExists(spreadsheetId, plate.tabName);

  const now = getIstTimestamp();
  const cleanStatus = String(plateStatus !== undefined && plateStatus !== '' ? plateStatus : plate.plateStatus || '').trim();
  const cleanRemarks = String(remarks || '').trim();
  const eventType = `Marked ${state}`;

  const sheets = await getSheetsClient();
  const eventRow = [
    `ST-${Date.now().toString(36).toUpperCase()}`,
    eventType,
    plate.currentTeam,
    plate.dateGiven || getIstDate(),
    plate.expectedReturnDate,
    state === 'Available' ? getIstDate() : '',
    plate.currentHolder,
    plate.requestorNumber,
    plate.vehicleId,
    cleanStatus,
    state,
    cleanRemarks || eventType,
    now,
    plate.allocatedBy || '',
    plate.receivedBy || '',
  ];

  await sheets.spreadsheets.values.append({
    spreadsheetId,
    range: `${escapeSheetName(plate.tabName)}!A:O`,
    valueInputOption: 'USER_ENTERED',
    requestBody: { values: [eventRow] },
  });

  // If marking Available, clear active holder. If marking Missing/Damaged, preserve last known holder so team knows who had it.
  const isClearingHolder = state === 'Available';
  const updatedPlate = await updateMasterPlateRow(spreadsheetId, plate.rowIndex, {
    ...plate,
    state,
    plateStatus: cleanStatus,
    currentTeam: isClearingHolder ? '' : plate.currentTeam,
    currentHolder: isClearingHolder ? '' : plate.currentHolder,
    requestorNumber: isClearingHolder ? '' : plate.requestorNumber,
    vehicleId: isClearingHolder ? '' : plate.vehicleId,
    dateGiven: isClearingHolder ? '' : plate.dateGiven,
    expectedReturnDate: isClearingHolder ? '' : plate.expectedReturnDate,
    remarks: cleanRemarks || plate.remarks,
    updatedAt: now,
    allocatedBy: isClearingHolder ? '' : plate.allocatedBy,
    receivedBy: isClearingHolder ? plate.receivedBy : '',
  });

  clearSpreadsheetCache(spreadsheetId);
  return { plate: updatedPlate };
}

export async function addListItem(category, value) {
  if (!VALID_CATEGORIES.includes(category)) {
    throw createHttpError('Category must be "Team" or "Plate Status".');
  }
  const cleanValue = String(value || '').trim();
  if (!cleanValue) {
    throw createHttpError('Value is required.');
  }

  const { spreadsheetId } = await ensureCoreTabs();
  const listsRange = `${escapeSheetName(LISTS_TAB)}!A:C`;
  const rows = await getValuesCached(spreadsheetId, listsRange, 0);

  for (let i = 1; i < rows.length; i++) {
    if (
      (rows[i][0] || '').trim() === category &&
      (rows[i][1] || '').trim().toLowerCase() === cleanValue.toLowerCase()
    ) {
      throw createHttpError(`"${cleanValue}" already exists in ${category}.`, 409);
    }
  }

  const sheets = await getSheetsClient();
  await sheets.spreadsheets.values.append({
    spreadsheetId,
    range: listsRange,
    valueInputOption: 'USER_ENTERED',
    requestBody: { values: [[category, cleanValue, getIstTimestamp()]] },
  });

  clearSpreadsheetCache(spreadsheetId);
  return getListsData();
}

export async function removeListItem(category, value) {
  if (!VALID_CATEGORIES.includes(category)) {
    throw createHttpError('Category must be "Team" or "Plate Status".');
  }
  const cleanValue = String(value || '').trim();
  if (!cleanValue) {
    throw createHttpError('Value is required.');
  }

  const { spreadsheetId, meta } = await ensureCoreTabs();
  const listsMeta = meta.sheets.find((s) => s.title === LISTS_TAB);
  if (!listsMeta) {
    throw createHttpError('Lists tab not found.', 500);
  }

  const listsRange = `${escapeSheetName(LISTS_TAB)}!A:C`;
  const rows = await getValuesCached(spreadsheetId, listsRange, 0);

  let rowIndex = -1;
  for (let i = 1; i < rows.length; i++) {
    if (
      (rows[i][0] || '').trim() === category &&
      (rows[i][1] || '').trim().toLowerCase() === cleanValue.toLowerCase()
    ) {
      rowIndex = i + 1;
      break;
    }
  }

  if (rowIndex === -1) {
    throw createHttpError(`"${cleanValue}" not found in ${category}.`, 404);
  }

  await deleteRowFromTab(spreadsheetId, listsMeta.sheetId, rowIndex);
  clearSpreadsheetCache(spreadsheetId);
  return getListsData();
}

export async function updateHistoryRecord({
  plateNumber,
  recordId,
  rowIndex,
  updates = {},
  syncCurrent = false,
}) {
  const { spreadsheetId } = await ensureCoreTabs();
  const plate = await findPlateRow(spreadsheetId, plateNumber);
  if (!plate) {
    throw createHttpError(`Number plate "${plateNumber}" not found.`, 404);
  }

  await ensurePlateSubsheetExists(spreadsheetId, plate.tabName);

  const histRange = `${escapeSheetName(plate.tabName)}!A:O`;
  const histRows = await getValuesCached(spreadsheetId, histRange, 0);

  let targetRowIndex = -1;
  if (recordId) {
    for (let i = 1; i < histRows.length; i++) {
      if ((histRows[i][0] || '').trim() === String(recordId).trim()) {
        targetRowIndex = i + 1;
        break;
      }
    }
  }
  if (targetRowIndex === -1 && Number.isInteger(rowIndex) && rowIndex >= 2 && rowIndex <= histRows.length) {
    targetRowIndex = rowIndex;
  }
  if (targetRowIndex === -1) {
    throw createHttpError('History record not found. Please refresh and try again.', 404);
  }

  const existing = histRows[targetRowIndex - 1] || [];
  const nextState = updates.state !== undefined ? String(updates.state).trim() : (existing[10] || '');
  if (nextState && !VALID_STATES.includes(nextState)) {
    throw createHttpError('State must be Available, Taken, Missing, or Damaged.');
  }

  const now = getIstTimestamp();
  const updatedRow = [
    existing[0] || `REC-${Date.now().toString(36).toUpperCase()}`,
    updates.recordType !== undefined ? String(updates.recordType).trim() : (existing[1] || ''),
    updates.teamName !== undefined ? String(updates.teamName).trim() : (existing[2] || ''),
    updates.dateGiven !== undefined ? String(updates.dateGiven).trim() : (existing[3] || ''),
    updates.expectedReturnDate !== undefined ? String(updates.expectedReturnDate).trim() : (existing[4] || ''),
    updates.actualReturnDate !== undefined ? String(updates.actualReturnDate).trim() : (existing[5] || ''),
    updates.requestorName !== undefined ? String(updates.requestorName).trim() : (existing[6] || ''),
    updates.requestorNumber !== undefined ? String(updates.requestorNumber).trim() : (existing[7] || ''),
    updates.vehicleId !== undefined ? String(updates.vehicleId).trim() : (existing[8] || ''),
    updates.plateStatus !== undefined ? String(updates.plateStatus).trim() : (existing[9] || ''),
    nextState,
    updates.remarks !== undefined ? String(updates.remarks).trim() : (existing[11] || ''),
    existing[12] || now,
    updates.allocatedBy !== undefined ? String(updates.allocatedBy).trim() : (existing[13] || ''),
    updates.receivedBy !== undefined ? String(updates.receivedBy).trim() : (existing[14] || ''),
  ];

  const sheets = await getSheetsClient();
  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `${escapeSheetName(plate.tabName)}!A${targetRowIndex}:O${targetRowIndex}`,
    valueInputOption: 'USER_ENTERED',
    requestBody: { values: [updatedRow] },
  });

  let updatedPlate = plate;
  if (syncCurrent) {
    const parsed = parseHistoryRow(updatedRow, targetRowIndex);
    const isClearingHolder = parsed.state === 'Available';
    updatedPlate = await updateMasterPlateRow(spreadsheetId, plate.rowIndex, {
      ...plate,
      state: parsed.state || plate.state,
      plateStatus: parsed.plateStatus,
      currentTeam: isClearingHolder ? '' : parsed.teamName,
      currentHolder: isClearingHolder ? '' : parsed.requestorName,
      requestorNumber: isClearingHolder ? '' : parsed.requestorNumber,
      vehicleId: isClearingHolder ? '' : parsed.vehicleId,
      dateGiven: isClearingHolder ? '' : parsed.dateGiven,
      expectedReturnDate: isClearingHolder ? '' : parsed.expectedReturnDate,
      remarks: parsed.remarks,
      updatedAt: now,
      allocatedBy: isClearingHolder ? '' : parsed.allocatedBy,
      receivedBy: isClearingHolder ? parsed.receivedBy : '',
    });
  }

  clearSpreadsheetCache(spreadsheetId);
  return {
    record: parseHistoryRow(updatedRow, targetRowIndex),
    plate: updatedPlate,
  };
}

export async function deleteHistoryRecord({ plateNumber, recordId, rowIndex }) {
  const { spreadsheetId, meta } = await ensureCoreTabs();
  const plate = await findPlateRow(spreadsheetId, plateNumber);
  if (!plate) {
    throw createHttpError(`Number plate "${plateNumber}" not found.`, 404);
  }

  const subMeta = meta.sheets.find((s) => s.title === plate.tabName);
  if (!subMeta) {
    throw createHttpError(`Subsheet "${plate.tabName}" not found.`, 404);
  }

  const histRange = `${escapeSheetName(plate.tabName)}!A:O`;
  const histRows = await getValuesCached(spreadsheetId, histRange, 0);

  let targetRowIndex = -1;
  if (recordId) {
    for (let i = 1; i < histRows.length; i++) {
      if ((histRows[i][0] || '').trim() === String(recordId).trim()) {
        targetRowIndex = i + 1;
        break;
      }
    }
  }
  if (targetRowIndex === -1 && Number.isInteger(rowIndex) && rowIndex >= 2 && rowIndex <= histRows.length) {
    targetRowIndex = rowIndex;
  }
  if (targetRowIndex === -1) {
    throw createHttpError('History record not found. Please refresh and try again.', 404);
  }

  await deleteRowFromTab(spreadsheetId, subMeta.sheetId, targetRowIndex);
  clearSpreadsheetCache(spreadsheetId);
  return { deletedRecordId: recordId || null, deletedRowIndex: targetRowIndex };
}
