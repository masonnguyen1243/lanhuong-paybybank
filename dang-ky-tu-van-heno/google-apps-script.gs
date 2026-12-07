/**
 * Nhận dữ liệu form từ trang dang-ky-tu-van-heno và ghi vào Google Sheet
 * "HỆ THỐNG QUẢN LÝ LEAD ĐĂNG KÝ TƯ VẤN - HENO".
 *
 * - Form FinOne          → tab gid=1 (Lead FinOne)
 * - Form Tingee Open API → tab gid=2 (Lead Tingee Open API)
 * Tab gid=0 là báo cáo tổng hợp, script không ghi vào.
 *
 * Cách cài:
 * 1. Mở Google Sheet → Tiện ích mở rộng → Apps Script.
 * 2. Dán toàn bộ file này vào Code.gs, bấm Lưu.
 * 3. Lần đầu: Triển khai → Tùy chọn triển khai mới → "Ứng dụng web"
 *      - Thực thi với tư cách: Tôi
 *      - Người có quyền truy cập: Bất kỳ ai
 *    Lần sau: Triển khai → Quản lý triển khai → sửa → "Phiên bản mới"
 *    (giữ nguyên URL, không phải sửa index.html).
 */

// Dòng tiêu đề cột nằm ở dòng 3 của mỗi tab lead; dữ liệu bắt đầu từ dòng 4.
const HEADER_ROW = 3;
const NEW_STATUS = 'Mới tiếp nhận';
const DATE_FORMAT = 'dd/MM/yyyy HH:mm:ss';

// Mỗi sản phẩm: tab đích và cách dựng 1 dòng theo đúng thứ tự cột của tab đó.
const TARGETS = {
  // STT | Thời gian đăng ký | Họ và tên | Số điện thoại | Email | Tên đơn vị / Cửa hàng
  // | Phân hệ quan tâm | Mô tả nhu cầu cụ thể | Trạng thái xử lý | Nhân viên phụ trách | Ghi chú CSKH
  FinOne: {
    gid: 1,
    row: (d, stt, now) => [
      stt, now, clean_(d.fullName), phone_(d.phone), clean_(d.email), clean_(d.company),
      finOneModule_(d.needType), clean_(d.note), NEW_STATUS, '', '',
    ],
  },
  // STT | Thời gian đăng ký | Họ và tên | Số điện thoại | Email doanh nghiệp | Tên công ty / Nền tảng
  // | Nhu cầu tích hợp / Ý tưởng sản phẩm | Trạng thái xử lý | Nhân viên phụ trách | Ghi chú kỹ thuật / Sales
  'Tingee Open API': {
    gid: 2,
    row: (d, stt, now) => [
      stt, now, clean_(d.fullName), phone_(d.phone), clean_(d.email), clean_(d.company),
      clean_(d.note), NEW_STATUS, '', '',
    ],
  },
};

// Đổi số này mỗi lần sửa script. Mở URL /exec trên trình duyệt để xem
// phiên bản đang chạy thật sự (không ghi gì vào Sheet).
const SCRIPT_VERSION = 'v2-tach-tab';

function doGet() {
  return json_({ ok: true, version: SCRIPT_VERSION });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const data = JSON.parse(e.postData.contents);
    const target = TARGETS[data.product];
    if (!target) throw new Error('Sản phẩm không hợp lệ: ' + data.product);

    const sheet = getSheetByGid_(target.gid);
    const newRow = Math.max(sheet.getLastRow(), HEADER_ROW) + 1;
    const stt = newRow - HEADER_ROW;
    const values = target.row(data, stt, new Date());

    sheet.getRange(newRow, 1, 1, values.length).setValues([values]);
    sheet.getRange(newRow, 2).setNumberFormat(DATE_FORMAT);

    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function getSheetByGid_(gid) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet()
    .getSheets()
    .find((s) => s.getSheetId() === gid);
  if (!sheet) throw new Error('Không tìm thấy tab có gid=' + gid);
  return sheet;
}

// Đổi giá trị form sang đúng tên phân hệ mà tab báo cáo đang đếm.
function finOneModule_(value) {
  const v = String(value || '');
  if (v.startsWith('FinOne Shop')) return 'FinOne Shop';
  if (v.startsWith('FinOne Bill')) return 'FinOne Bill';
  if (v.startsWith('Tư vấn trọn bộ')) return 'Tư vấn trọn bộ';
  return clean_(v);
}

// Giữ số 0 ở đầu số điện thoại.
function phone_(value) {
  return "'" + String(value || '').trim().slice(0, 30);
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
