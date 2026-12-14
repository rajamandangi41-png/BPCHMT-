import { formatDisplayDate } from './istTime.js';

function formatCount(n) {
  return String(Number(n) || 0).padStart(2, '0');
}

function buildHostelSection(title, totalLabel, students) {
  const lines = [title, '', 'Student List:'];
  if (!students || students.length === 0) {
    lines.push('No students submitted.');
  } else {
    students.forEach((student, idx) => {
      const prefLabel = student.meal_preference === 'veg' ? 'Veg' : 'Non-Veg';
      lines.push(`${idx + 1}. ${student.student_name} – ${prefLabel}`);
    });
  }

  const vegCount = students.filter((s) => s.meal_preference === 'veg').length;
  const nonVegCount = students.filter((s) => s.meal_preference === 'non_veg').length;
  const totalCount = students.length;

  lines.push('');
  lines.push(`Total Veg: ${formatCount(vegCount)}`);
  lines.push(`Total Non-Veg: ${formatCount(nonVegCount)}`);
  lines.push(`${totalLabel}: ${formatCount(totalCount)}`);

  return {
    lines,
    vegCount,
    nonVegCount,
    totalCount,
  };
}

/**
 * Combines Boys Hostel and Girls Hostel submissions into the exact BPCHMT WhatsApp report format.
 */
export function buildCombinedMealReport({ reportDate, mealType, submissions }) {
  const boysSubmissions = (submissions || []).filter((s) => s.hostel === 'boys');
  const girlsSubmissions = (submissions || []).filter((s) => s.hostel === 'girls');

  const flattenStudents = (subs) =>
    subs
      .slice()
      .sort((a, b) => new Date(a.submitted_at).getTime() - new Date(b.submitted_at).getTime())
      .flatMap((sub) =>
        (sub.students || [])
          .slice()
          .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
          .map((st) => ({
            ...st,
            room_number: sub.room_number,
            representative_name: sub.representative_name,
          }))
      );

  const boysStudents = flattenStudents(boysSubmissions);
  const girlsStudents = flattenStudents(girlsSubmissions);

  const boysSection = buildHostelSection('BOYS HOSTEL', 'Total Boys Meals', boysStudents);
  const girlsSection = buildHostelSection('GIRLS HOSTEL', 'Total Girls Meals', girlsStudents);

  const totalVeg = boysSection.vegCount + girlsSection.vegCount;
  const totalNonVeg = boysSection.nonVegCount + girlsSection.nonVegCount;
  const grandTotal = boysSection.totalCount + girlsSection.totalCount;

  const displayDate = formatDisplayDate(reportDate);
  const mealUpper = String(mealType || '').toUpperCase();

  const reportLines = [
    'BPCHMT',
    'DAILY HOSTEL MEAL REPORT',
    '',
    `Date: ${displayDate}`,
    `Meal: ${mealUpper}`,
    '',
    ...boysSection.lines,
    '',
    ...girlsSection.lines,
    '',
    'FINAL MEAL SUMMARY',
    '',
    `Total Veg Meals: ${formatCount(totalVeg)}`,
    `Total Non-Veg Meals: ${formatCount(totalNonVeg)}`,
    `GRAND TOTAL MEALS: ${formatCount(grandTotal)}`,
  ];

  const reportText = reportLines.join('\n');

  const snapshot = {
    reportDate,
    displayDate,
    mealType,
    boys: {
      vegCount: boysSection.vegCount,
      nonVegCount: boysSection.nonVegCount,
      total: boysSection.totalCount,
      submissionsCount: boysSubmissions.length,
      rooms: boysSubmissions.map((s) => ({
        id: s.id,
        roomNumber: s.room_number,
        representativeName: s.representative_name,
        submittedAt: s.submitted_at,
        vegCount: s.veg_count,
        nonVegCount: s.non_veg_count,
        totalStudents: s.total_students,
      })),
      students: boysStudents.map((s, i) => ({
        index: i + 1,
        studentName: s.student_name,
        mealPreference: s.meal_preference,
        roomNumber: s.room_number,
      })),
    },
    girls: {
      vegCount: girlsSection.vegCount,
      nonVegCount: girlsSection.nonVegCount,
      total: girlsSection.totalCount,
      submissionsCount: girlsSubmissions.length,
      rooms: girlsSubmissions.map((s) => ({
        id: s.id,
        roomNumber: s.room_number,
        representativeName: s.representative_name,
        submittedAt: s.submitted_at,
        vegCount: s.veg_count,
        nonVegCount: s.non_veg_count,
        totalStudents: s.total_students,
      })),
      students: girlsStudents.map((s, i) => ({
        index: i + 1,
        studentName: s.student_name,
        mealPreference: s.meal_preference,
        roomNumber: s.room_number,
      })),
    },
    summary: {
      totalVeg,
      totalNonVeg,
      grandTotal,
    },
  };

  return {
    report_date: reportDate,
    meal_type: mealType,
    boys_veg_count: boysSection.vegCount,
    boys_non_veg_count: boysSection.nonVegCount,
    boys_total: boysSection.totalCount,
    girls_veg_count: girlsSection.vegCount,
    girls_non_veg_count: girlsSection.nonVegCount,
    girls_total: girlsSection.totalCount,
    total_veg: totalVeg,
    total_non_veg: totalNonVeg,
    grand_total: grandTotal,
    report_text: reportText,
    report_snapshot: snapshot,
  };
}
