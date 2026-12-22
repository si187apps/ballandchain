// House ads: show the visitor's own store first. iPhone/iPad = App Store, Android = Google Play, desktop = both.
(function () {
  // Seasonal cards carry data-until and drop out by themselves once that time passes.
  document.querySelectorAll('.hs-row [data-until]').forEach(function (li) { if (Date.now() >= Date.parse(li.dataset.until)) li.remove(); });
  var ua = navigator.userAgent || '', p = navigator.platform || '';
  var side = /iPhone|iPad|iPod/.test(ua) || (p === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1) ? 'ios' : /Android/i.test(ua) ? 'android' : 'desktop';
  if (side === 'desktop') return;
  document.querySelectorAll('[data-hs]').forEach(function (a) { if (a.dataset.hs !== side) a.remove(); });
})();
