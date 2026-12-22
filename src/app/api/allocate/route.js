import { NextResponse } from 'next/server';
import { allocatePlate, returnPlate } from '@/lib/platesService';

export const dynamic = 'force-dynamic';

function handleError(err) {
  console.error('[API /allocate]', err);
  const status = err.status || 500;
  return NextResponse.json(
    { success: false, error: err.message || 'Unexpected server error' },
    { status }
  );
}

export async function POST(request) {
  try {
    const body = await request.json();
    const action = body.action || 'allocate';

    if (action === 'allocate') {
      const result = await allocatePlate({
        plateNumber: body.plateNumber,
        teamName: body.teamName,
        dateGiven: body.dateGiven,
        returnDate: body.returnDate,
        requestorName: body.requestorName,
        requestorNumber: body.requestorNumber,
        vehicleId: body.vehicleId,
        plateStatus: body.plateStatus,
        allocatedBy: body.allocatedBy,
        remarks: body.remarks,
      });
      return NextResponse.json({ success: true, action: 'allocate', ...result });
    }

    if (action === 'return') {
      const result = await returnPlate({
        plateNumber: body.plateNumber,
        actualReturnDate: body.actualReturnDate,
        plateStatus: body.plateStatus,
        receivedBy: body.receivedBy,
        remarks: body.remarks,
      });
      return NextResponse.json({ success: true, action: 'return', ...result });
    }

    return NextResponse.json(
      { success: false, error: 'Invalid action. Use "allocate" or "return".' },
      { status: 400 }
    );
  } catch (err) {
    return handleError(err);
  }
}
