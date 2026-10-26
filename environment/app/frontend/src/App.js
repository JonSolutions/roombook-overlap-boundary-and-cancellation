import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as api from './api';
import './App.css';

function formatRange(startTime, endTime) {
  const start = new Date(startTime);
  const end = new Date(endTime);
  const opts = { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' };
  return `${start.toLocaleString(undefined, opts)} \u2013 ${end.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit'
  })}`;
}

export default function App() {
  const [people, setPeople] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [error, setError] = useState('');

  const [personName, setPersonName] = useState('');
  const [roomName, setRoomName] = useState('');

  const [title, setTitle] = useState('');
  const [roomId, setRoomId] = useState('');
  const [bookedBy, setBookedBy] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');

  // A plain boolean state update alone isn't enough to stop a second click
  // that lands before React has re-rendered the disabled button, since both
  // click handlers can start running before either state update flushes.
  // The ref is checked synchronously, before any await, so it blocks a
  // second submission regardless of render timing.
  const isSubmittingBookingRef = useRef(false);
  const [isSubmittingBooking, setIsSubmittingBooking] = useState(false);

  const fetchPeople = useCallback(async () => {
    setPeople(await api.getPeople());
  }, []);
  const fetchRooms = useCallback(async () => {
    setRooms(await api.getRooms());
  }, []);
  const fetchBookings = useCallback(async () => {
    setBookings(await api.getBookings());
  }, []);

  useEffect(() => {
    Promise.all([fetchPeople(), fetchRooms(), fetchBookings()]).catch((e) => setError(e.message));
  }, [fetchPeople, fetchRooms, fetchBookings]);

  async function handleAddPerson(e) {
    e.preventDefault();
    setError('');
    const name = personName.trim();
    if (!name) return;
    try {
      await api.createPerson(name);
      setPersonName('');
      await fetchPeople();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleAddRoom(e) {
    e.preventDefault();
    setError('');
    const name = roomName.trim();
    if (!name) return;
    try {
      await api.createRoom(name);
      setRoomName('');
      await fetchRooms();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeleteRoom(id) {
    setError('');
    try {
      await api.deleteRoom(id);
      await fetchRooms();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleAddBooking(e) {
    e.preventDefault();
    if (isSubmittingBookingRef.current) return;
    setError('');
    if (!title.trim() || !roomId || !bookedBy || !startTime || !endTime) {
      setError('Fill in a title, a room, who is booking it, and a start and end time.');
      return;
    }
    isSubmittingBookingRef.current = true;
    setIsSubmittingBooking(true);
    try {
      await api.createBooking({
        title: title.trim(),
        room_id: Number(roomId),
        booked_by: Number(bookedBy),
        start_time: new Date(startTime).toISOString(),
        end_time: new Date(endTime).toISOString()
      });
      setTitle('');
      setStartTime('');
      setEndTime('');
    } catch (err) {
      setError(err.message);
    } finally {
      isSubmittingBookingRef.current = false;
      setIsSubmittingBooking(false);
    }
  }

  async function handleCancelBooking(id) {
    setError('');
    try {
      await api.cancelBooking(id);
      await fetchBookings();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="app">
      <header className="app__header">
        <h1>RoomBook</h1>
        <p className="app__tagline">Reserve meeting rooms without double-booking them.</p>
      </header>

      {error && (
        <div className="banner banner--error" data-testid="error-banner">
          {error}
        </div>
      )}

      <div className="layout">
        <section className="panel">
          <h2>People</h2>
          <ul className="people-list" data-testid="people-list">
            {people.map((p) => (
              <li key={p.id} data-testid={`person-${p.id}`}>
                {p.name}
              </li>
            ))}
          </ul>
          <form className="inline-form" data-testid="add-person-form" onSubmit={handleAddPerson}>
            <input
              type="text"
              placeholder="Add a person"
              value={personName}
              onChange={(e) => setPersonName(e.target.value)}
              data-testid="person-name-input"
            />
            <button type="submit">Add</button>
          </form>

          <h2>Rooms</h2>
          <ul className="rooms-list" data-testid="rooms-list">
            {rooms.map((r) => (
              <li key={r.id} data-testid={`room-${r.id}`}>
                {r.name}
                <button type="button" onClick={() => handleDeleteRoom(r.id)} data-testid={`delete-room-${r.id}`}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
          <form className="inline-form" data-testid="add-room-form" onSubmit={handleAddRoom}>
            <input
              type="text"
              placeholder="Add a room"
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
              data-testid="room-name-input"
            />
            <button type="submit">Add</button>
          </form>

          <h2>Book a room</h2>
          <form className="stacked-form" data-testid="add-booking-form" onSubmit={handleAddBooking}>
            <label>
              Title
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                data-testid="booking-title-input"
              />
            </label>
            <label>
              Room
              <select value={roomId} onChange={(e) => setRoomId(e.target.value)} data-testid="booking-room-select">
                <option value="">Choose a room</option>
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Booked by
              <select value={bookedBy} onChange={(e) => setBookedBy(e.target.value)} data-testid="booking-person-select">
                <option value="">Choose a person</option>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Starts
              <input
                type="datetime-local"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                data-testid="booking-start-input"
              />
            </label>
            <label>
              Ends
              <input
                type="datetime-local"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                data-testid="booking-end-input"
              />
            </label>
            <button type="submit" disabled={isSubmittingBooking}>
              Book room
            </button>
          </form>
        </section>

        <section className="panel">
          <h2>Upcoming bookings</h2>
          <ul className="booking-list" data-testid="booking-list">
            {bookings
              .slice()
              .reverse()
              .map((booking) => {
                const room = rooms.find((r) => r.id === booking.room_id);
                const booker = people.find((p) => p.id === booking.booked_by);
                return (
                  <li
                    key={booking.id}
                    className={`booking-item${booking.cancelled ? ' booking-item--cancelled' : ''}`}
                    data-testid={`booking-item-${booking.id}`}
                  >
                    <div className="booking-item__row">
                      <span className="booking-item__title">{booking.title}</span>
                      <span className="booking-item__room">{room ? room.name : 'unknown room'}</span>
                    </div>
                    <div className="booking-item__meta">
                      {formatRange(booking.start_time, booking.end_time)} {'\u00b7'} booked by{' '}
                      {booker ? booker.name : 'someone removed'}
                      {booking.cancelled ? (
                        <span className="booking-item__cancelled-tag" data-testid={`cancelled-tag-${booking.id}`}>
                          cancelled
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="booking-item__cancel"
                          onClick={() => handleCancelBooking(booking.id)}
                          data-testid={`cancel-booking-${booking.id}`}
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
          </ul>
        </section>
      </div>
    </div>
  );
}
