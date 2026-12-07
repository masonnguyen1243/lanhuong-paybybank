/**
 * Nhận dữ liệu form từ trang dang-ky-tu-van-heno và ghi vào Google Sheet.
 *
 * Cách cài:
 * 1. Mở Google Sheet nhận dữ liệu → Tiện ích mở rộng → Apps Script.
 * 2. Dán toàn bộ file này vào Code.gs, bấm Lưu.
 * 3. Triển khai → Tùy chọn triển khai mới → loại "Ứng dụng web":
 *      - Thực thi với tư cách: Tôi
 *      - Người có quyền truy cập: Bất kỳ ai
 * 4. Cấp quyền, rồi copy URL dạng https://script.google.com/macros/s/.../exec
 *    dán vào GOOGLE_SCRIPT_URL trong index.html.
 * Mỗi lần sửa script phải "Quản lý triển khai" → sửa → chọn "Phiên bản mới".
 */

// Tab nhận dữ liệu: số sau "gid=" trên URL của tab (ví dụ ...#gid=1).
const SHEET_GID = 1;

const HEADERS = [
  'Thời gian',
  'Sản phẩm',
  'Họ và tên',
  'Số điện thoại',
  'Email',
  'Đơn vị / Cửa hàng',
  'Nhu cầu giải pháp',
  'Mô tả nhu cầu',
];

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const data = JSON.parse(e.postData.contents);
    const sheet = getTargetSheet_();

    if (sheet.getLastRow() === 0) {
      sheet.appendRow(HEADERS);
      sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
      sheet.setFrozenRows(1);
    }

    sheet.appendRow([
      new Date(),
      clean_(data.product),
      clean_(data.fullName),
      "'" + String(data.phone || '').trim(), // giữ số 0 đầu
      clean_(data.email),
      clean_(data.company),
      clean_(data.needType),
      clean_(data.note),
    ]);

    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function getTargetSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheets().find((s) => s.getSheetId() === SHEET_GID);
  if (!sheet) throw new Error('Không tìm thấy tab có gid=' + SHEET_GID);
  return sheet;
}

// Chặn chèn công thức (=, +, -, @) từ dữ liệu người dùng nhập.
function clean_(value) {
  const s = String(value == null ? '' : value).trim().slice(0, 2000);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}
