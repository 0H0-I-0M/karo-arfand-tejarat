const app = document.querySelector("[data-camera]");
const node = name => app.querySelector("[data-" + name + "]");
const frame = node("frame");
const video = node("camera-video");
const before = node("reference");
const start = node("camera-start");
const stop = node("camera-stop");
const status = node("camera-status");
const source = node("video-source");
const capture = node("capture");
const comparison = node("compare-view");
const clear = node("clear-reference");
const split = node("split");
const media = navigator.mediaDevices;
let stream = null;
let generation = 0;
let state = "idle";
let savedFrame = false;
let comparing = false;

function say(message) {
  status.textContent = message;
  status.hidden = !message;
}
function render() {
  const opening = state === "opening";
  const running = state === "streaming";
  app.dataset.state = state;
  node("camera-badge").hidden = !running;
  node("reference-controls").hidden = !running;
  start.hidden = running;
  start.disabled = opening;
  stop.hidden = state === "idle";
  node("frame-start").disabled = opening;
  node("frame-start-label").textContent = opening ? "در انتظار مجوز دوربین" : "روشن کردن دوربین";
  capture.disabled = !running || video.readyState < 2;
  comparison.disabled = !savedFrame;
  comparison.setAttribute("aria-pressed", String(comparing));
  clear.hidden = !savedFrame;
  before.hidden = !comparing;
  node("divider").hidden = !comparing;
  node("before-label").hidden = !comparing;
  node("split-label").hidden = !comparing;
  frame.style.setProperty("--camera-split", split.value + "%");
}

async function listCameras() {
  if (!media?.enumerateDevices) return;
  const id = generation;
  let inputs;
  try {
    inputs = (await media.enumerateDevices()).filter(input => input.kind === "videoinput" && input.deviceId);
  } catch {
    return;
  }
  if (id !== generation) return;

  const keep = source.value;
  source.replaceChildren(new Option("دوربین پیش‌فرض", ""));
  const digits = new Intl.NumberFormat("fa");
  for (const [index, input] of inputs.entries()) {
    source.add(new Option(input.label || "دوربین " + digits.format(index + 1), input.deviceId));
  }
  if (inputs.some(input => input.deviceId === keep)) source.value = keep;
}

const errors = {
  NotAllowedError: "مجوز دوربین داده نشد. مجوز سایت را بررسی کنید و دوباره «روشن کردن دوربین» را بزنید.",
  NotFoundError: "مرورگر دوربینی پیدا نکرد. دوربین متصل را بررسی کنید.",
  NotReadableError: "دوربین در دسترس نیست یا برنامهٔ دیگری از آن استفاده می‌کند.",
  OverconstrainedError: "دوربین انتخاب‌شده در دسترس نیست. ورودی دیگری انتخاب کنید.",
  AbortError: "فعال‌کردن دوربین قطع شد. دوباره تلاش کنید."
};

function clearReference() {
  savedFrame = false;
  comparing = false;
  before.width = before.height = 0;
  split.value = "50";
}
function stopCamera(message = "") {
  generation++;
  const active = stream;
  stream = null;
  if (active) for (const track of active.getTracks()) track.stop();
  video.pause();
  video.srcObject = null;
  state = "idle";
  clearReference();
  render();
  say(message);
}

async function startCamera(explicitSource = source.value) {
  if (state !== "idle") return;
  if (!isSecureContext || !media?.getUserMedia) {
    say("برای دوربین، سایت را با نشانی HTTPS در مرورگر اصلی دستگاه باز کنید.");
    return;
  }
  const id = ++generation;
  state = "opening";
  render();
  say("در انتظار مجوز دوربین…");

  const input = explicitSource ? { deviceId: { exact: explicitSource } } : { facingMode: { ideal: "user" } };
  try {
    const incoming = await media.getUserMedia({ audio: false, video: { ...input, width: { ideal: 720 } } });
    if (id !== generation || document.hidden) {
      for (const track of incoming.getTracks()) track.stop();
      if (id === generation) stopCamera();
      return;
    }
    stream = incoming;
    const track = incoming.getVideoTracks()[0];
    const facing = track.getSettings().facingMode;
    video.classList.toggle("mirrored", facing === "user" || (!explicitSource && facing !== "environment"));
    video.srcObject = incoming;
    await video.play();
    if (id !== generation) return;

    track.addEventListener("ended", () => { if (id === generation) stopCamera("ارتباط با دوربین قطع شد."); }, { once: true });
    state = "streaming";
    render();
    say("");
    void listCameras();
  } catch (error) {
    if (id === generation) stopCamera(errors[error.name] || "دوربین باز نشد. صفحه را در مرورگر اصلی دستگاه باز کنید و دوباره تلاش کنید.");
  }
}

function takeReference() {
  if (state !== "streaming" || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return;
  before.width = video.videoWidth;
  before.height = video.videoHeight;
  const ctx = before.getContext("2d");
  if (video.classList.contains("mirrored")) {
    ctx.translate(before.width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(video, 0, 0);
  savedFrame = true;
  comparing = true;
  split.value = "50";
  render();
  say("تصویر قبل ثبت شد. بعد از مصرف، ویدئوی زنده را در همین قاب ببینید.");
}

start.addEventListener("click", () => startCamera());
node("frame-start").addEventListener("click", () => startCamera());
stop.addEventListener("click", () => stopCamera("دوربین خاموش شد."));
capture.addEventListener("click", takeReference);
comparison.addEventListener("click", () => {
  if (!savedFrame) return;
  comparing = !comparing;
  render();
});
clear.addEventListener("click", () => {
  clearReference();
  render();
  say("تصویر قبل پاک شد.");
});
split.addEventListener("input", () => frame.style.setProperty("--camera-split", split.value + "%"));
video.addEventListener("loadeddata", render);
source.addEventListener("change", () => {
  if (state === "idle") return;
  const choice = source.value;
  stopCamera();
  void startCamera(choice);
});
node("camera-device").addEventListener("toggle", () => {
  if (node("camera-device").open) void listCameras();
});
media?.addEventListener?.("devicechange", listCameras);
document.addEventListener("visibilitychange", () => {
  if (document.hidden && state === "streaming") stopCamera("با خروج از صفحه، دوربین خاموش شد.");
});
window.addEventListener("pagehide", () => stopCamera());

document.querySelector("[data-start-link]").addEventListener("click", event => {
  event.preventDefault();
  const url = new URL(location.href);
  url.hash = "live";
  history.replaceState(null, "", url);
  app.scrollIntoView({ block: "start" });
  void startCamera();
});

const params = new URLSearchParams(location.search);
const product = [...document.querySelectorAll("[data-qr-model] option")].some(option => option.value === params.get("product"));
const cameraArrival = (!location.hash && (product || params.get("view") === "live")) || location.hash === "#live" || (location.hash === "#compare" && product);
if (cameraArrival) {
  if (!location.hash || location.hash === "#compare") document.documentElement.classList.add("camera-arrival");
  requestAnimationFrame(() => app.scrollIntoView({ block: "start", behavior: "instant" }));
  void startCamera();
}
