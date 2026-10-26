const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const FRONTEND = process.env.FRONTEND_URL || 'http://localhost:3000';
const BACKEND = process.env.BACKEND_URL || 'http://localhost:5000';

const FIXTURE_PATH = '/logs/verifier/fixture.json';

const ARTIFACTS = process.env.ARTIFACTS_DIR || '/logs/artifacts';
try {
  fs.mkdirSync(ARTIFACTS, { recursive: true });
} catch (e) {
  void e;
}

async function snap(page, name) {
  try {
    if (page && !page.isClosed()) {
      await page.screenshot({ path: path.join(ARTIFACTS, name), fullPage: true });
    }
  } catch (e) {
    void e;
  }
}

function writeJson(name, data) {
  try {
    fs.writeFileSync(path.join(ARTIFACTS, name), JSON.stringify(data, null, 2));
  } catch (e) {
    void e;
  }
}

function readFixture() {
  return JSON.parse(fs.readFileSync(FIXTURE_PATH, 'utf8'));
}

function uniqueId(tag) {
  return `qa.${tag}.${Date.now()}.${Math.floor(Math.random() * 1e6)}`;
}

async function ensureRoom(request, name) {
  const resp = await request.post(`${BACKEND}/api/rooms`, { data: { name } });
  expect(resp.ok(), `creating room "${name}" should succeed`).toBeTruthy();
  return resp.json();
}

test('[F2P][D1] two back-to-back bookings for the same room, with no gap between them, are both accepted', async ({
  request
}) => {
  const fixture = readFixture();
  const [alice] = fixture.people;
  const room = await ensureRoom(request, uniqueId('room-d1'));

  const first = await request.post(`${BACKEND}/api/bookings`, {
    data: {
      room_id: room.id,
      booked_by: alice.id,
      title: 'Standup (D1 check)',
      start_time: '2026-03-02T13:00:00.000Z',
      end_time: '2026-03-02T14:00:00.000Z'
    }
  });
  expect(first.ok(), 'the first booking should succeed').toBeTruthy();
  writeJson('d1_first.json', await first.json());

  const second = await request.post(`${BACKEND}/api/bookings`, {
    data: {
      room_id: room.id,
      booked_by: alice.id,
      title: 'Design review (D1 check)',
      start_time: '2026-03-02T14:00:00.000Z',
      end_time: '2026-03-02T15:00:00.000Z'
    }
  });
  writeJson('d1_second_status.json', { status: second.status() });

  expect(
    second.ok(),
    'a booking that starts exactly when another one for the same room ends must be accepted, not treated as a conflict'
  ).toBeTruthy();
});

test('[P2P] a booking that starts before another ends, and truly overlaps, is still rejected', async ({
  request
}) => {
  const fixture = readFixture();
  const [, bob] = fixture.people;
  const room = await ensureRoom(request, uniqueId('room-d1b'));

  await request.post(`${BACKEND}/api/bookings`, {
    data: {
      room_id: room.id,
      booked_by: bob.id,
      title: 'Planning (D1 edge case)',
      start_time: '2026-03-03T09:00:00.000Z',
      end_time: '2026-03-03T10:00:00.000Z'
    }
  });

  const overlapping = await request.post(`${BACKEND}/api/bookings`, {
    data: {
      room_id: room.id,
      booked_by: bob.id,
      title: 'Conflicting (D1 edge case)',
      start_time: '2026-03-03T09:30:00.000Z',
      end_time: '2026-03-03T10:30:00.000Z'
    }
  });
  writeJson('d1b_overlap_status.json', { status: overlapping.status() });

  expect(
    overlapping.ok(),
    'a booking that genuinely overlaps an existing one for the same room must still be rejected'
  ).toBeFalsy();
});

test('[F2P][D2] cancelling a booking frees the room for that time slot', async ({ request }) => {
  const fixture = readFixture();
  const [alice] = fixture.people;
  const room = await ensureRoom(request, uniqueId('room-d2'));

  const created = await request.post(`${BACKEND}/api/bookings`, {
    data: {
      room_id: room.id,
      booked_by: alice.id,
      title: 'Morning sync (D2 check)',
      start_time: '2026-03-04T09:00:00.000Z',
      end_time: '2026-03-04T09:30:00.000Z'
    }
  });
  const booking = await created.json();
  writeJson('d2_booking.json', booking);

  const cancelResp = await request.post(`${BACKEND}/api/bookings/${booking.id}/cancel`);
  expect(cancelResp.ok(), 'cancelling the booking should succeed').toBeTruthy();

  const rebooked = await request.post(`${BACKEND}/api/bookings`, {
    data: {
      room_id: room.id,
      booked_by: alice.id,
      title: 'New meeting (D2 check)',
      start_time: '2026-03-04T09:00:00.000Z',
      end_time: '2026-03-04T09:30:00.000Z'
    }
  });
  writeJson('d2_rebooked_status.json', { status: rebooked.status() });

  expect(
    rebooked.ok(),
    'once a booking is cancelled, its time slot must be free for a new booking -- a cancelled booking must not keep blocking the room'
  ).toBeTruthy();
});

test('[F2P][D2] a second cancelled booking in a different slot also releases its room', async ({ request }) => {
  const fixture = readFixture();
  const [, bob] = fixture.people;
  const room = await ensureRoom(request, uniqueId('room-d2b'));

  const created = await request.post(`${BACKEND}/api/bookings`, {
    data: {
      room_id: room.id,
      booked_by: bob.id,
      title: 'Afternoon check-in (D2 edge case)',
      start_time: '2026-03-05T15:00:00.000Z',
      end_time: '2026-03-05T15:30:00.000Z'
    }
  });
  const booking = await created.json();

  await request.post(`${BACKEND}/api/bookings/${booking.id}/cancel`);

  const rebooked = await request.post(`${BACKEND}/api/bookings`, {
    data: {
      room_id: room.id,
      booked_by: bob.id,
      title: 'Replacement meeting (D2 edge case)',
      start_time: '2026-03-05T15:15:00.000Z',
      end_time: '2026-03-05T15:45:00.000Z'
    }
  });
  writeJson('d2b_rebooked_status.json', { status: rebooked.status() });

  expect(
    rebooked.ok(),
    'a cancelled booking must release its room regardless of which room or time slot it was for'
  ).toBeTruthy();
});

test('[F2P][D3] booking a room updates the upcoming-bookings list without a page reload', async ({ page, request }) => {
  await page.goto(FRONTEND, { waitUntil: 'domcontentloaded' });
  const fixture = readFixture();
  const [alice] = fixture.people;

  const room = await ensureRoom(request, uniqueId('room-d3'));
  await page.reload({ waitUntil: 'domcontentloaded' });

  const bookingList = page.getByTestId('booking-list');
  await expect(bookingList).toBeVisible();

  const uniqueTitle = uniqueId('d3-check');
  await page.getByTestId('booking-title-input').fill(uniqueTitle);
  await page.getByTestId('booking-room-select').selectOption(String(room.id));
  await page.getByTestId('booking-person-select').selectOption(String(alice.id));
  await page.getByTestId('booking-start-input').fill('2026-04-01T10:00');
  await page.getByTestId('booking-end-input').fill('2026-04-01T10:30');
  await page.getByTestId('add-booking-form').locator('button[type="submit"]').click();

  await expect(
    bookingList,
    'the upcoming-bookings list must show a newly created booking immediately, without a page reload'
  ).toContainText(uniqueTitle, { timeout: 8000 });
});

test('[F2P][D4] removing a room actually removes it from the room list', async ({ request }) => {
  const room = await ensureRoom(request, uniqueId('room-d4'));

  const deleteResp = await request.delete(`${BACKEND}/api/rooms/${room.id}`);
  expect(deleteResp.ok(), 'removing a room that exists should succeed, not fail').toBeTruthy();

  const roomsAfter = await (await request.get(`${BACKEND}/api/rooms`)).json();
  writeJson('d4_rooms_after.json', roomsAfter);

  expect(
    roomsAfter.some((r) => r.id === room.id),
    'a removed room must no longer appear in the room list'
  ).toBe(false);
});

test('[F2P][D5] rapidly double-clicking "Add" for a new room only creates the room once', async ({ page, request }) => {
  await page.goto(FRONTEND, { waitUntil: 'domcontentloaded' });

  const uniqueName = uniqueId('double-submit-room');
  await page.getByTestId('room-name-input').fill(uniqueName);

  const submitButton = page.getByTestId('add-room-form').locator('button[type="submit"]');
  await expect(submitButton).toBeEnabled();

  // Dispatch two submit clicks back-to-back inside the page's own JS turn,
  // before either handler has had a chance to await anything. Two separate
  // locator.click() calls can get serialized by Playwright's own
  // actionability waiting and land on an already-cleared form after the
  // first submission succeeds, which would pass vacuously either way.
  await page.evaluate(() => {
    const button = document.querySelector('[data-testid="add-room-form"] button[type="submit"]');
    button.click();
    button.click();
  });

  await page.waitForTimeout(1500);

  const rooms = await (await request.get(`${BACKEND}/api/rooms`)).json();
  const matching = rooms.filter((r) => r.name === uniqueName);
  writeJson('d5_matching_rooms.json', matching);

  expect(matching.length, 'a rapid double-click on "Add" must not create the same room twice').toBe(1);
});

test('[F2P][D6] a booking\'s full title is readable, not cut off partway through', async ({ page, request }) => {
  const fixture = readFixture();
  const [alice] = fixture.people;
  const longTitle = `${uniqueId('long-title')} full quarterly planning and roadmap review session`;
  const room = await ensureRoom(request, uniqueId('room-d6'));

  const created = await request.post(`${BACKEND}/api/bookings`, {
    data: {
      room_id: room.id,
      booked_by: alice.id,
      title: longTitle,
      start_time: '2026-05-01T13:00:00.000Z',
      end_time: '2026-05-01T14:00:00.000Z'
    }
  });
  expect(created.ok(), 'creating the booking should succeed').toBeTruthy();

  await page.goto(FRONTEND, { waitUntil: 'domcontentloaded' });
  const bookingList = page.getByTestId('booking-list');
  await expect(bookingList).toBeVisible();

  // CSS text-overflow:ellipsis leaves the underlying text node fully
  // intact -- only the visual rendering is cut off -- so checking the
  // element's text content would pass even on the broken version. Compare
  // scrollWidth (the content's real rendered width) against clientWidth
  // (the visible box) instead: if the content needs more room than the
  // box provides, it's being visually truncated regardless of what the
  // DOM text says.
  const titleLocator = bookingList.locator(`text=${longTitle}`).first();
  await expect(titleLocator, 'the booking title should be present in the DOM').toBeVisible();
  const widths = await titleLocator.evaluate((el) => ({ scrollWidth: el.scrollWidth, clientWidth: el.clientWidth }));
  writeJson('d6_title_widths.json', widths);

  expect(
    widths.scrollWidth,
    'the booking title must not be visually truncated -- its full content must fit within its own box'
  ).toBeLessThanOrEqual(widths.clientWidth + 1);
});

test('[P2P] adding a new person appears in the people list and the booking form\'s person dropdown', async ({
  page
}) => {
  await page.goto(FRONTEND, { waitUntil: 'domcontentloaded' });
  await expect(page.getByTestId('people-list')).toBeVisible();

  const uniqueName = uniqueId('person');
  await page.getByTestId('person-name-input').fill(uniqueName);
  await page.getByTestId('add-person-form').locator('button[type="submit"]').click();

  await expect(page.getByTestId('people-list'), 'a newly added person should show up in the people list').toContainText(
    uniqueName
  );
  await expect(
    page.getByTestId('booking-person-select'),
    'a newly added person should be selectable when booking a room'
  ).toContainText(uniqueName);
});

test('[P2P] a newly added room appears in the room list and the booking form\'s room dropdown', async ({ page }) => {
  await page.goto(FRONTEND, { waitUntil: 'domcontentloaded' });
  await expect(page.getByTestId('rooms-list')).toBeVisible();

  const uniqueName = uniqueId('room');
  await page.getByTestId('room-name-input').fill(uniqueName);
  await page.getByTestId('add-room-form').locator('button[type="submit"]').click();

  await expect(page.getByTestId('rooms-list'), 'a newly added room should show up in the room list').toContainText(
    uniqueName
  );
  await expect(
    page.getByTestId('booking-room-select'),
    'a newly added room should be selectable when booking'
  ).toContainText(uniqueName);
});
