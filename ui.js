const $ = (id) => document.getElementById(id),
  call = aria.call;
const notice = (t) => ($("notice").textContent = t);
window.onunhandledrejection = (e) => notice(e.reason.message);
const sections = [...document.querySelectorAll("section")];
function show(i) {
  sections.forEach((s, j) => {
    s.hidden = i !== j;
    $("nav").children[j].classList.toggle("on", i === j);
  });
  if (i === 1) refresh();
}
const project = () => ({
  Название: "Новый проект",
  Описание: "",
  Профиль: "Minecraft Forge · HBM",
  Создан: new Date().toLocaleDateString(),
  Статус: "В работе",
  "Готовность (%)": 0,
  Задачи: "",
  Заметки: "",
  Координаты: "",
  Решения: "",
  "Следующая сессия": "",
});
let state,
  saved,
  online = false,
  active = false,
  privacy = false,
  retry = 0,
  config,
  sessionCost = 0;
const ids = [
  "provider",
  "model",
  "voice",
  "instructions",
  "memory",
  "knowledge",
  "fps",
  "volume",
  "gain",
  "limit",
  "minute",
  "frame",
  "request",
];
const keys = {
  mic: "M",
  screen: "V",
  question: "A",
  snap: "S",
  overlay: "O",
  private: "P",
  stop: "X",
};
function save() {
  for (const id of ids) state[id] = $(id).value;
  return call("save", state);
}
function fields(parent, data, fn) {
  $(parent).replaceChildren();
  for (const [name, value] of Object.entries(data)) {
    const label = document.createElement("label");
    label.textContent = name;
    const el = document.createElement(
      typeof value === "string" && parent === "fields" && name !== "Название"
        ? "textarea"
        : "input",
    );
    el.value = value;
    if (typeof value === "number") {
      el.type = "number";
      el.min = 0;
      el.max = 100;
    }
    el.oninput = () => fn(name, el.value);
    label.append(el);
    $(parent).append(label);
  }
}
function projects() {
  $("projects").replaceChildren(
    ...state.projects.map((p, i) => new Option(p.Название, i)),
  );
  $("projects").value = state.index;
  const p = state.projects[state.index];
  fields("fields", p, (k, v) => {
    p[k] = k === "Готовность (%)" ? Math.max(0, Math.min(100, +v)) : v;
    $("projects").selectedOptions[0].text = p.Название;
    save();
  });
  save();
}
function keyHint() {
  $("key").value = "";
  $("key").placeholder = saved.includes($("provider").value)
    ? "Ключ сохранён"
    : "API-ключ";
}
async function init() {
  const data = await call("load");
  saved = data.saved;
  state = data.state || {
    projects: [project()],
    index: 0,
    usage: {},
    keys: Object.fromEntries(
      Object.entries(keys).map(([k, v]) => [k, "Ctrl+Alt+" + v]),
    ),
    model: models.google,
  };
  sections.forEach((s, i) => {
    const b = document.createElement("button");
    b.textContent =
      ["⌘", "▣", "◉", "▤", "◇", "▥", "⚙"][i] + "　" + s.dataset.name;
    b.onclick = () => show(i);
    $("nav").append(b);
  });
  for (const [id, title] of Object.entries({
    limit: "Дневной лимит",
    minute: "За минуту",
    frame: "За кадр",
    request: "За текстовый запрос",
  })) {
    const l = document.createElement("label");
    l.textContent = title;
    const input = document.createElement("input");
    Object.assign(input, { id, type: "number", min: 0, step: "any", value: 0 });
    l.append(input);
    $("rates").append(l);
  }
  for (const id of ids) {
    if (state[id] != null) $(id).value = state[id];
    $(id).onchange = save;
  }
  $("provider").onchange = () => {
    halt();
    keyHint();
    $("model").value = models[$("provider").value];
    $("voice").value = "";
    save();
  };
  $("projects").onchange = () => {
    state.index = +$("projects").value;
    projects();
  };
  $("new").onclick = () => {
    state.index = state.projects.push(project()) - 1;
    projects();
  };
  $("delete").onclick = () => {
    if (confirm("Удалить проект?")) {
      state.projects.splice(state.index, 1);
      if (!state.projects.length) state.projects.push(project());
      state.index = 0;
      projects();
    }
  };
  $("clear").onclick = () => {
    $("memory").value = "";
    save();
  };
  fields("keys", state.keys, (k, v) => (state.keys[k] = v));
  $("bind").onclick = async () => {
    const failed = await call("bind", state.keys);
    notice(failed.length ? "Конфликт клавиш: " + failed.join(", ") : "");
    save();
  };
  $("bind").click();
  keyHint();
  projects();
  show(saved.length ? 0 : 6);
  devices();
  draw();
  budget();
}
$("store").onclick = async () => {
  const p = $("provider").value,
    value = $("key").value.trim();
  if (!value) return notice("Введите ключ");
  halt();
  await call("secret", { p, value });
  saved.push(p);
  keyHint();
  notice("Ключ сохранён");
};
$("forget").onclick = async () => {
  halt();
  const p = $("provider").value;
  await call("secret", { p, value: "" });
  saved = saved.filter((x) => x !== p);
  keyHint();
  notice("Ключ удалён");
};
$("check").onclick = async () => {
  if (privacy) return;
  const code = await call("check", {
    provider: $("provider").value,
    model: $("model").value,
  });
  notice(code === 200 ? "Модель доступна в каталоге" : "Ошибка HTTP " + code);
};
function budget(kind, n = 0) {
  const day = new Date().toLocaleDateString("sv-SE");
  const u = (state.usage[day] ??= { cost: 0, minute: 0, frame: 0, request: 0 });
  const limit = +state.limit;
  const amount = kind ? Math.max(0, +state[kind]) * n : 0;
  if (
    limit > 0 &&
    (![state.minute, state.frame, state.request].every((v) => +v > 0) ||
      u.cost + amount > limit ||
      u.cost >= limit)
  ) {
    if (active) halt();
    notice("Лимит расходов или не указаны все три ставки");
    return false;
  }
  if (kind) {
    u[kind] += n;
    u.cost += amount;
    sessionCost += amount;
    save();
  }
  const month = Object.entries(state.usage).reduce(
    (a, [d, b]) => a + (d.slice(0, 7) === day.slice(0, 7) ? b.cost : 0),
    0,
  );
  $("cost").textContent = "Сеанс ≈ $" + sessionCost.toFixed(4);
  $("usage").textContent =
    "Сегодня ≈ $" +
    u.cost.toFixed(4) +
    " · месяц ≈ $" +
    month.toFixed(4) +
    " · минут " +
    u.minute.toFixed(2) +
    " · кадров " +
    u.frame +
    " · сообщений " +
    u.request;
  if (limit > 0 && u.cost >= 0.8 * limit)
    notice("Использовано не менее 80% бюджета");
  return true;
}
setInterval(() => {
  if (online) budget("minute", 1 / 60);
}, 1000);
let stream,
  epoch = 0,
  last,
  frameTimer;
const video = document.querySelector("video");
async function refresh() {
  const before = $("sources").value;
  const list = await call("sources");
  $("sources").replaceChildren(
    new Option("Выберите источник", ""),
    ...list.map((s) => new Option(s.name, s.id)),
  );
  $("sources").value = before;
}
$("refresh").onclick = refresh;
function release() {
  epoch++;
  clearInterval(frameTimer);
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  video.srcObject = null;
  last = null;
  $("source").textContent = "ПРЕДПРОСМОТР";
  $("size").textContent = "";
  $("empty").hidden = false;
  $("indicator").textContent = "Захват выключен";
  $("screen").classList.remove("on");
  $("capture").textContent = "Включить захват";
}
$("screen").onclick = () => (stream ? release() : show(1));
$("capture").onclick = async () => {
  if (stream) return release();
  if (privacy) return notice("Отключите приватность");
  const id = $("sources").value;
  if (!id) return notice("Выберите окно");
  const version = ++epoch;
  const result = await navigator.mediaDevices.getUserMedia({
    video: {
      mandatory: {
        chromeMediaSource: "desktop",
        chromeMediaSourceId: id,
        maxFrameRate: +$("fps").value,
      },
    },
  });
  if (version !== epoch) return result.getTracks().forEach((t) => t.stop());
  stream = result;
  video.srcObject = result;
  result.getVideoTracks()[0].onended = () => {
    release();
    notice("Источник потерян");
  };
  $("indicator").textContent = "● Захват активен";
  $("screen").classList.add("on");
  $("capture").textContent = "Остановить захват";
  $("empty").hidden = true;
  $("source").textContent = "LIVE · " + $("sources").selectedOptions[0].text;
  show(0);
  await video.play();
  if (version !== epoch) return;
  $("size").textContent = video.videoWidth + " × " + video.videoHeight;
  if ($("fps").value !== "4")
    frameTimer = setInterval(
      () => sendFrame(false),
      $("fps").value === "24" ? 1000 : 3000,
    );
};
const sample = document.createElement("canvas"),
  image = document.createElement("canvas");
sample.width = 32;
sample.height = 18;
function sendFrame(force) {
  if (!online || privacy || !stream || video.readyState < 2) return false;
  const ctx = sample.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(video, 0, 0, 32, 18);
  const pixels = ctx.getImageData(0, 0, 32, 18).data;
  if (!pixels.some((v, i) => i % 4 !== 3 && v > 12)) {
    notice("Чёрный кадр пропущен");
    return false;
  }
  if (!force && !changed(pixels, last)) return false;
  last = pixels;
  image.width = force ? video.videoWidth : Math.min(video.videoWidth, 960);
  image.height = Math.round(
    (video.videoHeight * image.width) / video.videoWidth,
  );
  image.getContext("2d").drawImage(video, 0, 0, image.width, image.height);
  if (!budget("frame", 1)) return false;
  aria.packet(
    "video",
    image.toDataURL("image/jpeg", force ? 0.9 : 0.65).split(",")[1],
  );
  return true;
}
$("snap").onclick = () =>
  notice(
    sendFrame(true)
      ? "Кадр передан клиенту API"
      : "Проверьте подключение, источник и лимит",
  );
let audio,
  volume,
  record,
  mic,
  processor,
  generation = 0,
  level = 0,
  next = 0,
  talk = false,
  started = 0,
  caption = "",
  timer;
const playing = new Set();
function interrupt() {
  for (const src of playing) src.stop();
  playing.clear();
  next = 0;
}
function play(data) {
  const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
  const pcm = new Int16Array(bytes.buffer);
  const buffer = audio.createBuffer(1, pcm.length, 24000);
  buffer.copyToChannel(
    Float32Array.from(pcm, (x) => x / 32768),
    0,
  );
  const source = audio.createBufferSource();
  source.buffer = buffer;
  source.connect(volume);
  playing.add(source);
  source.onended = () => playing.delete(source);
  next = Math.max(next, audio.currentTime);
  source.start(next);
  next += buffer.duration;
}
async function devices() {
  const list = await navigator.mediaDevices.enumerateDevices();
  for (const id of ["input", "output"]) {
    const items = list.filter((d) => d.kind === "audio" + id);
    $(id).replaceChildren(
      new Option(id === "input" ? "Системный микрофон" : "Системный выход", ""),
      ...items.map(
        (d, i) => new Option(d.label || "Устройство " + (i + 1), d.deviceId),
      ),
    );
  }
}
$("devices").onclick = devices;
$("volume").oninput = () => {
  if (volume) volume.gain.value = +$("volume").value / 100;
};
function mute() {
  generation++;
  mic?.getTracks().forEach((t) => t.stop());
  mic = null;
  processor?.disconnect();
  processor = null;
  record?.close();
  record = null;
  level = 0;
  $("mic").classList.remove("on");
  $("mic").textContent = "Микрофон";
}
async function listen() {
  if (!online) return notice("Сначала подключите ИИ");
  const current = ++generation;
  const result = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
      deviceId: $("input").value ? { exact: $("input").value } : undefined,
    },
  });
  if (current !== generation)
    return result.getTracks().forEach((t) => t.stop());
  mic = result;
  mic.getTracks()[0].onended = mute;
  $("mic").classList.add("on");
  $("mic").textContent = "● Слушаю";
  const rate = config.provider === "google" ? 16000 : 24000;
  record = new AudioContext({ sampleRate: rate });
  processor = record.createScriptProcessor(2048, 1, 1);
  record.createMediaStreamSource(mic).connect(processor);
  processor.connect(record.destination);
  let silence = 0;
  processor.onaudioprocess = (e) => {
    if (!online || current !== generation) return;
    const samples = e.inputBuffer.getChannelData(0);
    const gain = +$("gain").value / 100;
    level =
      Math.sqrt(samples.reduce((s, v) => s + v * v, 0) / samples.length) * gain;
    if (level > 0.035) {
      if (performance.now() - silence > 750) {
        interrupt();
        sendFrame(true);
        started = performance.now();
      }
      silence = performance.now();
    }
    const pcm = Int16Array.from(
      samples,
      (v) => Math.min(1, Math.max(-1, v * gain)) * 32767,
    );
    if (online)
      aria.packet(
        "audio",
        btoa(String.fromCharCode(...new Uint8Array(pcm.buffer))),
      );
  };
}
$("mic").onclick = () => (mic ? mute() : listen());
$("ptt").onpointerdown = (e) => {
  if (mic) return;
  talk = true;
  $("ptt").setPointerCapture(e.pointerId);
  listen();
};
$("ptt").onlostpointercapture = () => {
  if (!talk) return;
  talk = false;
  mute();
  if (online)
    aria.packet(
      "audio",
      btoa("\0".repeat(config.provider === "google" ? 32000 : 48000)),
    );
};
function status(text) {
  $("status").textContent = "● " + text;
  $("connect").textContent = active ? "Отключить" : "Подключить ИИ";
  $("mode").textContent = privacy
    ? "Приватный режим"
    : online
      ? "На связи"
      : active
        ? "Подключение…"
        : "Ожидание";
  call("subtitle", text);
}
function halt() {
  clearTimeout(timer);
  active = online = false;
  retry = 0;
  mute();
  interrupt();
  audio?.close();
  audio = null;
  volume = null;
  call("stop");
  status(privacy ? "ПРИВАТНО" : "ОФЛАЙН");
}
async function start() {
  if (privacy) return notice("Отключите приватность");
  if (active) return halt();
  save();
  if (!saved.includes(state.provider)) {
    show(6);
    return notice("Сохраните API-ключ");
  }
  if (!budget()) return;
  sessionCost = 0;
  notice("");
  active = true;
  status("ПОДКЛЮЧЕНИЕ");
  config = {
    provider: state.provider,
    model: state.model,
    voice: state.voice,
    instructions: state.instructions,
    context: JSON.stringify([
      state.projects[state.index],
      state.memory,
      state.knowledge,
    ]),
  };
  try {
    audio = new AudioContext();
    volume = audio.createGain();
    volume.connect(audio.destination);
    $("volume").oninput();
    if ($("output").value) await audio.setSinkId($("output").value);
    if (active) await call("connect", config);
  } catch (e) {
    halt();
    notice(e.message);
  }
}
$("connect").onclick = start;
$("stop").onclick = () => {
  halt();
  release();
};
$("private").onclick = () => {
  privacy = !privacy;
  $("private").classList.toggle("on", privacy);
  $("stop").click();
  notice("");
};
$("overlay").onclick = () => call("overlay");
function log(line) {
  $("chat").textContent = ($("chat").textContent + "\n" + line + "\n").slice(
    -30000,
  );
}
document.querySelector("form").onsubmit = (e) => {
  e.preventDefault();
  if (!online) return notice("Подключите ИИ");
  const text = $("question").value.trim();
  if (!text) return;
  if (stream && !sendFrame(true)) return notice("Свежий кадр недоступен");
  if (!budget("request", 1)) return;
  started = performance.now();
  aria.packet("text", text);
  log("Вы · " + text);
  $("question").value = "";
};
aria.listen((kind, data) => {
  if (kind === "action") {
    if (data === "question") $("question").focus();
    else $(data)?.click();
    return;
  }
  if (!active) return;
  if (kind === "fault") {
    halt();
    notice(data);
    return;
  }
  if (kind === "lost") {
    online = false;
    mute();
    interrupt();
    if (++retry > 5 || [1008, 4001, 4003].includes(data)) {
      halt();
      notice("Соединение закрыто · " + data);
      return;
    }
    status("ПОВТОР " + retry);
    notice("Связь потеряна. После восстановления включите микрофон вручную.");
    timer = setTimeout(
      () =>
        call("connect", config).catch((e) => {
          halt();
          notice(e.message);
        }),
      Math.min(16000, 2000 * 2 ** retry),
    );
  }
  if (kind === "ready") {
    online = true;
    retry = 0;
    status("ONLINE");
    show(0);
  }
  if (!online) return;
  if (kind === "interrupt") {
    interrupt();
    caption = "";
  }
  if (kind === "audio") {
    if (started) {
      $("latency").textContent =
        "Отклик " + ((performance.now() - started) / 1000).toFixed(2) + " с";
      started = 0;
    }
    play(data);
  }
  if (kind === "caption") {
    caption += data;
    $("caption").textContent = caption.slice(-190);
    call("subtitle", caption);
  }
  if (kind === "done") {
    if (caption) log("A.R.I.A. · " + caption);
    caption = "";
  }
});
function draw() {
  const c = $("wave").getContext("2d");
  c.clearRect(0, 0, 600, 106);
  const a = playing.size ? 0.5 : Math.min(1, level * 10);
  for (let i = 1; i <= 4; i++) {
    c.strokeStyle = "rgba(56,224,233," + (1 - i * 0.19) + ")";
    c.beginPath();
    c.arc(300, 53, 10 + i * 9 + a * 5, 0, Math.PI * 2);
    c.stroke();
  }
  c.lineWidth = 2;
  c.strokeStyle = "#49d7e4";
  for (let i = -21; i <= 21; i++) {
    const h =
      2 +
      Math.abs(Math.cos(i * 0.76)) *
        (6 + 24 * a * Math.abs(Math.sin(i + performance.now() / 120)));
    c.beginPath();
    c.moveTo(300 + i * 6, 53 - h);
    c.lineTo(300 + i * 6, 53 + h);
    c.stroke();
  }
  setTimeout(() => requestAnimationFrame(draw), 50);
}
init();
