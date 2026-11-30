// Applies the saved theme before the SPA loads so a dark choice never flashes light.
// Loaded as an external file because the CSP forbids inline scripts.
;(function () {
  try {
    var stored = window.localStorage.getItem('keepproof-theme')
    if (stored === 'light' || stored === 'dark') {
      document.documentElement.setAttribute('data-theme', stored)
    }
  } catch {
    // Storage can be unavailable; "system" from the markup stays in place.
  }
})()
