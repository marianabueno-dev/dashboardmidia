/* Contador anônimo de visitas e cliques (sem cookies nem dados pessoais). */
(function () {
  function t(e) {
    try {
      var b = JSON.stringify({ e: e });
      if (navigator.sendBeacon) navigator.sendBeacon('/api/track', new Blob([b], { type: 'application/json' }));
      else fetch('/api/track', { method: 'POST', body: b, keepalive: true });
    } catch (_) {}
  }
  t('lp_view');
  document.addEventListener('click', function (ev) {
    var a = ev.target.closest('a'); if (!a) return;
    var h = a.getAttribute('href') || '';
    if (h === '/') t('lp_cta_start');
    else if (h.indexOf('chk.eduzz.com') > -1) t('lp_cta_subscribe');
  });
})();
