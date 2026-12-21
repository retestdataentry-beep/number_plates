import { NextResponse } from 'next/server';
import { getPlateDetail, markPlateState } from '@/lib/platesService';
import { clearSpreadsheetCache, getSpreadsheetId } from '@/lib/googleSheets';

export const dynamic = 'force-dynamic';

function handleError(err) {
  console.error('[API /plates/[plate]]', err);
  const status = err.status || 500;
  return NextResponse.json(
    { success: false, error: err.message || 'Unexpected server error' },
    { status }
  );
}

export async function GET(request, { params }) {
  try {
    const { plate } = await params;
    const plateIdentifier = decodeURIComponent(plate);
    const refresh = request.nextUrl.searchParams.get('refresh') === 'true';
    if (refresh) {
      try {
        clearSpreadsheetCache(getSpreadsheetId());
      } catch {
        // Handled in getPlateDetail
      }
    }
    const data = await getPlateDetail(plateIdentifier);
    return NextResponse.json({ success: true, ...data });
  } catch (err) {
    return handleError(err);
  }
}

export async function PATCH(request, { params }) {
  try {
    const { plate } = await params;
    const plateIdentifier = decodeURIComponent(plate);
    const body = await request.json();
    const result = await markPlateState({
      plateNumber: plateIdentifier,
      state: body.state,
      plateStatus: body.plateStatus,
      remarks: body.remarks,
    });
    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    return handleError(err);
  }
}
