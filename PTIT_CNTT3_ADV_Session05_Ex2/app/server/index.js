import {createServer} from 'node:http';
import {db} from './db.js';

const send = (response, status, body) => {
  response.writeHead(status, {'content-type': 'application/json; charset=utf-8'});
  response.end(JSON.stringify(body));
};

const readJson = async (request) => {
  let raw = '';
  for await (const chunk of request) raw += chunk;
  return JSON.parse(raw);
};

const BOOKING_SELECT = `
  SELECT b.id, b.room_id AS roomId, r.name AS roomName, b.owner, b.title,
         b.date, b.start_time AS startTime, b.end_time AS endTime
  FROM bookings b
  JOIN rooms r ON r.id = b.room_id
`;

createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost');
  if (request.method === 'GET' && url.pathname === '/api/rooms') {
    return send(response, 200, db.prepare('SELECT * FROM rooms').all());
  }
  if (request.method === 'GET' && url.pathname === '/api/bookings') {
    const owner = url.searchParams.get('owner');
    const baseQuery = `${BOOKING_SELECT} WHERE b.cancelled_at IS NULL`;
    const rows = owner
      ? db.prepare(`${baseQuery} AND b.owner = ? ORDER BY b.date ASC, b.start_time ASC`).all(owner)
      : db.prepare(`${baseQuery} ORDER BY b.date ASC, b.start_time ASC`).all();
    return send(response, 200, rows);
  }
  if (request.method === 'POST' && url.pathname === '/api/bookings') {
    let body;
    try {
      body = await readJson(request);
    } catch {
      return send(response, 400, {error: 'Thông tin chưa hợp lệ'});
    }
    const {roomId, owner, title, date, startTime, endTime} = body || {};
    if (!roomId || !owner || !title || !date || !startTime || !endTime || endTime <= startTime) {
      return send(response, 400, {error: 'Thông tin chưa hợp lệ'});
    }
    const clash = db
      .prepare('SELECT id FROM bookings WHERE room_id = ? AND date = ? AND cancelled_at IS NULL AND start_time < ? AND end_time > ?')
      .get(roomId, date, endTime, startTime);
    if (clash) return send(response, 409, {error: 'Phòng đã có người đặt trong giờ này'});
    db.prepare('INSERT INTO bookings (room_id, owner, title, date, start_time, end_time) VALUES (?, ?, ?, ?, ?, ?)').run(
      roomId, owner, title, date, startTime, endTime,
    );
    return send(response, 201, {ok: true});
  }
  const rescheduleMatch = url.pathname.match(/^\/api\/bookings\/(\d+)\/reschedule$/);
  if (request.method === 'POST' && rescheduleMatch) {
    let body;
    try {
      body = await readJson(request);
    } catch {
      return send(response, 400, {error: 'Thông tin chưa hợp lệ'});
    }
    const id = Number(rescheduleMatch[1]);
    const {startTime, endTime} = body || {};
    if (!startTime || !endTime || endTime <= startTime) {
      return send(response, 400, {error: 'Giờ kết thúc phải sau giờ bắt đầu'});
    }
    const current = db.prepare(`${BOOKING_SELECT} WHERE b.id = ? AND b.cancelled_at IS NULL`).get(id);
    if (!current) return send(response, 404, {error: 'Không tìm thấy lịch đang hoạt động'});
    const clash = db.prepare(`
      SELECT id FROM bookings
      WHERE room_id = ? AND date = ? AND id != ? AND cancelled_at IS NULL
        AND start_time < ? AND end_time > ?
    `).get(current.roomId, current.date, id, endTime, startTime);
    if (clash) return send(response, 409, {error: 'Phòng đã có người đặt trong giờ này'});

    const reschedule = () => {
      const cancelledAt = new Date().toISOString();
      const cancelled = db.prepare('UPDATE bookings SET cancelled_at = ? WHERE id = ? AND cancelled_at IS NULL').run(cancelledAt, id);
      if (!cancelled.changes) throw new Error('BOOKING_ALREADY_CHANGED');
      const inserted = db.prepare(`
        INSERT INTO bookings (room_id, owner, title, date, start_time, end_time)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(current.roomId, current.owner, current.title, current.date, startTime, endTime);
      return db.prepare(`${BOOKING_SELECT} WHERE b.id = ?`).get(Number(inserted.lastInsertRowid));
    };
    try {
      db.exec('BEGIN IMMEDIATE');
      const booking = reschedule();
      db.exec('COMMIT');
      return send(response, 200, {ok: true, booking});
    } catch (error) {
      db.exec('ROLLBACK');
      if (error.message === 'BOOKING_ALREADY_CHANGED') return send(response, 409, {error: 'Lịch đã được thay đổi'});
      throw error;
    }
  }
  const cancelMatch = url.pathname.match(/^\/api\/bookings\/(\d+)\/cancel$/);
  if (request.method === 'PATCH' && cancelMatch) {
    const id = Number(cancelMatch[1]);
    const result = db
      .prepare('UPDATE bookings SET cancelled_at = ? WHERE id = ? AND cancelled_at IS NULL')
      .run(new Date().toISOString(), id);
    if (result.changes === 0) {
      return send(response, 404, {error: 'Không tìm thấy'});
    }
    return send(response, 200, {ok: true});
  }
  return send(response, 404, {error: 'Không tìm thấy'});
}).listen(5191, () => console.log('API: http://localhost:5191'));
