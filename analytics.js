/* First-party, cookieless website analytics for TribeSentry.
 *
 * Sends one pageview when a page loads and one outbound_store_click when a
 * visitor taps an App Store or Google Play link. No cookies, no localStorage,
 * no session identifiers, no IP address collection on our side. UTMs come from
 * the page's own query string and only the four campaign keys are kept.
 *
 * Invite and affiliate paths are collapsed to /join and /r before sending, so
 * codes never reach the analytics table. See GTM.md for the UTM conventions. */
(function () {
  'use strict';

  if (window.__tribeSentryAnalytics) return;
  window.__tribeSentryAnalytics = true;

  var dnt = navigator.doNotTrack || window.doNotTrack || navigator.msDoNotTrack;
  if (dnt === '1' || dnt === 'yes' || navigator.globalPrivacyControl === true) return;

  var UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content'];

  function normalizedPath() {
    var p = window.location.pathname || '/';
    try { p = decodeURIComponent(p); } catch (e) {}
    p = p.replace(/\/{2,}/g, '/');
    if (/^\/join\/[^/]+\/?$/i.test(p)) p = '/join';
    else if (/^\/r\/[^/]+\/?$/i.test(p)) p = '/r';
    if (p.length > 1) p = p.replace(/\/+$/, '');
    return p.slice(0, 200) || '/';
  }

  function utmFields() {
    var out = {};
    var params;
    try { params = new URLSearchParams(window.location.search); } catch (e) { return out; }
    UTM_KEYS.forEach(function (key) {
      var value = params.get(key);
      if (value) out[key] = value.trim().slice(0, 100);
    });
    return out;
  }

  function referrerHost() {
    if (!document.referrer) return '';
    try {
      var url = new URL(document.referrer);
      if (url.hostname === window.location.hostname) return '';
      return url.hostname.slice(0, 255);
    } catch (e) {
      return '';
    }
  }

  function basePayload(event) {
    var payload = { event: event, path: normalizedPath() };
    var ref = referrerHost();
    if (ref) payload.referrer_host = ref;
    var utm = utmFields();
    for (var key in utm) {
      if (Object.prototype.hasOwnProperty.call(utm, key)) payload[key] = utm[key];
    }
    return payload;
  }

  function send(payload) {
    var body = JSON.stringify(payload);
    // sendBeacon survives the page unloading on a store-link tap; fetch with
    // keepalive covers browsers where sendBeacon is unavailable or refuses.
    if (navigator.sendBeacon) {
      try {
        var blob = new Blob([body], { type: 'application/json' });
        if (navigator.sendBeacon('/api/track', blob)) return;
      } catch (e) {}
    }
    try {
      if (typeof fetch === 'function') {
        fetch('/api/track', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: body,
          keepalive: true
        }).catch(function () {});
      }
    } catch (e) {}
  }

  function platformOf(anchor) {
    try {
      var host = new URL(anchor.href, window.location.href).hostname.toLowerCase();
      if (host === 'apps.apple.com' || host.slice(-15) === '.apps.apple.com') return 'ios';
      if (host === 'play.google.com') return 'android';
    } catch (e) {}
    return '';
  }

  function anchorFrom(target) {
    var el = target;
    while (el && el !== document) {
      if (el.tagName && el.tagName.toLowerCase() === 'a' && el.href) return el;
      el = el.parentNode;
    }
    return null;
  }

  document.addEventListener('click', function (ev) {
    var anchor = anchorFrom(ev.target);
    if (!anchor) return;
    var platform = platformOf(anchor);
    if (!platform) return;
    var payload = basePayload('outbound_store_click');
    payload.platform = platform;
    send(payload);
  }, true);

  send(basePayload('pageview'));
})();
