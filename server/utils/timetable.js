export const WEEKLY_TIMETABLE = [
  { dayOfWeek: 1, dayName: 'Monday', rooms: ['Room 7'] },
  { dayOfWeek: 2, dayName: 'Tuesday', rooms: ['Room 7'] },
  { dayOfWeek: 3, dayName: 'Wednesday', rooms: ['Room 4', 'Room 5'] },
  { dayOfWeek: 4, dayName: 'Thursday', rooms: ['Room 4', 'Room 5'] },
  { dayOfWeek: 5, dayName: 'Friday', rooms: ['Room 2'] },
  { dayOfWeek: 6, dayName: 'Saturday', rooms: ['Room 6'] },
  { dayOfWeek: 0, dayName: 'Sunday', rooms: ['Room 6'] },
];

export const ALL_BOYS_ROOMS = ['Room 2', 'Room 4', 'Room 5', 'Room 6', 'Room 7'];

/**
 * Normalizes room strings like "7", "room 7", "ROOM-7" -> "Room 7".
 */
export function normalizeRoomNumber(input) {
  const raw = String(input || '').trim();
  if (!raw) return '';
  const match = raw.match(/^(?:room[\s\-_]*)?(\d+[a-zA-Z]?)$/i);
  if (match) {
    return `Room ${match[1].toUpperCase()}`;
  }
  return raw.replace(/\s+/g, ' ');
}

export function getResponsibleRoomsForDay(dayOfWeek, timetableRows = null) {
  if (Array.isArray(timetableRows) && timetableRows.length > 0) {
    const matching = timetableRows
      .filter((r) => Number(r.day_of_week) === Number(dayOfWeek) && r.is_active !== false)
      .map((r) => normalizeRoomNumber(r.room_number));
    if (matching.length > 0) {
      return [...new Set(matching)];
    }
  }
  const entry = WEEKLY_TIMETABLE.find((d) => d.dayOfWeek === Number(dayOfWeek));
  return entry ? [...entry.rooms] : [];
}

/**
 * Validates room permission for Boys Hostel and Girls Hostel submissions.
 * - Boys Hostel: strictly enforces today's responsible room(s) on the backend.
 * - Girls Hostel: collected by Boys Hostel representatives (allows valid room number, defaults to today's room).
 */
export function validateRoomForSubmission({ hostel, roomNumber, dayOfWeek, dayName, timetableRows = null }) {
  const normalizedRoom = normalizeRoomNumber(roomNumber);
  if (!normalizedRoom) {
    return { valid: false, normalizedRoom: '', reason: 'Room Number is required.' };
  }

  const responsibleRooms = getResponsibleRoomsForDay(dayOfWeek, timetableRows);

  if (hostel === 'boys') {
    const isPermitted = responsibleRooms.some(
      (r) => r.toLowerCase() === normalizedRoom.toLowerCase()
    );
    if (!isPermitted) {
      return {
        valid: false,
        normalizedRoom,
        responsibleRooms,
        reason: `On ${dayName}, only ${responsibleRooms.join(' and ')} ${responsibleRooms.length > 1 ? 'are' : 'is'} permitted to submit Boys Hostel meal lists. "${normalizedRoom}" is not scheduled today.`,
      };
    }
    return {
      valid: true,
      normalizedRoom: responsibleRooms.find((r) => r.toLowerCase() === normalizedRoom.toLowerCase()) || normalizedRoom,
      responsibleRooms,
    };
  }

  // Girls Hostel: collected by Boys Hostel representatives.
  return {
    valid: true,
    normalizedRoom,
    responsibleRooms,
  };
}
