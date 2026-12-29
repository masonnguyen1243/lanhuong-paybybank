/**
 * Dùng chung cho các form gửi lead của cả 3 trang: chống bot (Cloudflare Turnstile) và ô số điện thoại 10 số (cuối file).
 *
 * Token do Cloudflare cấp và được gateway Tingee kiểm tra lại, bot gọi thẳng API không có token sẽ bị từ chối (phép tính
 * cộng trên form chỉ kiểm tra ở trình duyệt nên không chặn được).
 *
 * SITE_KEY: dùng ĐÚNG site key của BaaS Portal cùng môi trường với TINGEE_LEAD_API_URL (gateway chỉ có một
 * TURNSTILE_SECRET_KEY), và thêm tên miền intro.paybybank.vn vào widget đó trên Cloudflare. Để trống: giữ phép tính cộng cũ.
 */
(function () {
  var SITE_KEY = "0x4AAAAAAFs2D55f6nyIiNv_";
  var SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?onload=onLeadCaptchaLoad&render=explicit";
  // Widget "flexible" của Turnstile cần tối thiểu 300px, hẹp hơn thì dùng cỡ nhỏ
  var FLEXIBLE_MIN_WIDTH = 300;
  // Quá thời gian này mà Cloudflare chưa tải xong thì coi như không dùng được
  var LOAD_TIMEOUT_MS = 10000;

  var boxes = new Map();
  var widgetIds = new Map();
  var isScriptRequested = false;
  var isScriptFailed = false;
  var failedForms = new Set();

  function renderWidget(form) {
    if (!window.turnstile || widgetIds.has(form)) return;
    var box = boxes.get(form);
    var width = box.clientWidth;
    widgetIds.set(
      form,
      window.turnstile.render(box, {
        sitekey: SITE_KEY,
        action: "lead",
        language: "vi",
        size: width && width < FLEXIBLE_MIN_WIDTH ? "compact" : "flexible",
        callback: function () {
          failedForms.delete(form);
        },
        "error-callback": function (code) {
          console.error("Turnstile lỗi:", code);
          failedForms.add(form);
          return true;
        },
        "unsupported-callback": function () {
          failedForms.add(form);
        },
      }),
    );
  }

  function requestScript() {
    if (isScriptRequested) return;
    isScriptRequested = true;
    window.onLeadCaptchaLoad = function () {
      isScriptFailed = false;
      boxes.forEach(function (_box, form) {
        renderWidget(form);
      });
    };
    var script = document.createElement("script");
    script.src = SCRIPT_URL;
    script.async = true;
    script.onerror = function () {
      // Mạng chặn Cloudflare: cho tải lại ở lần bấm gửi sau
      isScriptRequested = false;
      isScriptFailed = true;
      script.remove();
    };
    setTimeout(function () {
      if (!window.turnstile) isScriptFailed = true;
    }, LOAD_TIMEOUT_MS);
    document.head.appendChild(script);
  }

  window.LeadCaptcha = {
    missingMessage: "Vui lòng chờ xác thực chống robot hoàn tất rồi bấm gửi lại. Nếu vẫn không được, hãy gọi Tổng đài 1900 255 567!",

    /** Đặt widget ngay trước `anchor`; `oldCaptcha` (phép tính cộng) bị thay thế nên gỡ khỏi form */
    mount: function (form, anchor, oldCaptcha) {
      if (!SITE_KEY || boxes.has(form)) return;
      var box = document.createElement("div");
      box.style.cssText = "width: 100%; margin: 8px 0";
      anchor.parentNode.insertBefore(box, anchor);
      if (oldCaptcha) oldCaptcha.remove();
      boxes.set(form, box);
      requestScript();
      renderWidget(form);
    },

    /** Token của form; undefined khi chưa bật hoặc khách chưa xác thực xong */
    getToken: function (form) {
      if (!SITE_KEY) return undefined;
      requestScript();
      var widgetId = widgetIds.get(form);
      return (widgetId !== undefined && window.turnstile.getResponse(widgetId)) || undefined;
    },

    /**
     * Khách còn phải chờ / làm xác thực. Turnstile hỏng (mạng chặn, sai tên miền) thì cho gửi không kèm token: lead vẫn vào
     * Google Sheet, còn gateway tự từ chối nếu đang bật captcha.
     */
    isPending: function (form) {
      return !!SITE_KEY && !isScriptFailed && !failedForms.has(form) && !this.getToken(form);
    },

    /** Token chỉ dùng được một lần: gọi sau mỗi lần gửi, dù thành công hay lỗi */
    reset: function (form) {
      var widgetId = widgetIds.get(form);
      if (widgetId !== undefined) window.turnstile.reset(widgetId);
    },
  };
})();

/** Ô số điện thoại: chỉ nhận chữ số, đúng 10 số bắt đầu bằng 0. Dán / tự điền dạng +84 912 345 678 thì đổi về 0912345678 */
(function () {
  function normalize(value) {
    return value
      .replace(/\D/g, "")
      .replace(/^(?:00)?840?(?=\d{9}$)/, "0")
      .slice(0, 10);
  }

  document.querySelectorAll('input[type="tel"]').forEach(function (input) {
    input.inputMode = "numeric";
    input.addEventListener("input", function () {
      var value = normalize(input.value);
      if (value !== input.value) input.value = value;
      input.setCustomValidity(!value || /^0\d{9}$/.test(value) ? "" : "Số điện thoại phải đủ 10 số và bắt đầu bằng số 0");
    });
  });
})();
