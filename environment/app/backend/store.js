// In-memory data store for RoomBook.
// Kept intentionally simple (no external DB) since the app only needs to
// survive a single server process lifetime for this exercise.

let people = [];
let rooms = [];
let bookings = [];
let nextPersonId = 1;
let nextRoomId = 1;
let nextBookingId = 1;

function reset() {
  people = [];
  rooms = [];
  bookings = [];
  nextPersonId = 1;
  nextRoomId = 1;
  nextBookingId = 1;
}

function listPeople() {
  return people.slice();
}

function findPerson(id) {
  return people.find((p) => p.id === id) || null;
}

function createPerson(name) {
  const person = { id: nextPersonId++, name };
  people.push(person);
  return person;
}

function listRooms() {
  return rooms.slice();
}

function findRoom(id) {
  return rooms.find((r) => r.id === id) || null;
}

function createRoom(name) {
  const room = { id: nextRoomId++, name };
  rooms.push(room);
  return room;
}

/**
 * Remove a room entirely. Existing bookings for it are left as historical
 * records (their room_id will simply no longer resolve to a live room);
 * this only affects whether the room can be booked going forward.
 *
 * Returns true if a room was found and removed, false otherwise.
 */
function deleteRoom(id) {
  const index = rooms.findIndex((r) => r.id === id);
  if (index === -1) {
    return false;
  }
  rooms.splice(index, 1);
  return true;
}

function listBookings() {
  return bookings.slice();
}

function findBooking(id) {
  return bookings.find((b) => b.id === id) || null;
}

/**
 * Two half-open time ranges [aStart, aEnd) and [bStart, bEnd) overlap iff
 * aStart < bEnd and bStart < aEnd. Back-to-back ranges (one ending exactly
 * when the other starts) are NOT considered overlapping under this
 * definition -- a 1:00-2:00 booking and a 2:00-3:00 booking for the same
 * room can coexist.
 */
function rangesOverlap(aStart, aEnd, bStart, bEnd) {
  return aStart <= bEnd && bStart <= aEnd;
}

/**
 * Find any existing, non-cancelled booking for `roomId` that overlaps
 * [startMs, endMs), excluding `excludeBookingId` if given (used when
 * checking a booking against itself during an update). Cancelled bookings
 * no longer hold their time slot, so they're excluded from this check --
 * a cancelled booking must never continue to block the room.
 */
function findConflict(roomId, startMs, endMs, excludeBookingId) {
  return (
    bookings.find(
      (b) =>
        b.room_id === roomId &&
        b.id !== excludeBookingId &&
        rangesOverlap(startMs, endMs, new Date(b.start_time).getTime(), new Date(b.end_time).getTime())
    ) || null
  );
}

function createBooking({ roomId, bookedBy, title, startTime, endTime }) {
  const startMs = new Date(startTime).getTime();
  const endMs = new Date(endTime).getTime();
  const conflict = findConflict(roomId, startMs, endMs);
  if (conflict) {
    const err = new Error('this room is already booked for part of that time');
    err.code = 'booking_conflict';
    throw err;
  }
  const booking = {
    id: nextBookingId++,
    room_id: roomId,
    booked_by: bookedBy,
    title,
    start_time: startTime,
    end_time: endTime,
    cancelled: false,
    created_at: new Date().toISOString()
  };
  bookings.push(booking);
  return booking;
}

/**
 * Cancel a booking, freeing its room for that time slot. Returns the
 * updated booking, or null if no booking with that id exists.
 */
function cancelBooking(id) {
  const booking = findBooking(id);
  if (!booking) {
    return null;
  }
  booking.cancelled = true;
  return booking;
}

module.exports = {
  reset,
  listPeople,
  findPerson,
  createPerson,
  listRooms,
  findRoom,
  createRoom,
  deleteRoom,
  listBookings,
  findBooking,
  rangesOverlap,
  findConflict,
  createBooking,
  cancelBooking
};
