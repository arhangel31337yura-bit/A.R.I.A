require("electron").ipcRenderer.on(
  "subtitle",
  (_, text) => (document.querySelector("div").textContent = text),
);
