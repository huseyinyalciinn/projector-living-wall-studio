/*!
 * HuseyinDevHQ Holding Winter Atmosphere & Snowfall Engine v1.0
 * Zero-dependency, 60 FPS Retina Canvas, CLS = 0.000, CSP-safe, MIT License.
 * Auto-active Dec 1 - Feb 28/29 (?winter=1 force preview, ?winter=0 force off).
 * Themes: sunlit-frost | museum-gold | arctic-dark | subzero-oled | oasis-winter
 */
(function (global) {
  "use strict";

  var STORAGE_KEY = "hy_winter_snow";
  var THEMES = {
    "sunlit-frost": {
      far: "rgba(92, 148, 206, 0.28)",
      mid: "rgba(56, 132, 196, 0.34)",
      near: "rgba(44, 112, 176, 0.42)",
      core: "rgba(255, 255, 255, 0.85)",
      btnBg: "rgba(255, 253, 248, 0.88)",
      btnBorder: "rgba(56, 132, 196, 0.32)",
      btnText: "#1e3a5f"
    },
    "museum-gold": {
      far: "rgba(248, 244, 234, 0.32)",
      mid: "rgba(248, 244, 234, 0.55)",
      near: "rgba(212, 175, 55, 0.34)",
      core: "rgba(255, 250, 235, 0.80)",
      btnBg: "rgba(15, 23, 42, 0.82)",
      btnBorder: "rgba(212, 175, 55, 0.45)",
      btnText: "#f8f4ea"
    },
    "arctic-dark": {
      far: "rgba(186, 230, 253, 0.30)",
      mid: "rgba(125, 211, 252, 0.48)",
      near: "rgba(241, 245, 249, 0.72)",
      core: "rgba(255, 255, 255, 0.90)",
      btnBg: "rgba(15, 23, 42, 0.78)",
      btnBorder: "rgba(125, 211, 252, 0.36)",
      btnText: "#e2e8f0"
    },
    "subzero-oled": {
      far: "rgba(56, 189, 248, 0.28)",
      mid: "rgba(56, 189, 248, 0.56)",
      near: "rgba(226, 232, 240, 0.68)",
      core: "rgba(240, 249, 255, 0.92)",
      btnBg: "rgba(7, 11, 18, 0.85)",
      btnBorder: "rgba(56, 189, 248, 0.42)",
      btnText: "#bae6fd"
    },
    "oasis-winter": {
      far: "rgba(0, 194, 168, 0.24)",
      mid: "rgba(56, 152, 216, 0.32)",
      near: "rgba(0, 153, 132, 0.38)",
      core: "rgba(255, 255, 255, 0.88)",
      btnBg: "rgba(255, 253, 248, 0.92)",
      btnBorder: "rgba(0, 194, 168, 0.38)",
      btnText: "#0f3d38"
    }
  };

  var I18N = {
    tr: { label: "Kış", ariaOn: "Kış kar yağışı efektini kapat", ariaOff: "Kış kar yağışı efektini aç" },
    en: { label: "Winter", ariaOn: "Disable winter snowfall effect", ariaOff: "Enable winter snowfall effect" },
    ar: { label: "شتاء", ariaOn: "إيقاف تأثير تساقط الثلج", ariaOff: "تشغيل تأثير تساقط الثلج" },
    de: { label: "Winter", ariaOn: "Schneefall-Effekt deaktivieren", ariaOff: "Schneefall-Effekt aktivieren" },
    es: { label: "Invierno", ariaOn: "Desactivar efecto de nieve", ariaOff: "Activar efecto de nieve" },
    fr: { label: "Hiver", ariaOn: "Désactiver l'effet neige", ariaOff: "Activer l'effet neige" },
    ru: { label: "Зима", ariaOn: "Отключить эффект снега", ariaOff: "Включить эффект снега" },
    zh: { label: "冬季", ariaOn: "关闭下雪效果", ariaOff: "开启下雪效果" },
    ja: { label: "冬", ariaOn: "雪のエフェクトをオフにする", ariaOff: "雪のエフェクトをオンにする" },
    id: { label: "Salju", ariaOn: "Nonaktifkan efek salju", ariaOff: "Aktifkan efek salju" },
    pt: { label: "Inverno", ariaOn: "Desativar efeito de neve", ariaOff: "Ativar efeito de neve" }
  };

  function getLangPack() {
    var raw = (document.documentElement.lang || navigator.language || "tr").slice(0, 2).toLowerCase();
    return I18N[raw] || I18N.en;
  }

  function isWinterSeason() {
    try {
      var params = new URLSearchParams(global.location.search || "");
      if (params.get("winter") === "1") return true;
      if (params.get("winter") === "0") return false;
    } catch (_) {}
    var m = new Date().getMonth(); // 0 = Jan, 1 = Feb, 11 = Dec
    return m === 11 || m === 0 || m === 1;
  }

  function readSavedPref() {
    try {
      return global.localStorage.getItem(STORAGE_KEY);
    } catch (_) {
      return null;
    }
  }

  function writeSavedPref(val) {
    try {
      global.localStorage.setItem(STORAGE_KEY, val);
    } catch (_) {}
  }

  function resolveThemeName(scriptEl) {
    var fromHtml = document.documentElement.getAttribute("data-winter-theme");
    var fromScript = scriptEl ? scriptEl.getAttribute("data-winter-theme") : null;
    var name = fromHtml || fromScript || "arctic-dark";
    return THEMES[name] ? name : "arctic-dark";
  }

  function createEngine(options) {
    var opts = options || {};
    var scriptEl = document.currentScript || document.querySelector("script[data-winter-theme]");
    var themeName = opts.theme && THEMES[opts.theme] ? opts.theme : resolveThemeName(scriptEl);
    var theme = THEMES[themeName];
    var mountSelector = opts.toggleMount || (scriptEl ? scriptEl.getAttribute("data-winter-toggle-mount") : null);
    var showToggle = opts.showToggle !== false;

    if (!isWinterSeason() && !opts.force) {
      return { active: false, reason: "out-of-season" };
    }

    var reducedMotionQuery = global.matchMedia ? global.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
    var enabled = readSavedPref() !== "off";
    var rafId = null;
    var width = 0;
    var height = 0;
    var flakes = [];
    var canvas = null;
    var ctx = null;
    var toggleBtn = null;

    function injectStyles() {
      if (document.getElementById("hy-winter-snow-style")) return;
      var style = document.createElement("style");
      style.id = "hy-winter-snow-style";
      style.textContent = [
        ".hy-winter-canvas{position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:45;contain:strict;transition:opacity .3s ease;}",
        ".hy-winter-canvas.is-off{opacity:0;visibility:hidden;}",
        ".hy-winter-toggle{display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:999px;font:600 13px/1.2 system-ui,-apple-system,'Segoe UI',sans-serif;cursor:pointer;backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);transition:transform .15s ease,opacity .2s ease;box-shadow:0 4px 14px rgba(0,0,0,.12);min-height:38px;}",
        ".hy-winter-toggle:hover{transform:translateY(-1px);}",
        ".hy-winter-toggle:focus-visible{outline:2px solid #38bdf8;outline-offset:2px;}",
        ".hy-winter-toggle.is-floating{position:fixed;left:16px;bottom:16px;z-index:46;}",
        ".hy-winter-toggle[aria-pressed='false']{opacity:.68;}"
      ].join("");
      document.head.appendChild(style);
    }

    function applyButtonTheme() {
      if (!toggleBtn) return;
      toggleBtn.style.background = theme.btnBg;
      toggleBtn.style.border = "1px solid " + theme.btnBorder;
      toggleBtn.style.color = theme.btnText;
    }

    function updateButtonState() {
      if (!toggleBtn) return;
      var pack = getLangPack();
      toggleBtn.setAttribute("aria-pressed", enabled ? "true" : "false");
      toggleBtn.setAttribute("aria-label", enabled ? pack.ariaOn : pack.ariaOff);
      toggleBtn.setAttribute("title", enabled ? pack.ariaOn : pack.ariaOff);
      var span = toggleBtn.querySelector("span:last-child");
      if (span) span.textContent = pack.label;
      if (canvas) {
        canvas.classList.toggle("is-off", !enabled);
      }
    }

    function shouldPause() {
      if (!enabled || document.hidden) return true;
      if (document.documentElement.getAttribute("data-winter-pause") === "true") return true;
      if (document.body && document.body.getAttribute("data-winter-pause") === "true") return true;
      if (document.querySelector("dialog[open]")) return true;
      return false;
    }

    function initFlake(f, randomY) {
      var layerRoll = Math.random();
      var layer = layerRoll < 0.45 ? 0 : (layerRoll < 0.82 ? 1 : 2); // 0=far, 1=mid, 2=near crystal
      f.layer = layer;
      f.x = Math.random() * width;
      f.y = randomY ? Math.random() * height : -12;
      f.r = layer === 0 ? (0.9 + Math.random() * 0.8) : (layer === 1 ? (1.8 + Math.random() * 1.4) : (3.0 + Math.random() * 2.0));
      f.vy = layer === 0 ? (0.28 + Math.random() * 0.25) : (layer === 1 ? (0.48 + Math.random() * 0.40) : (0.72 + Math.random() * 0.45));
      f.vx = (Math.random() - 0.5) * 0.35;
      f.phase = Math.random() * Math.PI * 2;
      f.sway = 0.20 + Math.random() * 0.35;
      f.angle = Math.random() * Math.PI;
      f.spin = (Math.random() - 0.5) * 0.012;
      return f;
    }

    function resize() {
      if (!canvas || !ctx) return;
      width = global.innerWidth || 1280;
      height = global.innerHeight || 720;
      var dpr = Math.min(global.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      var targetCount = width < 768 ? 42 : 68;
      while (flakes.length < targetCount) {
        flakes.push(initFlake({}, true));
      }
      if (flakes.length > targetCount) {
        flakes.length = targetCount;
      }
      if (reducedMotionQuery.matches && enabled) {
        drawFrame(0, false);
      }
    }

    function drawCrystal(x, y, r, angle, strokeColor, coreColor) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = Math.max(0.9, r * 0.24);
      ctx.lineCap = "round";
      ctx.beginPath();
      for (var i = 0; i < 3; i++) {
        var a = (i * Math.PI) / 3;
        var dx = Math.cos(a) * r;
        var dy = Math.sin(a) * r;
        ctx.moveTo(-dx, -dy);
        ctx.lineTo(dx, dy);
      }
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2);
      ctx.fillStyle = coreColor;
      ctx.fill();
      ctx.restore();
    }

    function drawFrame(ts, advance) {
      if (!ctx) return;
      ctx.clearRect(0, 0, width, height);
      for (var i = 0; i < flakes.length; i++) {
        var f = flakes[i];
        if (advance) {
          f.y += f.vy;
          f.x += Math.sin(ts * 0.0008 + f.phase) * f.sway + f.vx;
          f.angle += f.spin;
          if (f.y > height + 14 || f.x < -16 || f.x > width + 16) {
            initFlake(f, false);
          }
        }
        if (f.layer === 2) {
          drawCrystal(f.x, f.y, f.r, f.angle, theme.near, theme.core);
        } else {
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fillStyle = f.layer === 0 ? theme.far : theme.mid;
          ctx.fill();
        }
      }
    }

    function loop(ts) {
      if (shouldPause() || reducedMotionQuery.matches) {
        rafId = null;
        return;
      }
      drawFrame(ts, true);
      rafId = global.requestAnimationFrame(loop);
    }

    function startOrSync() {
      updateButtonState();
      if (rafId) {
        global.cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (!enabled) {
        if (ctx) ctx.clearRect(0, 0, width, height);
        return;
      }
      if (reducedMotionQuery.matches) {
        drawFrame(0, false);
        return;
      }
      if (!shouldPause()) {
        rafId = global.requestAnimationFrame(loop);
      }
    }

    function setTheme(nextName) {
      if (!THEMES[nextName]) return;
      themeName = nextName;
      theme = THEMES[nextName];
      applyButtonTheme();
      if (reducedMotionQuery.matches && enabled) {
        drawFrame(0, false);
      }
    }

    function setEnabled(next) {
      enabled = Boolean(next);
      writeSavedPref(enabled ? "on" : "off");
      startOrSync();
    }

    function mount() {
      injectStyles();
      canvas = document.createElement("canvas");
      canvas.className = "hy-winter-canvas";
      canvas.setAttribute("aria-hidden", "true");
      document.body.appendChild(canvas);
      ctx = canvas.getContext("2d");

      if (showToggle) {
        toggleBtn = document.createElement("button");
        toggleBtn.type = "button";
        toggleBtn.className = "hy-winter-toggle";
        toggleBtn.innerHTML = "<span aria-hidden=\"true\">❄️</span><span></span>";
        toggleBtn.addEventListener("click", function () {
          setEnabled(!enabled);
        });
        var target = mountSelector ? document.querySelector(mountSelector) : null;
        if (target) {
          target.appendChild(toggleBtn);
        } else {
          toggleBtn.classList.add("is-floating");
          document.body.appendChild(toggleBtn);
        }
        applyButtonTheme();
      }

      resize();
      startOrSync();

      global.addEventListener("resize", resize, { passive: true });
      document.addEventListener("visibilitychange", startOrSync);
      if (reducedMotionQuery && reducedMotionQuery.addEventListener) {
        reducedMotionQuery.addEventListener("change", startOrSync);
      }
    }

    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", mount, { once: true });
    } else {
      mount();
    }

    return {
      active: true,
      getTheme: function () { return themeName; },
      setTheme: setTheme,
      isEnabled: function () { return enabled; },
      setEnabled: setEnabled,
      sync: startOrSync,
      themes: Object.keys(THEMES)
    };
  }

  global.HuseyinWinterSnow = createEngine();
})(window);
