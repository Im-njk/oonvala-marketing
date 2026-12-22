/* Which backend this copy of the site talks to.
   oonvale.in, dashboard.oonvale.in → prod  (live Razorpay, live Qikink)
   test.oonvale.in       → test  (Razorpay test mode, Qikink sandbox)
   localhost / 127.0.0.1 → test */
(function () {
  var BACKENDS = {
    prod: "https://script.google.com/macros/s/AKfycby4xE3SVf3R2bwMXBhmrq_06sBjystb1hC3DxqSJK8J8KfzIjZyJtuhZH5aTt4Unw0/exec",
    test: "https://script.google.com/macros/s/AKfycby2RsFZkEiOAYiUxpjIQRFl9XfmeTq7EW3MerebLbnHUmjAioOLr86g_1z8bSvbC5wMsg/exec"
  };
  var h = location.hostname;
  var name = (h === "oonvale.in" || h === "www.oonvale.in" || h === "dashboard.oonvale.in") ? "prod" : "test";
  window.OONVALE_ENV = { name: name, api: BACKENDS[name] };

  // Meta pixel. Live site only, so test-site clicks never reach the ads data. On test, add ?pixel=1 to try it.
  var PIXEL_ID = "1611267244368233";
  var pixelOn = name === "prod" || /[?&]pixel=1/.test(location.search);
  window.oonvalePixel = function (event, params, eventId) {
    if (!pixelOn || !window.fbq) return;
    try { window.fbq("track", event, params || {}, eventId ? { eventID: eventId } : undefined); } catch (e) { /* never break the page */ }
  };
  if (pixelOn && !/^\/dashboard\//.test(location.pathname)) {
    !function (f, b, e, v, n, t, s) { if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
      if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = "2.0"; n.queue = []; t = b.createElement(e); t.async = !0; t.src = v;
      s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s); }(window, document, "script", "https://connect.facebook.net/en_US/fbevents.js");
    window.fbq("init", PIXEL_ID);
    window.fbq("track", "PageView");
  }
  if (name === "test" && !/^\/dashboard\//.test(location.pathname)) {
    document.addEventListener("DOMContentLoaded", function () {
      var b = document.createElement("div");
      b.textContent = "TEST SITE · test payments only · no real orders";
      b.setAttribute("style", "position:fixed;left:0;right:0;bottom:0;z-index:9999;background:#E8B400;color:#1A1A1A;" +
        "font:500 13px/1.2 system-ui,sans-serif;text-align:center;padding:8px;letter-spacing:.02em");
      document.body.appendChild(b);
    });
  }
})();
