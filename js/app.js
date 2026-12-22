/**
 * app.js — Entry point. Initialises the UI and registers the service worker.
 */

import { initUI, showUpdateBanner, setUpdateCallback } from "./ui.js";

// ── Service worker registration ───────────────────────────────────────────────

let newWorker = null;

/**
 * Registers the service worker and sets up update detection.
 * Shows the update banner if a new SW is already waiting or installs later.
 * Does nothing on browsers that don't support service workers.
 */
function registerSW() {
  if (!("serviceWorker" in navigator)) return;

  navigator.serviceWorker
    .register("./sw.js", { scope: "./" })
    .then((reg) => {
      // Detect new SW waiting
      if (reg.waiting) {
        newWorker = reg.waiting;
        showUpdateBanner();
      }

      reg.addEventListener("updatefound", () => {
        const installing = reg.installing;
        if (!installing) return;
        installing.addEventListener("statechange", () => {
          if (installing.state === "installed") {
            if (navigator.serviceWorker.controller) {
              // New SW installed, old one still active
              newWorker = installing;
              showUpdateBanner();
            }
          }
        });
      });
    })
    .catch((err) => {
      console.warn("Service worker registration failed:", err);
    });

  // When the controlling SW changes (after skipWaiting), reload
  let refreshing = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!refreshing) {
      refreshing = true;
      window.location.reload();
    }
  });
}

// ── Update callback (called when user clicks "Reload" in banner) ──────────────

/**
 * Sends a SKIP_WAITING message to the waiting service worker so it activates
 * immediately. Falls back to a full page reload if no new worker is tracked.
 */
function triggerUpdate() {
  if (newWorker) {
    newWorker.postMessage({ type: "SKIP_WAITING" });
  } else {
    window.location.reload();
  }
}

// ── Boot ──────────────────────────────────────────────────────────────────────

/**
 * Application entry point. Wires the update callback, initialises the UI,
 * then registers the service worker once the DOM is ready.
 */
document.addEventListener("DOMContentLoaded", async () => {
  setUpdateCallback(triggerUpdate);
  await initUI();
  registerSW();
});
