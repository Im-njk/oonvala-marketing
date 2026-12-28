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
  // PostHog product analytics + session replay. Live site only; on test add ?ph=1 to try it.
  // The project token below is a public key (it is meant to be in page code). Never the owner dashboard.
  var PH_KEY = "phc_ACm7g5Vjb58yHU7bPQkEVnvEQp792RZoYL4637KAzDhx";
  var phOn = (name === "prod" || /[?&]ph=1/.test(location.search)) && !/^\/dashboard\//.test(location.pathname) &&
             !/^dashboard\./.test(h);
  window.oonvaleTrack = function (event, props) {
    if (!phOn || !window.posthog || !window.posthog.capture) return;
    try { window.posthog.capture(event, props || {}); } catch (e) { /* never break the page */ }
  };
  if (phOn) {
    !function(t,e){var o,n,p,r;e.__SV||(window.posthog=e,e._i=[],e.init=function(i,s,a){function g(t,e){var o=e.split(".");2==o.length&&(t=t[o[0]],e=o[1]),t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}}(p=t.createElement("script")).type="text/javascript",p.crossOrigin="anonymous",p.async=!0,p.src=s.api_host.replace(".i.posthog.com","-assets.i.posthog.com")+"/static/array.js",(r=t.getElementsByTagName("script")[0]).parentNode.insertBefore(p,r);var u=e;for(void 0!==a?u=e[a]=[]:a="posthog",u.people=u.people||[],u.toString=function(t){var e="posthog";return"posthog"!==a&&(e+="."+a),t||(e+=" (stub)"),e},u.people.toString=function(){return u.toString(1)+".people (stub)"},o="init capture register register_once unregister identify alias reset opt_out_capturing opt_in_capturing has_opted_out_capturing get_distinct_id getFeatureFlag isFeatureEnabled onFeatureFlags reloadFeatureFlags startSessionRecording stopSessionRecording".split(" "),n=0;n<o.length;n++)g(u,o[n]);e._i.push([i,s,a])},e.__SV=1)}(document,window.posthog||[]);
    // Pages that show a customer's own name, address or order details are replayed with all text masked.
    var privatePage = /^\/(track|claim|bag)\//.test(location.pathname);
    window.posthog.init(PH_KEY, {
      api_host: "https://us.i.posthog.com",
      person_profiles: "always",            // a profile per visitor, keyed by a random id; we never send names or contacts
      capture_pageview: "history_change",
      session_recording: {
        maskAllInputs: true,
        maskTextSelector: privatePage ? "*" : "[data-private]"
      }
    });
    window.posthog.register({ site: name });
  }

  if (name === "test" && !/^\/dashboard\//.test(location.pathname)) {
    document.addEventListener("DOMContentLoaded", function () {
      var b = document.createElement("div");
      b.textContent = "TEST SITE · test payments only · no real orders";
      b.setAttribute("style", "position:fixed;left:0;right:0;bottom:0;z-index:9999;background:#E8B400;color:#1A1A1A;" +
        "font:500 13px/1.2 system-ui,sans-serif;text-align:center;padding:8px;letter-spacing:.02em");
      document.body.appendChild(b);
      document.body.classList.add("test-site");
    });
  }
})();
