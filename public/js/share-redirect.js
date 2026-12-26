(function () {
  var meta = document.querySelector('meta[name="x-share-target"]');
  var target = meta && meta.getAttribute('content');
  if (target && target.charAt(0) === '/') {
    window.location.replace(target);
  }
})();
