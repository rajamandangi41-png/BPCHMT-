import PDFDocument from 'pdfkit';
import ExcelJS from 'exceljs';
import { formatDisplayDate, formatISTTimestamp } from '../utils/istTime.js';

/**
 * Generates a formatted PDF buffer for a Meal Report.
 */
export function generateReportPdfBuffer(report) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 48, size: 'A4' });
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const snapshot = report.report_snapshot || {};
    const displayDate = snapshot.displayDate || formatDisplayDate(report.report_date);
    const mealLabel = String(report.meal_type || '').toUpperCase();

    // Header banner
    doc.rect(48, 42, doc.page.width - 96, 62).fill('#065f46');
    doc.fillColor('#ffffff').fontSize(18).font('Helvetica-Bold').text('BPCHMT – HOSTEL MEAL REPORT', 64, 54);
    doc
      .fontSize(10)
      .font('Helvetica')
      .text(`Date: ${displayDate}   |   Meal: ${mealLabel}   |   Generated: ${formatISTTimestamp(report.generated_at)}`, 64, 80);

    doc.moveDown(2.5);
    doc.fillColor('#111827');

    // Summary Box
    const summaryY = 122;
    doc.roundedRect(48, summaryY, doc.page.width - 96, 56, 6).fill('#ecfdf5');
    doc.fillColor('#065f46').font('Helvetica-Bold').fontSize(11);
    doc.text(`Total Veg Meals: ${report.total_veg}`, 64, summaryY + 12);
    doc.text(`Total Non-Veg Meals: ${report.total_non_veg}`, 230, summaryY + 12);
    doc.text(`Grand Total Meals: ${report.grand_total}`, 410, summaryY + 12);
    doc
      .fillColor('#374151')
      .font('Helvetica')
      .fontSize(9.5)
      .text(
        `Boys Hostel: ${report.boys_total} (Veg: ${report.boys_veg_count}, Non-Veg: ${report.boys_non_veg_count})   |   Girls Hostel: ${report.girls_total} (Veg: ${report.girls_veg_count}, Non-Veg: ${report.girls_non_veg_count})`,
        64,
        summaryY + 34
      );

    let cursorY = summaryY + 76;

    const renderSection = (title, students, veg, nonVeg, total) => {
      if (cursorY > doc.page.height - 120) {
        doc.addPage();
        cursorY = 48;
      }
      doc.fillColor('#065f46').font('Helvetica-Bold').fontSize(13).text(title, 48, cursorY);
      cursorY += 20;

      if (!students || students.length === 0) {
        doc.fillColor('#6b7280').font('Helvetica-Oblique').fontSize(10).text('No students submitted.', 56, cursorY);
        cursorY += 20;
      } else {
        students.forEach((st, idx) => {
          if (cursorY > doc.page.height - 70) {
            doc.addPage();
            cursorY = 48;
          }
          const pref = st.mealPreference === 'veg' ? 'Veg' : 'Non-Veg';
          doc
            .fillColor('#111827')
            .font('Helvetica')
            .fontSize(10)
            .text(`${idx + 1}. ${st.studentName}`, 56, cursorY, { continued: true })
            .fillColor(st.mealPreference === 'veg' ? '#047857' : '#b45309')
            .text(` — ${pref} (${st.roomNumber || ''})`);
          cursorY += 16;
        });
      }

      doc
        .fillColor('#111827')
        .font('Helvetica-Bold')
        .fontSize(10)
        .text(`Total Veg: ${veg}   |   Total Non-Veg: ${nonVeg}   |   Total: ${total}`, 56, cursorY + 4);
      cursorY += 28;
    };

    renderSection(
      'BOYS HOSTEL',
      snapshot.boys?.students || [],
      report.boys_veg_count,
      report.boys_non_veg_count,
      report.boys_total
    );

    renderSection(
      'GIRLS HOSTEL',
      snapshot.girls?.students || [],
      report.girls_veg_count,
      report.girls_non_veg_count,
      report.girls_total
    );

    doc.end();
  });
}

/**
 * Generates an Excel (.xlsx) workbook buffer from submissions & optional date/meal filters.
 */
export async function generateSubmissionsExcelBuffer({ submissions, title = 'BPCHMT Hostel Meal Records' }) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'BPCHMT Hostel Meal Management';
  workbook.created = new Date();

  const summarySheet = workbook.addWorksheet('Submissions Summary');
  summarySheet.columns = [
    { header: 'Date', key: 'meal_date', width: 14 },
    { header: 'Meal', key: 'meal_type', width: 10 },
    { header: 'Hostel', key: 'hostel', width: 14 },
    { header: 'Room Number', key: 'room_number', width: 14 },
    { header: 'Representative', key: 'representative_name', width: 22 },
    { header: 'Veg Count', key: 'veg_count', width: 12 },
    { header: 'Non-Veg Count', key: 'non_veg_count', width: 14 },
    { header: 'Total Students', key: 'total_students', width: 15 },
    { header: 'Status', key: 'status', width: 12 },
    { header: 'Submitted At (IST)', key: 'submitted_at', width: 26 },
  ];

  summarySheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  summarySheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF065F46' } };

  const studentSheet = workbook.addWorksheet('Student Meal List');
  studentSheet.columns = [
    { header: 'Date', key: 'meal_date', width: 14 },
    { header: 'Meal', key: 'meal_type', width: 10 },
    { header: 'Hostel', key: 'hostel', width: 14 },
    { header: 'Room Number', key: 'room_number', width: 14 },
    { header: 'Representative', key: 'representative_name', width: 22 },
    { header: '#', key: 'sort_order', width: 6 },
    { header: 'Student Name', key: 'student_name', width: 28 },
    { header: 'Preference', key: 'meal_preference', width: 14 },
  ];

  studentSheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  studentSheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF065F46' } };

  for (const sub of submissions) {
    summarySheet.addRow({
      meal_date: formatDisplayDate(sub.meal_date),
      meal_type: String(sub.meal_type).toUpperCase(),
      hostel: sub.hostel === 'boys' ? 'Boys Hostel' : 'Girls Hostel',
      room_number: sub.room_number,
      representative_name: sub.representative_name,
      veg_count: sub.veg_count,
      non_veg_count: sub.non_veg_count,
      total_students: sub.total_students,
      status: sub.status,
      submitted_at: formatISTTimestamp(sub.submitted_at),
    });

    for (const st of sub.students || []) {
      studentSheet.addRow({
        meal_date: formatDisplayDate(sub.meal_date),
        meal_type: String(sub.meal_type).toUpperCase(),
        hostel: sub.hostel === 'boys' ? 'Boys Hostel' : 'Girls Hostel',
        room_number: sub.room_number,
        representative_name: sub.representative_name,
        sort_order: st.sort_order,
        student_name: st.student_name,
        meal_preference: st.meal_preference === 'veg' ? 'Veg' : 'Non-Veg',
      });
    }
  }

  summarySheet.addRow({});
  const totalVeg = submissions.reduce((sum, s) => sum + (s.veg_count || 0), 0);
  const totalNonVeg = submissions.reduce((sum, s) => sum + (s.non_veg_count || 0), 0);
  const totalAll = submissions.reduce((sum, s) => sum + (s.total_students || 0), 0);
  const totalRow = summarySheet.addRow({
    meal_date: title,
    representative_name: 'GRAND TOTAL',
    veg_count: totalVeg,
    non_veg_count: totalNonVeg,
    total_students: totalAll,
  });
  totalRow.font = { bold: true };

  return workbook.xlsx.writeBuffer();
}
