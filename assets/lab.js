const model = document.querySelector("[data-qr-model]");
const linkField = document.querySelector("[data-qr-url]");
const graphic = document.querySelector("[data-qr-graphic]");
const status = document.querySelector("[data-qr-status]");
const modelInfo = document.querySelector("[data-qr-info]");
const qrCamera = document.querySelector("[data-qr-camera]");
const copyLink = document.querySelector("[data-copy-qr]");
const saveButtons = [...document.querySelectorAll("[data-qr-save]")];
const productLabels = document.querySelectorAll("[data-active-product], [data-camera-product]");
const productImage = document.querySelector(".lab-pack");
const selected = new URLSearchParams(location.search).get("product");
const webPage = ["https:", "http:"].includes(location.protocol);
const localhost = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
let code;
let svgText;

if ([...model.options].some(option => option.value === selected)) model.value = selected;

function buildQr(updateLocation = false) {
  const option = model.selectedOptions[0];
  const tinted = model.value !== "vilgas-sunscreen-invisible";
  for (const label of productLabels) label.textContent = option.textContent;
  productImage.src = tinted ? "../assets/vilgas-tinted-pack.webp" : "../assets/vilgas-pack.webp";
  productImage.alt = tinted ? "تصویر کاتالوگ دو رنگ ضدآفتاب ویلگاس" : "بسته‌بندی ضدآفتاب بی‌رنگ ویلگاس";
  modelInfo.href = option.dataset.href;

  if (!webPage) {
    status.textContent = "برای ساخت QR، نسخهٔ منتشرشدهٔ سایت را باز کنید.";
    return;
  }
  if (typeof qrcode !== "function") {
    status.textContent = "سازندهٔ QR بارگیری نشد. صفحه را دوباره باز کنید.";
    return;
  }

  const url = new URL("index.html", location.href);
  url.searchParams.set("product", model.value);
  url.searchParams.set("view", "live");
  linkField.value = url.href;
  qrCamera.href = url.href;

  code = qrcode(0, "M");
  code.addData(url.href);
  code.make();
  svgText = code.createSvgTag({cellSize: 8, margin: 32, scalable: true});
  graphic.innerHTML = svgText;
  for (const button of [...saveButtons, copyLink]) button.disabled = false;
  status.textContent = localhost ? "این QR به پیش‌نمایش همین رایانه می‌رسد. برای چاپ، آن را در نشانی عمومی بسازید." : "";
  if (updateLocation) {
    const current = new URL(location.href);
    current.searchParams.set("product", model.value);
    history.replaceState(null, "", current);
  }
}

function download(url, extension, product) {
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = product + "-qr." + extension;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

for (const button of saveButtons) {
  button.addEventListener("click", () => {
    if (!code) return;
    const product = model.value;
    if (button.dataset.qrSave === "svg") {
      download(URL.createObjectURL(new Blob([svgText], { type: "image/svg+xml" })), "svg", product);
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
      if (blob) download(URL.createObjectURL(blob), "png", product);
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
