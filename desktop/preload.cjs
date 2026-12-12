const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('desktop', {
  mac: process.platform === 'darwin',
  save: (bytes, name) => ipcRenderer.invoke('save-report', bytes, name),
})
