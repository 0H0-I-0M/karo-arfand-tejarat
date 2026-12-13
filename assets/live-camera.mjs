import { faceOutline, OpticalComparison } from "./live-optics.mjs";

const app = document.querySelector("[data-camera]");
const node = name => app.querySelector("[data-" + name + "]");
const video = node("camera-video");
const canvas = node("camera-canvas");
const ctx = canvas.getContext("2d");
const start = node("camera-start");
const stop = node("camera-stop");
const status = node("camera-status");
const modes = [...app.querySelectorAll("[data-camera-mode]")];
const zoneButtons = [...app.querySelectorAll("[data-zone]")];
const device = node("uv-device");
const confirmed = node("uv-confirm");
const reference = node("uv-reference");
const overlay = node("uv-overlay");
const uvStatus = node("uv-status");
const badge = node("camera-badge");
const frameLabel = node("frame-label");
const params = new URLSearchParams(location.search);
const optics = new OpticalComparison();

const zones = [
  { title:"پیشانی", points:[54,103,67,109,10,338,297,332,284,251,282,295,285,9,55,65,52,21], hint:"بخش مشخص‌شده از خط رویش مو تا بالای ابروها را مرور کنید." },
  { title:"گونهٔ چپ", points:[340,346,280,425,411,376,352,345], hint:"بخش مشخص‌شدهٔ گونه را تا کنارهٔ صورت مرور کنید." },
  { title:"گونهٔ راست", points:[111,117,50,205,187,147,123,116], hint:"بخش مشخص‌شدهٔ گونه را تا کنارهٔ صورت مرور کنید." },
  { title:"بینی", points:[168,351,358,327,2,98,129,122], hint:"پل و طرفین بینی را مطابق دستور محصول پوشش دهید." },
  { title:"چانه", points:[201,83,18,313,421,369,377,152,148,140], hint:"چانه و امتداد خط فک را مرور کنید." }
];

let mode = "guide";
let zone = 0;
let stream = null;
let generation = 0;
let state = "idle";
let raf = 0;
let tracker = null;
let trackingPromise = null;
let trackerFailed = false;
let landmarks = null;
let lastFrame = -1;
let lastInference = -Infinity;
let inferenceGap = 77;
let requestedDevice = "";
let compare = false;
let opticalState = "";
let activeDevice = "";
let mirrored = true;

function text(element, message) {
  if (element.textContent !== message) element.textContent = message;
}
function say(message) {
  text(status, message);
  status.hidden = !message;
}
function setState(next) {
  state = next;
  app.dataset.state = next;
  badge.hidden = next !== "streaming";
  start.hidden = next === "streaming";
  start.disabled = next === "opening";
  node("frame-start").disabled = next === "opening";
  text(node("frame-start-label"), next === "opening" ? "در انتظار مجوز دوربین" : "روشن کردن دوربین");
  stop.hidden = next === "idle";
  frameLabel.hidden = next !== "streaming";
}
function hasUvInput() {
  return mode === "uv" && state === "streaming" && Boolean(device.value) && device.value === activeDevice && confirmed.checked;
}
function updateLabels() {
  const guide = mode === "guide";
  const active = hasUvInput();
  text(node("camera-kicker"), guide ? "راهنمای مصرف" : "بازتاب فرابنفش");
  text(node("camera-title"), guide ? zones[zone].title : "تصویر زندهٔ فرابنفش");
  text(node("camera-hint"), guide ? zones[zone].hint + " رنگ روی صورت راهنمای محل استفاده است." : "دوربین UV سازگار را انتخاب کنید. در نمای تغییر بازتاب، نور و تنظیمات دستگاه را ثابت نگه دارید.");
  text(frameLabel, guide ? "راهنمای صورت · بدون اندازه‌گیری" : active ? (compare ? "نمای تغییر بازتاب · بدون درصد پوشش" : "تصویر دستگاه UV انتخاب‌شده") : "پیش‌نمایش ورودی دوربین");
  for (const [index, button] of zoneButtons.entries()) button.setAttribute("aria-pressed", String(index === zone));
  reference.disabled = !active || !optics.canCapture(video, landmarks);
  overlay.disabled = !active || !optics.reference;
  overlay.setAttribute("aria-pressed", String(compare));
  node("guide-panel").hidden = !guide;
  node("uv-panel").hidden = guide;
}
function describeOptics(stateName = "") {
  const active = hasUvInput();
  const messages = {
    ready: "بنفش یعنی تصویر در آن ناحیه نسبت به مرجع تیره‌تر شده است.",
    align: "صورت را به حالت تصویر مرجع برگردانید تا نمای تغییر دوباره ظاهر شود.",
    light: "روشنایی تصویر تغییر کرده است. نور و تنظیمات دوربین را بررسی کنید.",
  };
  if (stateName) text(uvStatus, messages[stateName]);
  else if (!active) text(uvStatus, "برای استفاده از مقایسه، منبع UV را انتخاب و نوع دستگاه را تأیید کنید.");
  else if (optics.reference) text(uvStatus, "مرجع آماده است و با خاموش شدن دوربین پاک می‌شود. می‌توانید نمای تغییر بازتاب را روشن کنید.");
  else if (!optics.canCapture(video, landmarks)) text(uvStatus, "برای ثبت مرجع، صورت را روبه‌روی دوربین، نزدیک‌تر و کامل در قاب قرار دهید.");
  else text(uvStatus, "قبل از استفادهٔ ضدآفتاب، تصویر مرجع را ثبت کنید.");
}
function resetOptics() {
  optics.clear();
  compare = false;
  opticalState = "";
  describeOptics();
  updateLabels();
}

async function listCameras() {
  if (!navigator.mediaDevices?.enumerateDevices) return;
  let inputs;
  try {
    inputs = (await navigator.mediaDevices.enumerateDevices()).filter(input => input.kind === "videoinput" && input.deviceId);
  } catch {
    return;
  }
  const keep = device.value;
  device.replaceChildren(new Option("انتخاب دوربین", ""));
  for (const [index, input] of inputs.entries()) {
    device.add(new Option(input.label || "دوربین " + new Intl.NumberFormat("fa").format(index + 1), input.deviceId));
  }
  if (inputs.some(input => input.deviceId === keep)) device.value = keep;
  updateLabels();
}

function loadTracker() {
  if (trackingPromise) return trackingPromise;
  const vendor = new URL("./vendor/vision/", import.meta.url);
  trackingPromise = import(new URL("vision_bundle.mjs", vendor)).then(async ({ FaceLandmarker, FilesetResolver }) => {
    const fileset = await FilesetResolver.forVisionTasks(new URL("wasm", vendor).href);
    tracker = await FaceLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: new URL("face_landmarker.task", vendor).href, delegate: "CPU" },
      runningMode: "VIDEO",
      numFaces: 1,
      minFaceDetectionConfidence: .55,
      minFacePresenceConfidence: .55,
      minTrackingConfidence: .55,
    });
    return tracker;
  }).catch(error => {
    trackingPromise = null;
    throw error;
  });
  return trackingPromise;
}
function cameraError(error) {
  const messages = {
    NotAllowedError: "مجوز دوربین داده نشد یا مرورگر برای شروع به لمس دکمه نیاز دارد. مجوز را بررسی کنید و دوباره «روشن کردن دوربین» را بزنید.",
    NotFoundError: "مرورگر دوربینی پیدا نکرد. دوربین متصل را بررسی کنید.",
    NotReadableError: "دوربین در دسترس نیست یا برنامهٔ دیگری از آن استفاده می‌کند.",
    OverconstrainedError: "دوربین انتخاب‌شده در دسترس نیست. منبع دیگری را انتخاب کنید.",
    AbortError: "فعال‌کردن دوربین قطع شد. دوباره تلاش کنید."
  };
  return messages[error?.name] || "دوربین باز نشد. صفحه را در مرورگر اصلی دستگاه باز کنید و دوباره تلاش کنید.";
}
function endSession(message = "") {
  generation++;
  cancelAnimationFrame(raf);
  const oldStream = stream;
  stream = null;
  if (oldStream) for (const track of oldStream.getTracks()) track.stop();
  video.pause();
  video.srcObject = null;
  landmarks = null;
  lastFrame = -1;
  lastInference = -Infinity;
  inferenceGap = 77;
  activeDevice = "";
  requestedDevice = "";
  confirmed.checked = false;
  delete app.dataset.tracking;
  delete app.dataset.optical;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  setState("idle");
  resetOptics();
  say(message);
}
async function startSession() {
  if (state !== "idle") return;
  if (!isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    say("این مرورگر دسترسی دوربین را در این صفحه ارائه نمی‌دهد. سایت را با نشانی HTTPS در مرورگر اصلی دستگاه باز کنید.");
    return;
  }

  const id = ++generation;
  requestedDevice = mode === "uv" ? device.value : "";
  const constraints = requestedDevice ? { deviceId: { exact: requestedDevice } } : { facingMode: { ideal: mode === "guide" ? "user" : "environment" } };
  setState("opening");
  say("در انتظار مجوز دوربین…");
  try {
    const incoming = await navigator.mediaDevices.getUserMedia({ audio: false, video: { ...constraints, width: { ideal: 720 }, height: { ideal: 960 } } });
    if (id !== generation || document.hidden) {
      for (const track of incoming.getTracks()) track.stop();
      if (id === generation) endSession();
      return;
    }
    stream = incoming;
    const track = incoming.getVideoTracks()[0];
    const settings = track.getSettings();
    activeDevice = settings.deviceId || requestedDevice;
    mirrored = mode === "guide" && settings.facingMode !== "environment";
    video.classList.toggle("mirrored", mirrored);
    video.srcObject = incoming;
    await video.play();
    if (id !== generation) return;
    track.addEventListener("ended", () => { if (id === generation) endSession("ارتباط با دوربین قطع شد."); }, { once: true });
    setState("streaming");
    say(tracker ? "" : "در حال آماده‌سازی دنبال‌کردن چهره…");
    trackerFailed = false;
    updateLabels();
    void listCameras();
    raf = requestAnimationFrame(draw);
    void loadTracker().then(() => {
      if (id === generation) say("صورت را روبه‌روی دوربین بگیرید.");
    }).catch(() => {
      if (id !== generation) return;
      trackerFailed = true;
      say("تصویر زنده برقرار است. راهنمای صورت بارگیری نشد. برای تلاش دوباره دوربین را خاموش و روشن کنید.");
    });
  } catch (error) {
    if (id === generation) endSession(cameraError(error));
  }
}

function frameCoordinates() {
  const ratio = Math.min(devicePixelRatio || 1, 2);
  const w = Math.round(canvas.clientWidth * ratio);
  const h = Math.round(canvas.clientHeight * ratio);
  if (w !== canvas.width || h !== canvas.height) {
    canvas.width = w;
    canvas.height = h;
  }
  const scale = Math.max(w / video.videoWidth, h / video.videoHeight);
  const vw = video.videoWidth * scale;
  const vh = video.videoHeight * scale;
  const x = (w - vw) / 2;
  const y = (h - vh) / 2;
  return { w, h, vw, vh, x, y, point: l => ({ x: x + (mirrored ? 1 - l.x : l.x)*vw, y: y + l.y*vh }) };
}
function outline(coords, shape) {
  const points = shape.map(index => coords.point(landmarks[index]));
  const midpoint = (a,b) => [(a.x+b.x)/2,(a.y+b.y)/2];
  ctx.beginPath();
  ctx.moveTo(...midpoint(points.at(-1), points[0]));
  for (const [index, p] of points.entries()) {
    const next = points[(index + 1) % points.length];
    ctx.quadraticCurveTo(p.x, p.y, ...midpoint(p, next));
  }
  ctx.closePath();
}
function drawGuide(coords) {
  outline(coords, faceOutline);
  ctx.strokeStyle = "#fff1dfb0";
  ctx.lineWidth = Math.max(1.2, coords.w / 420);
  ctx.setLineDash([6, 8]);
  ctx.stroke();
  ctx.setLineDash([]);
  outline(coords, zones[zone].points);
  ctx.fillStyle = "#f4a98783";
  ctx.strokeStyle = "#ffddc3";
  ctx.lineWidth = Math.max(2, coords.w / 280);
  ctx.fill();
  ctx.stroke();
}
function scanFrame(now) {
  if (!tracker || trackerFailed || now - lastInference < inferenceGap || video.currentTime === lastFrame) return;
  lastFrame = video.currentTime;
  lastInference = now;
  const began = performance.now();
  try {
    landmarks = tracker.detectForVideo(video, now).faceLandmarks[0] || null;
  } catch {
    trackerFailed = true;
    trackingPromise = null;
    tracker?.close();
    tracker = null;
    landmarks = null;
    resetOptics();
    say("راه‌اندازی راهنمای صورت کامل نشد. تصویر زنده در دسترس است.");
    return;
  }
  inferenceGap = Math.max(77, (performance.now() - began) * 2.4);
  app.dataset.tracking = landmarks ? "yes" : "no";
  if (mode === "guide") say(landmarks ? "" : "صورت را در قاب و روبه‌روی دوربین قرار دهید.");
  else say(landmarks ? "" : "تصویر زنده برقرار است. برای گرفتن مرجع، صورت باید در قاب قابل تشخیص باشد.");
  if (mode === "uv" && hasUvInput() && compare) {
    opticalState = landmarks ? optics.compare(video, landmarks) : "align";
    app.dataset.optical = opticalState;
    describeOptics(opticalState);
  } else if (mode === "uv") describeOptics();
  updateLabels();
}
function draw(now) {
  if (state !== "streaming") return;
  if (video.readyState >= 2 && video.videoWidth && video.videoHeight) {
    scanFrame(now);
    const coords = frameCoordinates();
    ctx.clearRect(0, 0, coords.w, coords.h);
    if (landmarks && mode === "guide") drawGuide(coords);
    if (hasUvInput() && compare && opticalState === "ready") {
      ctx.drawImage(optics.layer, coords.x, coords.y, coords.vw, coords.vh);
    }
  }
  raf = requestAnimationFrame(draw);
}

function showZone(index) {
  zone = index;
  updateLabels();
}
function goToCamera() {
  const url = new URL(location.href);
  url.hash = "live";
  history.replaceState(null, "", url);
  app.scrollIntoView({ block: "start" });
}
start.addEventListener("click", startSession);
node("frame-start").addEventListener("click", startSession);
stop.addEventListener("click", () => endSession("دوربین خاموش شد."));
document.querySelector("[data-start-link]").addEventListener("click", event => {
  event.preventDefault();
  goToCamera();
  void startSession();
});
for (const modeButton of modes) {
  modeButton.addEventListener("click", () => {
    if (modeButton.dataset.cameraMode === mode) return;
    mode = modeButton.dataset.cameraMode;
    endSession();
    app.dataset.mode = mode;
    for (const button of modes) button.setAttribute("aria-pressed", String(button === modeButton));
    if (mode === "uv") void listCameras();
  });
}
for (const [index, button] of zoneButtons.entries()) button.addEventListener("click", () => showZone(index));
node("next-zone").addEventListener("click", () => showZone((zone + 1) % zones.length));
device.addEventListener("change", () => {
  const wasActive = state === "streaming";
  endSession();
  if (wasActive && device.value) void startSession();
});
confirmed.addEventListener("change", resetOptics);
reference.addEventListener("click", () => {
  if (!hasUvInput() || !landmarks || !optics.capture(video, landmarks)) return;
  compare = false;
  opticalState = "";
  delete app.dataset.optical;
  describeOptics();
  updateLabels();
});
overlay.addEventListener("click", () => {
  if (overlay.disabled) return;
  compare = !compare;
  if (!compare) delete app.dataset.optical;
  describeOptics();
  updateLabels();
});
navigator.mediaDevices?.addEventListener("devicechange", () => { if (mode === "uv") void listCameras(); });
document.addEventListener("visibilitychange", () => {
  if (document.hidden && state === "streaming") endSession("دوربین پس از خروج از صفحه خاموش شد.");
});
window.addEventListener("pagehide", () => endSession());

const validProduct = [...document.querySelectorAll("[data-qr-model] option")].some(option => option.value === params.get("product"));
const cameraArrival = (!location.hash && (validProduct || params.get("view") === "live")) || location.hash === "#live" || (location.hash === "#compare" && validProduct);
if (cameraArrival) {
  if (!location.hash || location.hash === "#compare") document.documentElement.classList.add("camera-arrival");
  requestAnimationFrame(() => app.scrollIntoView({ block: "start", behavior: "instant" }));
  void startSession();
}
