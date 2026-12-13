// Bridge for the dashboard when it runs inside the desktop app (window.trueemitDesktop).
const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('trueemitDesktop', {
  /** Prints a full HTML document; silent goes straight to the default printer. */
  print: (html, silent) => ipcRenderer.invoke('trueemit:print', { html: String(html), silent: !!silent }),
})
