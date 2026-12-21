import { NextResponse } from 'next/server';
import { getListsData, addListItem, removeListItem } from '@/lib/platesService';

export const dynamic = 'force-dynamic';

function handleError(err) {
  console.error('[API /lists]', err);
  const status = err.status || 500;
  return NextResponse.json(
    { success: false, error: err.message || 'Unexpected server error' },
    { status }
  );
}

export async function GET() {
  try {
    const data = await getListsData();
    return NextResponse.json({ success: true, ...data });
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(request) {
  try {
    const body = await request.json();
    const data = await addListItem(body.category, body.value);
    return NextResponse.json({ success: true, ...data }, { status: 201 });
  } catch (err) {
    return handleError(err);
  }
}

export async function DELETE(request) {
  try {
    let category = request.nextUrl.searchParams.get('category');
    let value = request.nextUrl.searchParams.get('value');
    if (!category || !value) {
      const body = await request.json().catch(() => ({}));
      category = category || body.category;
      value = value || body.value;
    }
    const data = await removeListItem(category, value);
    return NextResponse.json({ success: true, ...data });
  } catch (err) {
    return handleError(err);
  }
}
