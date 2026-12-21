import { NextResponse } from 'next/server';
import { getDashboardData, addPlate, removePlate } from '@/lib/platesService';
import { clearSpreadsheetCache, getSpreadsheetId } from '@/lib/googleSheets';

export const dynamic = 'force-dynamic';

function handleError(err) {
  console.error('[API /plates]', err);
  const status = err.status || 500;
  return NextResponse.json(
    { success: false, error: err.message || 'Unexpected server error' },
    { status }
  );
}

export async function GET(request) {
  try {
    const refresh = request.nextUrl.searchParams.get('refresh') === 'true';
    if (refresh) {
      try {
        clearSpreadsheetCache(getSpreadsheetId());
      } catch {
        // getDashboardData will throw clean config error below
      }
    }
    const data = await getDashboardData();
    return NextResponse.json({ success: true, ...data });
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(request) {
  try {
    const body = await request.json();
    const plate = await addPlate({
      plateNumber: body.plateNumber,
      plateStatus: body.plateStatus,
      remarks: body.remarks,
    });
    return NextResponse.json({ success: true, plate }, { status: 201 });
  } catch (err) {
    return handleError(err);
  }
}

export async function DELETE(request) {
  try {
    let plateNumber = request.nextUrl.searchParams.get('plate');
    if (!plateNumber) {
      const body = await request.json().catch(() => ({}));
      plateNumber = body.plateNumber;
    }
    const result = await removePlate(plateNumber);
    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    return handleError(err);
  }
}
