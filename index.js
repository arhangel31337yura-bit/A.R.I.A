const {
  app,
  BrowserWindow,
  ipcMain,
  desktopCapturer,
  safeStorage,
  globalShortcut,
  session,
} = require("electron");
const { DatabaseSync } = require("node:sqlite");
const { join } = require("node:path");
const WS = require("ws");
const { models, setup, packets } = require("./protocol");
let win,
  overlay,
  db,
  socket,
  provider,
  ready = false;
function emit(...args) {
  if (win && !win.isDestroyed()) win.webContents.send("event", ...args);
}
function get(id) {
  return db.prepare("SELECT value FROM store WHERE id=?").get(id)?.value;
}
function put(id, value) {
  db.prepare("INSERT OR REPLACE INTO store VALUES (?,?)").run(id, value);
}
function key(p) {
  if (!Object.hasOwn(models, p)) throw Error("Провайдер");
  const data = get("key-" + p);
  if (!data) throw Error("Введите ключ в настройках");
  return safeStorage.decryptString(Buffer.from(data, "base64"));
}
function stop() {
  const previous = socket;
  socket = null;
  ready = false;
  if (previous) previous.terminate();
}
function connect(config) {
  stop();
  provider = config.provider;
  const token = key(provider);
  if (!/^[a-zA-Z0-9._-]+$/.test(config.model)) throw Error("Проверьте модель");
  const google = provider === "google";
  const url = google
    ? "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent"
    : "wss://api.openai.com/v1/realtime?model=" + config.model;
  const ws = (socket = new WS(url, {
    headers: google
      ? { "x-goog-api-key": token }
      : { Authorization: "Bearer " + token },
    handshakeTimeout: 12000,
  }));
  const timeout = setTimeout(() => {
    if (socket === ws && !ready) ws.terminate();
  }, 20000);
  ws.on("open", () => {
    if (socket === ws) ws.send(JSON.stringify(setup(config)));
  });
  ws.on("error", () => {});
  ws.on("close", (code) => {
    clearTimeout(timeout);
    if (socket === ws) {
      socket = null;
      ready = false;
      emit("lost", code);
    }
  });
  ws.on("message", (raw) => {
    if (socket !== ws) return;
    let e;
    try {
      e = JSON.parse(raw);
    } catch {
      return;
    }
    if (e.error) {
      stop();
      emit("fault", "API отклонил запрос. Проверьте модель, ключ и квоту.");
      return;
    }
    if (e.setupComplete || e.type === "session.updated") {
      ready = true;
      emit("ready");
    }
    const s = e.serverContent;
    if (s?.interrupted || e.type === "input_audio_buffer.speech_started")
      emit("interrupt");
    for (const part of s?.modelTurn?.parts || [])
      if (part.inlineData) emit("audio", part.inlineData.data);
    if (e.type === "response.output_audio.delta") emit("audio", e.delta);
    const caption =
      s?.outputTranscription?.text ||
      (e.type === "response.output_audio_transcript.delta" && e.delta);
    if (caption) emit("caption", caption);
    if (s?.turnComplete || e.type === "response.done") emit("done");
  });
}
function bind(keys) {
  globalShortcut.unregisterAll();
  const failed = [];
  for (const [action, combo] of Object.entries(keys)) {
    try {
      if (globalShortcut.register(combo, () => emit("action", action)))
        continue;
    } catch {}
    failed.push(combo);
  }
  return failed;
}
const actions = {
  load: () => ({
    state: JSON.parse(get("state") || "null"),
    models,
    saved: Object.keys(models).filter((p) => get("key-" + p)),
  }),
  save: (data) => put("state", JSON.stringify(data)),
  secret: ({ p, value }) => {
    if (
      !Object.hasOwn(models, p) ||
      !safeStorage.isEncryptionAvailable() ||
      (process.platform === "linux" &&
        safeStorage.getSelectedStorageBackend() === "basic_text")
    )
      throw Error("Защищённое хранилище недоступно");
    if (
      (value.startsWith("AIza") && p !== "google") ||
      (value.startsWith("sk-") && p !== "openai")
    )
      throw Error("Проверьте провайдера");
    put(
      "key-" + p,
      value ? safeStorage.encryptString(value).toString("base64") : "",
    );
  },
  check: async ({ provider: p, model }) => {
    const token = key(p),
      google = p === "google";
    const response = await fetch(
      (google
        ? "https://generativelanguage.googleapis.com/v1beta/models/"
        : "https://api.openai.com/v1/models/") + encodeURIComponent(model),
      {
        headers: google
          ? { "x-goog-api-key": token }
          : { Authorization: "Bearer " + token },
        redirect: "error",
        signal: AbortSignal.timeout(10000),
      },
    );
    return response.status;
  },
  sources: async () =>
    (
      await desktopCapturer.getSources({
        types: ["window", "screen"],
        thumbnailSize: { width: 0, height: 0 },
      })
    ).map(({ id, name }) => ({ id, name })),
  connect,
  stop,
  bind,
  overlay: () => {
    if (overlay) {
      overlay.close();
      return;
    }
    overlay = new BrowserWindow({
      width: 480,
      height: 112,
      frame: false,
      alwaysOnTop: true,
      focusable: false,
      webPreferences: { preload: join(__dirname, "overlay.js") },
      opacity: 0.93,
    });
    overlay.setIgnoreMouseEvents(true);
    overlay.on("closed", () => (overlay = null));
    overlay.loadFile("overlay.html");
  },
  subtitle: (text) => {
    if (overlay) overlay.webContents.send("subtitle", text.slice(-180));
  },
};
ipcMain.handle("call", async (e, name, data) => {
  if (e.sender !== win.webContents || !Object.hasOwn(actions, name)) return;
  try {
    return { value: await actions[name](data) };
  } catch (err) {
    return { error: err.message.replace(/AIza[\w-]+|sk-[\w-]+/g, "***") };
  }
});
ipcMain.on("packet", (e, kind, data) => {
  if (
    e.sender !== win.webContents ||
    !ready ||
    socket?.readyState !== WS.OPEN ||
    socket.bufferedAmount > 2000000
  )
    return;
  for (const packet of packets(provider, kind, data))
    socket.send(JSON.stringify(packet));
});
app.whenReady().then(() => {
  db = new DatabaseSync(join(app.getPath("userData"), "aria.db"));
  db.exec("CREATE TABLE IF NOT EXISTS store(id TEXT PRIMARY KEY,value TEXT)");
  session.defaultSession.setPermissionRequestHandler((wc, p, cb) =>
    cb(wc === win.webContents && p === "media"),
  );
  win = new BrowserWindow({
    width: 1050,
    height: 860,
    minWidth: 750,
    minHeight: 690,
    autoHideMenuBar: true,
    backgroundColor: "#0a1019",
    webPreferences: {
      preload: join(__dirname, "preload.js"),
      backgroundThrottling: false,
    },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.webContents.on("render-process-gone", () => app.quit());
  win.on("closed", () => app.quit());
  win.loadFile("index.html");
});
app.on("before-quit", () => {
  stop();
  globalShortcut.unregisterAll();
  db?.close();
});
