import { boardUser } from '../../../lib/auth';
import { chatSnapshot, cleanChatText, clearTyping, markTyping } from '../../../lib/chat';
import { reportFailure } from '../../../lib/failure';

export const dynamic = 'force-dynamic';

const empty = { online: [], notice: '', messages: [] };
const quiet = { headers: { 'Cache-Control': 'no-store' } };

function payload(snapshot) {
  return Response.json(snapshot, quiet);
}

export async function GET(request) {
  const user = await boardUser();
  if (!user) return Response.json(empty, { status: 401, ...quiet });
  const deliverMentions = request
    ? new URL(request.url).searchParams.get('hinweis') === '1'
    : false;
  const beforeId = request
    ? Number(new URL(request.url).searchParams.get('before'))
    : null;
  const limit = request
    ? Number(new URL(request.url).searchParams.get('limit'))
    : null;
  try {
    return payload(
      await chatSnapshot(user, null, null, {
        deliverMentions,
        beforeId: Number.isNaN(beforeId) ? null : beforeId,
        limit: Number.isNaN(limit) ? null : limit,
      })
    );
  } catch (error) {
    await reportFailure('chat', error);
    return Response.json(empty, { status: 500, ...quiet });
  }
}

export async function POST(request) {
  const user = await boardUser();
  if (!user) return Response.json(empty, { status: 401, ...quiet });
  let text = '';
  let typing = null;
  try {
    const body = await request.json();
    text = body?.text;
    if (body?.typing === true || body?.typing === false) typing = body.typing;
  } catch {
    return Response.json({ error: 'text' }, { status: 400, ...quiet });
  }
  if (typing != null && text == null) {
    try {
      if (typing) await markTyping(user.id);
      else await clearTyping(user.id);
      return Response.json({ ok: true }, quiet);
    } catch (error) {
      await reportFailure('chat', error);
      return Response.json({ ok: false }, { status: 500, ...quiet });
    }
  }
  if (!cleanChatText(text)) return Response.json({ error: 'text' }, { status: 400, ...quiet });
  try {
    return payload(await chatSnapshot(user, cleanChatText(text)));
  } catch (error) {
    await reportFailure('chat', error);
    return Response.json(empty, { status: 500, ...quiet });
  }
}

export async function DELETE(request) {
  const user = await boardUser();
  if (!user) return Response.json(empty, { status: 401, ...quiet });
  let id = 0;
  try {
    const body = await request.json();
    id = Number(body?.id);
  } catch {
    return Response.json({ error: 'id' }, { status: 400, ...quiet });
  }
  if (!Number.isInteger(id) || id <= 0)
    return Response.json({ error: 'id' }, { status: 400, ...quiet });
  try {
    return payload(await chatSnapshot(user, null, id));
  } catch (error) {
    await reportFailure('chat', error);
    return Response.json(empty, { status: 500, ...quiet });
  }
}
