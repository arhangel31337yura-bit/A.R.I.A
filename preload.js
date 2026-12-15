const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("aria", {
  call: async (name, data) => {
    const r = await ipcRenderer.invoke("call", name, data);
    if (r.error) throw Error(r.error);
    return r.value;
  },
  packet: (kind, data) => ipcRenderer.send("packet", kind, data),
  listen: (fn) => ipcRenderer.on("event", (_, ...args) => fn(...args)),
});
