const comparison = document.querySelector("[data-compare]");
const range = comparison.querySelector("input");
const layers = { before: comparison.querySelector(".before"), after: comparison.querySelector(".after") };
const source = { before: layers.before.src, after: layers.after.src };
const alt = { before: layers.before.alt, after: layers.after.alt };
const chosen = { before: null, after: null };
const inputs = [...document.querySelectorAll("[data-upload]")];
const compareButtons = [...document.querySelectorAll("[data-set-compare]")];
const uploadStatus = document.querySelector("[data-upload-status]");

function updateComparison() {
  comparison.style.setProperty("--cut", range.value + "%");
  comparison.dataset.position = range.value === "100" ? "before" : range.value === "0" ? "after" : "split";
  for (const button of compareButtons) button.setAttribute("aria-pressed", String(button.dataset.setCompare === range.value));
}

range.addEventListener("input", updateComparison);
for (const button of compareButtons) {
  button.addEventListener("click", () => {
    range.value = button.dataset.setCompare;
    updateComparison();
  });
}
updateComparison();

function showLayerPair(personal) {
  for (const role of ["before", "after"]) {
    layers[role].src = personal ? chosen[role] : source[role];
    layers[role].alt = personal ? (role === "before" ? "تصویر قبل انتخاب‌شدهٔ شما" : "تصویر بعد انتخاب‌شدهٔ شما") : alt[role];
  }
  range.value = "50";
  updateComparison();
}

for (const input of inputs) {
  input.addEventListener("change", async () => {
    const role = input.dataset.upload;
    const file = input.files[0];
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) {
      uploadStatus.textContent = "فایل تصویری تا ۲۰ مگابایت انتخاب کنید.";
      input.value = "";
      return;
    }
    const candidate = URL.createObjectURL(file);
    const test = new Image();
    test.src = candidate;
    try {
      await test.decode();
    } catch {
      URL.revokeObjectURL(candidate);
      uploadStatus.textContent = "مرورگر این فایل را به‌عنوان تصویر باز نکرد.";
      input.value = "";
      return;
    }
    if (input.files[0] !== file) {
      URL.revokeObjectURL(candidate);
      return;
    }
    const previous = chosen[role];
    chosen[role] = candidate;
    if (chosen.before && chosen.after) {
      showLayerPair(true);
      uploadStatus.textContent = "دو تصویر انتخاب‌شده در مقایسهٔ بالا نمایش داده شدند.";
    } else {
      uploadStatus.textContent = "برای مقایسه، تصویر دیگر را هم انتخاب کنید.";
    }
    if (previous) URL.revokeObjectURL(previous);
  });
}

document.querySelector("[data-reset-comparison]").addEventListener("click", () => {
  showLayerPair(false);
  for (const input of inputs) {
    const role = input.dataset.upload;
    if (chosen[role]) URL.revokeObjectURL(chosen[role]);
    chosen[role] = null;
    input.value = "";
  }
  uploadStatus.textContent = "تصاویر پژوهش دوباره نمایش داده شدند.";
});

const model = document.querySelector("[data-qr-model]");
const linkField = document.querySelector("[data-qr-url]");
const graphic = document.querySelector("[data-qr-graphic]");
const status = document.querySelector("[data-qr-status]");
const modelInfo = document.querySelector("[data-qr-info]");
const copyLink = document.querySelector("[data-copy-qr]");
const saveButtons = [...document.querySelectorAll("[data-qr-save]")];
const selected = new URLSearchParams(location.search).get("product");
const webPage = ["https:", "http:"].includes(location.protocol);
const localhost = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
let code;
let svgText;

const activeProduct = document.querySelector("[data-active-product]");
const productImage = document.querySelector(".lab-pack");
const evidence = document.querySelector("[data-evidence]");
const evidenceStatus = document.querySelector("[data-evidence-status]");
const evidenceBefore = evidence.querySelector("[data-evidence-before]");
const evidenceAfter = evidence.querySelector("[data-evidence-after]");
const evidenceTitle = evidence.querySelector("[data-evidence-title]");
const evidenceMethod = evidence.querySelector("[data-evidence-method]");
const evidenceReport = evidence.querySelector("[data-evidence-report]");

function updateProduct() {
  const option = model.selectedOptions[0];
  const tinted = model.value !== "vilgas-sunscreen-invisible";
  activeProduct.textContent = option.textContent;
  productImage.src = tinted ? "../assets/vilgas-tinted-pack.webp" : "../assets/vilgas-pack.webp";
  productImage.alt = tinted ? "تصویر کاتالوگ دو رنگ ضدآفتاب ولگاس" : "بسته‌بندی ضدآفتاب بی‌رنگ ولگاس";
  modelInfo.href = option.dataset.href;

  const record = typeof vilgasResults !== "undefined" ? vilgasResults[model.value] : null;
  const hasEvidence = Boolean(record?.before && record?.after && record?.method && record?.report);
  evidence.hidden = !hasEvidence;
  evidenceStatus.hidden = hasEvidence;
  if (!hasEvidence) return;

  evidenceTitle.textContent = option.textContent;
  evidenceMethod.textContent = record.method;
  evidenceBefore.src = record.before;
  evidenceAfter.src = record.after;
  evidenceReport.href = record.report;
}

if ([...model.options].some(option => option.value === selected)) model.value = selected;

function buildQr(updateLocation = false) {
  updateProduct();
  if (!webPage) {
    status.textContent = "برای ساخت QR، نسخهٔ منتشرشدهٔ سایت را باز کنید.";
    return;
  }
  if (typeof qrcode !== "function") {
    status.textContent = "سازندهٔ QR بارگیری نشد. صفحه را دوباره باز کنید.";
    return;
  }
  const url = new URL(location.href);
  url.hash = "";
  url.search = "";
  url.searchParams.set("product", model.value);
  linkField.value = url.href;

  code = qrcode(0, "M");
  code.addData(url.href);
  code.make();
  svgText = code.createSvgTag({cellSize: 8, margin: 32, scalable: true});
  graphic.innerHTML = svgText;
  for (const button of [...saveButtons, copyLink]) button.disabled = false;
  status.textContent = localhost ? "این QR به پیش‌نمایش همین رایانه می‌رسد. برای چاپ، آن را در نشانی عمومی بسازید." : "";
  if (updateLocation) {
    url.hash = location.hash;
    history.replaceState(null, "", url);
  }
}

function download(url, extension) {
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = model.value + "-qr." + extension;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  if (url.startsWith("blob:")) setTimeout(() => URL.revokeObjectURL(url), 1000);
}

for (const button of saveButtons) {
  button.addEventListener("click", () => {
    if (!code) return;
    if (button.dataset.qrSave === "svg") {
      download(URL.createObjectURL(new Blob([svgText], { type: "image/svg+xml" })), "svg");
      return;
    }
    const modules = code.getModuleCount();
    const scale = 20;
    const border = 4;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = (modules + border * 2) * scale;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#000";
    for (let row = 0; row < modules; row++) {
      for (let col = 0; col < modules; col++) {
        if (code.isDark(row, col)) ctx.fillRect((col + border) * scale, (row + border) * scale, scale, scale);
      }
    }
    canvas.toBlob(blob => {
      if (blob) download(URL.createObjectURL(blob), "png");
    }, "image/png");
  });
}

copyLink.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(linkField.value);
    status.textContent = "لینک این مدل کپی شد.";
  } catch {
    linkField.focus();
    linkField.select();
    status.textContent = "لینک انتخاب شد و آمادهٔ کپی است.";
  }
});
model.addEventListener("change", () => buildQr(true));
buildQr();

