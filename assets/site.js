const navigation = document.getElementById("main-nav");
const menuButton = document.querySelector(".menu-toggle");

function setMenu(open) {
  navigation.classList.toggle("open", open);
  menuButton.setAttribute("aria-expanded", String(open));
  menuButton.setAttribute("aria-label", open ? "بستن منو" : "بازکردن منو");
}

menuButton.addEventListener("click", () => setMenu(menuButton.getAttribute("aria-expanded") !== "true"));
navigation.addEventListener("click", event => {
  if (event.target.closest("a")) setMenu(false);
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && menuButton.getAttribute("aria-expanded") === "true") {
    setMenu(false);
    menuButton.focus();
  }
});

const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
if ("IntersectionObserver" in window && !motion.matches) {
  const revealObserver = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add("is-visible");
      revealObserver.unobserve(entry.target);
    }
  }, { threshold: 0.08 });

  document.documentElement.classList.add("can-reveal");
  for (const element of document.querySelectorAll(".reveal")) {
    if (element.getBoundingClientRect().top < window.innerHeight) {
      element.classList.add("is-visible");
    } else {
      revealObserver.observe(element);
    }
  }
}

const list = document.querySelector("[data-filter-list]");
if (list) {
  const query = list.querySelector("[data-query]");
  const category = list.querySelector("[data-category]");
  const result = list.querySelector("[data-result]");
  const empty = list.querySelector("[data-empty]");
  const filters = [...list.querySelectorAll("[data-brand-filter]")];
  const items = [...list.querySelectorAll("[data-item]")];
  const number = new Intl.NumberFormat("fa-IR");
  const normalize = value => value.toLocaleLowerCase().normalize("NFKC")
    .replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/[آأإٱ]/g, "ا").replace(/[َُِّْٔ]/g, "")
    .replace(/[‌ -]/g, " ").replace(/[۰-۹٠-٩]/g, n => String(n.charCodeAt(0) & 15))
    .replace(/\s+/g, " ").trim();

  const requestedBrand = new URLSearchParams(location.search).get("brand") || "";
  let brand = filters.some(button => button.dataset.brandFilter === requestedBrand) ? requestedBrand : "";
  for (const item of items) item.searchText = normalize(item.dataset.search);

  function renderResults() {
    const terms = normalize(query.value).split(" ").filter(Boolean);
    let count = 0;
    for (const item of items) {
      const match = (!brand || item.dataset.brand === brand)
        && (!category.value || item.dataset.cat === category.value)
        && terms.every(term => item.searchText.includes(term));
      item.hidden = !match;
      if (match) count++;
    }
    for (const button of filters) button.setAttribute("aria-pressed", String(button.dataset.brandFilter === brand));
    result.textContent = number.format(count) + " " + (result.dataset.unit || "محصول و مدل");
    empty.hidden = count > 0;
  }

  query.addEventListener("input", renderResults);
  category.addEventListener("change", renderResults);
  for (const button of filters) {
    button.addEventListener("click", () => {
      brand = button.dataset.brandFilter;
      if (location.protocol !== "file:") {
        const url = new URL(location.href);
        if (brand) url.searchParams.set("brand", brand);
        else url.searchParams.delete("brand");
        history.replaceState(null, "", url);
      }
      renderResults();
    });
  }
  list.querySelector("[data-reset]").addEventListener("click", () => {
    query.value = "";
    category.value = "";
    if (filters.length) filters[0].click();
    else renderResults();
    query.focus();
  });
  renderResults();
  if (location.hash === "#search") query.focus({ preventScroll: true });
}


if (!motion.matches) {
  document.documentElement.classList.add("has-scroll-progress");
  let queued = false;
  function showScrollProgress() {
    const max = document.documentElement.scrollHeight - innerHeight;
    document.documentElement.style.setProperty("--scroll-progress", max > 0 ? Math.min(1, scrollY / max) : 0);
    queued = false;
  }
  function queueScrollProgress() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(showScrollProgress);
  }
  addEventListener("scroll", queueScrollProgress, { passive: true });
  addEventListener("resize", queueScrollProgress, { passive: true });
  queueScrollProgress();

  const productHero = document.querySelector(".hero-art");
  if (productHero && matchMedia("(pointer:fine)").matches) {
    productHero.addEventListener("pointermove", event => {
      const area = productHero.getBoundingClientRect();
      productHero.style.setProperty("--light-x", (37 + 45*(event.clientX - area.left)/area.width) + "%");
      productHero.style.setProperty("--light-y", (24 + 44*(event.clientY - area.top)/area.height) + "%");
    });
    productHero.addEventListener("pointerleave", () => {
      productHero.style.removeProperty("--light-x");
      productHero.style.removeProperty("--light-y");
    });
  }
}
