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
    .replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/[آأإٱ]/g, "ا").replace(/و(?:ی)?لگاس/g, "ویلگاس").replace(/[َُِّْٔ]/g, "")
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

  for (const productHero of document.querySelectorAll(".hero-art")) {
    if (!matchMedia("(pointer:fine)").matches) break;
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

const hero = document.querySelector("[data-hero]");
if (hero) {
  const stage = hero.querySelector(".hero-stage");
  const frames = [...hero.querySelectorAll("[data-hero-panel]")];
  const choices = [...hero.querySelectorAll("[data-hero-choice]")];
  const rotate = hero.querySelector("[data-hero-rotate]");
  const pauseIcon = rotate.querySelector(":scope > svg");
  const playIcon = rotate.querySelector("span");
  let active = 0;
  let paused = false;
  let hovering = false;
  let inView = true;
  let timeout = 0;
  let touch = null;
  let ignoreClickUntil = 0;

  function scheduleSlide() {
    clearTimeout(timeout);
    rotate.disabled = motion.matches;
    rotate.setAttribute("aria-label", paused || motion.matches ? "شروع پخش خودکار" : "توقف پخش خودکار");
    rotate.setAttribute("aria-pressed", String(paused || motion.matches));
    pauseIcon.hidden = paused || motion.matches;
    playIcon.hidden = !paused && !motion.matches;
    const canPlay = !paused && !motion.matches && !hovering && inView && !document.hidden && (!hero.contains(document.activeElement) || document.activeElement === rotate);
    hero.dataset.auto = String(canPlay);
    if (canPlay) timeout = setTimeout(() => setSlide(active + 1), 8000);
  }

  function setSlide(index) {
    hero.dataset.reverse = String(index < active);
    active = (index + frames.length) % frames.length;
    for (const [i, panel] of frames.entries()) {
      panel.hidden = i !== active;
      choices[i].setAttribute("aria-pressed", String(i === active));
    }
    scheduleSlide();
  }

  for (const choice of choices) choice.addEventListener("click", () => setSlide(Number(choice.dataset.heroChoice)));
  hero.querySelector("[data-hero-prev]").addEventListener("click", () => setSlide(active - 1));
  hero.querySelector("[data-hero-next]").addEventListener("click", () => setSlide(active + 1));
  rotate.addEventListener("click", () => {
    paused = !paused;
    scheduleSlide();
  });
  hero.addEventListener("pointerenter", event => {
    if (event.pointerType !== "mouse") return;
    hovering = true;
    scheduleSlide();
  });
  hero.addEventListener("pointerleave", event => {
    if (event.pointerType !== "mouse") return;
    hovering = false;
    scheduleSlide();
  });
  hero.addEventListener("focusin", scheduleSlide);
  hero.addEventListener("focusout", () => setTimeout(scheduleSlide, 0));
  hero.addEventListener("keydown", event => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    if (stage.contains(event.target) && event.target instanceof HTMLAnchorElement) return;
    event.preventDefault();
    setSlide(active + (event.key === "ArrowLeft" ? 1 : -1));
  });
  stage.addEventListener("pointerdown", event => {
    if (event.pointerType !== "mouse" && event.isPrimary) touch = [event.clientX, event.clientY];
  });
  stage.addEventListener("pointercancel", () => { touch = null; });
  stage.addEventListener("pointerup", event => {
    if (!touch) return;
    const dx = event.clientX - touch[0];
    const dy = event.clientY - touch[1];
    touch = null;
    if (Math.abs(dx) < 52 || Math.abs(dx) < Math.abs(dy) * 1.45) return;
    ignoreClickUntil = performance.now() + 350;
    setSlide(active + (dx < 0 ? 1 : -1));
  });
  stage.addEventListener("click", event => {
    if (performance.now() >= ignoreClickUntil) return;
    event.preventDefault();
    ignoreClickUntil = 0;
  }, true);
  document.addEventListener("visibilitychange", scheduleSlide);
  motion.addEventListener?.("change", scheduleSlide);
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      scheduleSlide();
    }, { threshold: .12 }).observe(hero);
  }
  scheduleSlide();
}

const rail = document.querySelector("[data-product-rail]");
if (rail) {
  const track = rail.querySelector("[data-rail-track]");
  const previous = rail.querySelector("[data-rail-prev]");
  const next = rail.querySelector("[data-rail-next]");
  function updateRail() {
    const position = Math.abs(track.scrollLeft);
    previous.disabled = position < 2;
    next.disabled = position >= track.scrollWidth - track.clientWidth - 2;
  }
  function advance(direction) {
    const card = track.firstElementChild;
    const delta = card.getBoundingClientRect().width + (parseFloat(getComputedStyle(track).columnGap) || 0);
    track.scrollBy({ left: -direction * delta, behavior: motion.matches ? "instant" : "smooth" });
  }
  previous.addEventListener("click", () => advance(-1));
  next.addEventListener("click", () => advance(1));
  track.addEventListener("scroll", updateRail, { passive: true });
  track.addEventListener("keydown", event => {
    if (event.target !== track || !["ArrowLeft","ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    advance(event.key === "ArrowLeft" ? 1 : -1);
  });
  addEventListener("resize", updateRail, { passive: true });
  updateRail();
}
