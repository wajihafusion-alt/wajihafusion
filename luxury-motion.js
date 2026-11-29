/* Wajiha Fusion — lightweight scroll reveal. No dependencies. */
(() => {
  "use strict";
  const reduceMotion = window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduceMotion || !("IntersectionObserver" in window)) return;

  const revealSelector = [
    ".category-intro", ".shop-section .section-heading",
    ".editorial-banners", ".brand-note", ".special-offers",
    ".benefit-strip", ".site-footer"
  ].join(",");

  const reveal = (root = document) => {
    root.querySelectorAll(revealSelector).forEach((el) => {
      if (el.dataset.wfMotionReady) return;
      el.dataset.wfMotionReady = "1";
      el.classList.add("wf-reveal");
      observer.observe(el);
    });
    root.querySelectorAll(".product-card, .special-offer-card, .editorial-card").forEach((el, index) => {
      if (el.dataset.wfMotionReady) return;
      el.dataset.wfMotionReady = "1";
      el.style.setProperty("--wf-motion-delay", Math.min(index % 4, 3) * 45 + "ms");
      el.classList.add("wf-reveal");
      observer.observe(el);
    });
  };

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("wf-visible");
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.08, rootMargin: "0px 0px -28px 0px" });

  const start = () => {
    reveal();
    const grid = document.getElementById("productGrid");
    if (grid && "MutationObserver" in window) {
      const changes = new MutationObserver(() => reveal(grid));
      changes.observe(grid, { childList: true, subtree: true });
    }
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();
