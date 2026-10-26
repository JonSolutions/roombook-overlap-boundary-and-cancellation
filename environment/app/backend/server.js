const express = require('express');
const cors = require('cors');
const store = require('./store');

const app = express();
app.use(cors());
app.use(express.json());

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.get('/api/people', (req, res) => {
  res.json(store.listPeople());
});

app.post('/api/people', (req, res) => {
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  if (!name) {
    return res.status(400).json({ error: 'name is required' });
  }
  const person = store.createPerson(name);
  res.status(201).json(person);
});

app.get('/api/rooms', (req, res) => {
  res.json(store.listRooms());
});

app.post('/api/rooms', (req, res) => {
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  if (!name) {
    return res.status(400).json({ error: 'name is required' });
  }
  const room = store.createRoom(name);
  res.status(201).json(room);
});

app.delete('/api/rooms/:id', (req, res) => {
  const id = req.params.id;
  const removed = store.deleteRoom(id);
  if (!removed) {
    return res.status(404).json({ error: `no room with id ${id}` });
  }
  res.status(200).json({ deleted: true, id });
});

app.get('/api/bookings', (req, res) => {
  res.json(store.listBookings());
});

app.post('/api/bookings', (req, res) => {
  const {
    room_id: roomId,
    booked_by: bookedBy,
    title,
    start_time: startTime,
    end_time: endTime
  } = req.body;

  const cleanTitle = typeof title === 'string' ? title.trim() : '';
  if (!cleanTitle) {
    return res.status(400).json({ error: 'title is required' });
  }
  if (!store.findRoom(roomId)) {
    return res.status(400).json({ error: 'room_id must reference an existing room' });
  }
  if (!store.findPerson(bookedBy)) {
    return res.status(400).json({ error: 'booked_by must reference an existing person' });
  }
  const startMs = Date.parse(startTime);
  const endMs = Date.parse(endTime);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) {
    return res.status(400).json({ error: 'start_time and end_time must be valid timestamps' });
  }
  if (endMs <= startMs) {
    return res.status(400).json({ error: 'end_time must be after start_time' });
  }

  try {
    const booking = store.createBooking({ roomId, bookedBy, title: cleanTitle, startTime, endTime });
    res.status(201).json(booking);
  } catch (err) {
    if (err.code === 'booking_conflict') {
      return res.status(409).json({ error: err.message, code: err.code });
    }
    throw err;
  }
});

app.post('/api/bookings/:id/cancel', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    return res.status(400).json({ error: 'booking id must be an integer' });
  }
  const booking = store.cancelBooking(id);
  if (!booking) {
    return res.status(404).json({ error: `no booking with id ${id}` });
  }
  res.status(200).json(booking);
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`RoomBook backend listening on port ${PORT}`);
});

module.exports = app;
