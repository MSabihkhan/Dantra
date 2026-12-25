// Runs before the page is drawn, so a dark screen never flashes white. The switch is in src/lib/theme.ts.
(function () {
  var device = window.matchMedia('(prefers-color-scheme: dark)')
  function apply() {
    var choice = null
    try {
      choice = localStorage.getItem('dental.theme')
    } catch {
      // Storage is blocked: stay light.
    }
    var dark = choice === 'dark' || (choice === 'device' && device.matches)
    document.documentElement.classList.toggle('dark', dark)
    document.querySelector('meta[name="theme-color"]').content = dark ? '#10131f' : '#fafbf7'
    window.dispatchEvent(new Event('dental-theme'))
  }
  apply()
  device.addEventListener('change', apply)
  window.addEventListener('storage', apply)
  window.applyTheme = apply
})()
