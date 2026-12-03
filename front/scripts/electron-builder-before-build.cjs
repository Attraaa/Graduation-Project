// electron-builder hook (package.json build.beforeBuild), used by `moti.cmd package`.
//
// Vite bundles the screens into dist/ and main/preload into dist-electron/; vite-plugin-electron leaves only electron and
// Node built-ins external, so the packaged app needs no node_modules. electron-builder would still copy every production
// dependency (onnxruntime-web, MediaPipe, the Vite/Tailwind toolchain: about 300 MB) into app.asar and rebuild it.
// Returning false tells it node_modules are handled outside: nothing is copied or rebuilt. scripts/package-windows.ps1
// stops the build if main or preload ever imports a package at run time.
module.exports = async function beforeBuild() {
  return false
}
