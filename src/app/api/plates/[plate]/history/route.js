import { NextResponse } from 'next/server';
import { updateHistoryRecord, deleteHistoryRecord } from '@/lib/platesService';

export const dynamic = 'force-dynamic';

function handleError(err) {
  console.error('[API /plates/[plate]/history]', err);
  const status = err.status || 500;
  return NextResponse.json(
    { success: false, error: err.message || 'Unexpected server error' },
    { status }
  );
}

export async function PATCH(request, { params }) {
  try {
    const { plate } = await params;
    const plateIdentifier = decodeURIComponent(plate);
    const body = await request.json();

    const result = await updateHistoryRecord({
      plateNumber: plateIdentifier,
      recordId: body.recordId,
      rowIndex: Number.isInteger(body.rowIndex) ? body.rowIndex : undefined,
      updates: body.updates || {},
      syncCurrent: Boolean(body.syncCurrent),
    });

    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    return handleError(err);
  }
}

export async function DELETE(request, { params }) {
  try {
    const { plate } = await params;
    const plateIdentifier = decodeURIComponent(plate);

    let recordId = request.nextUrl.searchParams.get('recordId') || '';
    const rowIndexParam = request.nextUrl.searchParams.get('rowIndex');
    let rowIndex = rowIndexParam ? Number(rowIndexParam) : undefined;

    if (!recordId && !rowIndex) {
      const body = await request.json().catch(() => ({}));
      recordId = body.recordId || '';
      if (Number.isInteger(body.rowIndex)) rowIndex = body.rowIndex;
    }

    const result = await deleteHistoryRecord({
      plateNumber: plateIdentifier,
      recordId,
      rowIndex: Number.isInteger(rowIndex) ? rowIndex : undefined,
    });

    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    return handleError(err);
  }
}
