// Injected into every page of the mod.io login window (see login_windows.go).
//
// After the user logs in, an "auto-pilot" walks mod.io's API Access page for
// them: Personal access tokens -> Generate token -> fill a name, Read scope
// only, 1 year -> Generate, then captures the token that mod.io shows once.
// It never accepts legal terms for the user and clicks Generate at most once
// per window session. The user can pause it from the banner at any time.
(function () {
  if (window.__mintRefined) return;
  window.__mintRefined = true;

  var LANG = "__LANG__";
  var ACCESS = "https://mod.io/me/access#tokens";
  var T = {
    "zh-CN": {
      title: "mint-refined · 获取 mod.io 令牌",
      intro: "登录后会自动帮你创建一个只读令牌（Read，1 年有效）",
      login: "第 1 步：请登录 mod.io（推荐用 Steam 登录）",
      goingAccess: "已登录，正在打开令牌页面…",
      openTab: "正在切换到「Personal access tokens」…",
      terms: "第 2 步：请在页面上阅读并同意 mod.io 的 API 条款（需要你亲自确认），之后会自动继续",
      openModal: "正在打开「Generate token」…",
      filling: "正在填写令牌信息…",
      generating: "已提交，正在等待令牌…",
      stuck: "没有自动完成？请手动点击页面上的 Generate，令牌出现后会被自动捕获",
      notFound: "没找到令牌入口，请按页面提示手动创建：Personal access tokens → Generate token",
      paused: "自动操作已暂停。手动创建令牌后同样会被自动捕获",
      pause: "暂停自动操作",
      resume: "继续自动操作",
      go: "打开令牌页面",
      got: "已捕获令牌，正在返回 mint-refined…"
    },
    en: {
      title: "mint-refined · Get a mod.io token",
      intro: "After you log in, a read-only token (Read, 1 year) is created for you",
      login: "Step 1: log in to mod.io (Steam login recommended)",
      goingAccess: "Logged in, opening the token page…",
      openTab: "Switching to “Personal access tokens”…",
      terms: "Step 2: read and accept mod.io's API terms on the page (this one is up to you); it continues automatically afterwards",
      openModal: "Opening “Generate token”…",
      filling: "Filling in the token form…",
      generating: "Submitted, waiting for the token…",
      stuck: "Not finished? Click Generate on the page yourself; the token is captured as soon as it shows",
      notFound: "Couldn't find the token form. Create one manually: Personal access tokens → Generate token",
      paused: "Auto-pilot paused. A token you create manually is still captured",
      pause: "Pause auto-pilot",
      resume: "Resume auto-pilot",
      go: "Open token page",
      got: "Token captured, returning to mint-refined…"
    }
  };
  var t = T[LANG] || T.en;

  var ss = window.sessionStorage;
  function sget(k) { try { return ss.getItem("mr_" + k); } catch (e) { return null; } }
  function sset(k, v) { try { ss.setItem("mr_" + k, String(v)); } catch (e) {} }

  // ---------------- token capture ----------------
  // mod.io tokens are JWT/JWE strings: "eyJ…" with 3 or 5 dot-separated parts.
  var RE = /eyJ[A-Za-z0-9_-]{10,}(?:\.[A-Za-z0-9_-]*){2,4}/g;
  var sent = {};
  var captured = false;
  function offer(text) {
    if (!text || String(text).indexOf("eyJ") < 0) return false;
    var m = String(text).match(RE);
    if (!m) return false;
    for (var i = 0; i < m.length; i++) {
      var tok = m[i];
      if (tok.length < 200 || sent[tok]) continue;
      sent[tok] = true;
      captured = true;
      setStatus(t.got, "ok");
      try { window.mintCaptureToken(tok); } catch (e) {}
      return true;
    }
    return false;
  }
  try {
    var origWrite = navigator.clipboard && navigator.clipboard.writeText;
    if (origWrite) {
      navigator.clipboard.writeText = function (s) {
        offer(s);
        return origWrite.apply(navigator.clipboard, arguments);
      };
    }
  } catch (e) {}
  document.addEventListener("copy", function () {
    offer(String(window.getSelection && window.getSelection()));
  }, true);
  function scan() {
    if (!document.body) return false;
    var fields = document.querySelectorAll("input, textarea");
    for (var i = 0; i < fields.length; i++) if (offer(fields[i].value)) return true;
    return offer(document.body.innerText);
  }

  // ---------------- DOM helpers ----------------
  function visible(el) {
    if (!el || !el.getClientRects().length) return false;
    var cs = getComputedStyle(el);
    return cs.visibility !== "hidden" && cs.display !== "none";
  }
  function disabled(el) {
    for (var e = el; e && e !== document.body; e = e.parentElement) {
      if (e.disabled || e.getAttribute("aria-disabled") === "true" || e.hasAttribute("disabled")) return true;
      if (/^(BUTTON|A)$/.test(e.tagName)) break;
    }
    return false;
  }
  function norm(s) { return String(s || "").replace(/\s+/g, " ").trim().toLowerCase(); }
  // Visible elements whose own text equals `text` (case-insensitive), deepest first.
  function byText(text, root) {
    var want = norm(text), out = [];
    var all = (root || document.body).querySelectorAll("button, a, span, p, div, label, li, h1, h2, h3, h4");
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (norm(el.textContent) !== want || !visible(el)) continue;
      var deeper = false;
      for (var c = el.firstElementChild; c; c = c.nextElementSibling) if (norm(c.textContent) === want) { deeper = true; break; }
      if (!deeper) out.push(el);
    }
    return out;
  }
  function clickable(el) {
    return (el.closest && el.closest("button, a, [role=button], [role=tab], label, li")) || el;
  }
  function click(el) {
    try { el.scrollIntoView({ block: "center" }); } catch (e) {}
    el.click();
  }
  function findButton(text, root) {
    var els = byText(text, root);
    for (var i = 0; i < els.length; i++) {
      var b = clickable(els[i]);
      if (visible(b)) return b;
    }
    return null;
  }
  function setValue(input, v) {
    var proto = input.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(input, v);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }
  // Ensure a labelled checkbox/radio is checked. Returns true when it is (or
  // when we can't tell and already clicked it once).
  var clickedOnce = {};
  function ensureChecked(labelText, type, root) {
    var labels = byText(labelText, root);
    if (!labels.length) return false;
    var box = null, holder = labels[0];
    for (var up = 0; up < 4 && holder && !box; up++, holder = holder.parentElement) {
      box = holder.querySelector('input[type="' + type + '"], [role="' + type + '"]');
    }
    if (box) {
      var on = box.tagName === "INPUT" ? box.checked : box.getAttribute("aria-checked") === "true";
      if (!on) click(box.tagName === "INPUT" && !visible(box) ? clickable(labels[0]) : box);
      return true;
    }
    if (!clickedOnce[labelText]) {
      clickedOnce[labelText] = true;
      click(clickable(labels[0]));
    }
    return true;
  }
  function highlight(el) {
    if (!el || el.__mrHi) return;
    el.__mrHi = true;
    el.style.outline = "3px solid #f59e0b";
    el.style.outlineOffset = "4px";
    el.style.borderRadius = "8px";
    try { el.scrollIntoView({ block: "center", behavior: "smooth" }); } catch (e) {}
  }

  // ---------------- auto-pilot ----------------
  var auto = sget("auto") !== "0";
  var pathSince = { path: "", at: 0 };
  var accessSince = 0;
  var lastAction = 0;
  var formFilledAt = 0;
  var navigating = false;

  function isModio() { return /(^|\.)mod\.io$/i.test(location.hostname); }
  function isLoginPath(p) { return /(login|register|signin|sign-in|auth|oauth|logout|connect)/i.test(p); }
  function looksLoggedOut() {
    return !!(byText("Log in").length || byText("Login").length || byText("Sign in").length) &&
      !document.querySelector('a[href*="/me/"], a[href*="/u/"]');
  }

  function step() {
    if (captured) return;
    if (!auto) { setStatus(t.paused); return; }
    if (!isModio()) { setStatus(t.login); return; }
    var now = Date.now();
    var path = location.pathname;
    if (pathSince.path !== path) { pathSince = { path: path, at: now }; formFilledAt = 0; }

    if (isLoginPath(path)) { setStatus(t.login); return; }

    if (path.indexOf("/me/access") !== 0) {
      // Logged in somewhere else on mod.io (e.g. redirected home after login).
      if (now - pathSince.at < 1500) return;
      if (looksLoggedOut()) { setStatus(t.login); return; }
      var navs = +(sget("navs") || 0);
      if (navigating) return;
      if (navs < 4) {
        navigating = true;
        sset("navs", navs + 1);
        setStatus(t.goingAccess);
        location.href = ACCESS;
      } else setStatus(t.notFound);
      return;
    }
    if (!accessSince) accessSince = now;
    if (now - lastAction < 900) return; // let Vue re-render between actions

    // (3) Generate-token form is open.
    var name = document.querySelector('input[placeholder*="name for the token" i]');
    if (name && visible(name)) {
      if (sget("generated")) { setStatus(now - +sget("generated") > 12000 ? t.stuck : t.generating); return; }
      var modal = name;
      for (var up = 0; up < 12 && modal.parentElement; up++) {
        modal = modal.parentElement;
        if (findButton("Generate", modal)) break;
      }
      setStatus(t.filling);
      if (!formFilledAt) {
        if (!name.value) {
          var d = new Date();
          var p2 = function (n) { return ("0" + n).slice(-2); };
          // Second precision so several tokens created on the same day get unique names.
          setValue(name, "mint-refined " + d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()) +
            " " + p2(d.getHours()) + ":" + p2(d.getMinutes()) + ":" + p2(d.getSeconds()));
        }
        // mod.io requires at least one permission; "User actions" + Read scope
        // is the smallest grant. Write stays unticked.
        ensureChecked("User actions", "checkbox", modal);
        ensureChecked("1 Year", "radio", modal);
        formFilledAt = now;
        lastAction = now;
        return;
      }
      if (now - formFilledAt < 1200) return;
      var gen = findButton("Generate", modal);
      if (gen && !disabled(gen)) {
        sset("generated", now);
        lastAction = now;
        setStatus(t.generating);
        click(gen);
      }
      return;
    }

    // (2) Token list: open the Generate dialog (needs accepted API terms).
    var open = findButton("Generate token");
    if (open) {
      if (disabled(open)) {
        setStatus(t.terms, "warn");
        var terms = byText("Terms of Use")[0] || byText("API Access Terms")[0];
        var box = terms && (terms.closest("section, form, [class*=panel], [class*=card]") || terms.parentElement);
        highlight(box || open);
        return;
      }
      if (sget("generated")) { setStatus(t.stuck); return; }
      setStatus(t.openModal);
      lastAction = now;
      click(open);
      return;
    }

    // (1) API Access page: the tab is selected by the URL hash (#tokens), not
    // by clicking. Clicking the tab is only a fallback.
    if (location.hash !== "#tokens" && now - lastAction > 2000) {
      setStatus(t.openTab);
      lastAction = now;
      location.hash = "tokens";
      return;
    }
    var tab = findButton("Personal access tokens");
    if (tab && now - lastAction > 4000) {
      setStatus(t.openTab);
      lastAction = now;
      click(tab);
      return;
    }
    if (now - accessSince > 20000) setStatus(t.notFound);
  }

  // ---------------- banner (shadow DOM so the page's CSS can't touch it) ----------------
  var statusEl, toggleEl, host;
  function setStatus(text, tone) {
    if (!statusEl || statusEl.textContent === text) return;
    statusEl.textContent = text;
    statusEl.style.color = tone === "ok" ? "#16a34a" : tone === "warn" ? "#b45309" : "#334155";
  }
  function banner() {
    if (host || !document.body) return;
    host = document.createElement("div");
    host.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:2147483647;";
    var root = host.attachShadow({ mode: "closed" });
    root.innerHTML =
      "<style>" +
      '.c{font:13px/1.55 system-ui,"Microsoft YaHei",sans-serif;background:#fff;color:#0f172a;border:1px solid #e2e8f0;border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,.18);padding:14px 16px;width:340px}' +
      ".h{font-weight:600;margin-bottom:2px}.i{color:#64748b;font-size:12px}.st{margin-top:10px;font-weight:500}" +
      ".r{display:flex;gap:8px;margin-top:12px}" +
      "button{border:1px solid #e2e8f0;border-radius:8px;background:#fff;color:#0f172a;padding:5px 10px;font:inherit;font-size:12px;cursor:pointer}" +
      "button.p{background:#059669;border-color:#059669;color:#fff}" +
      '</style><div class="c"><div class="h"></div><div class="i"></div><div class="st"></div>' +
      '<div class="r"><button class="p go"></button><button class="tg"></button></div></div>';
    root.querySelector(".h").textContent = t.title;
    root.querySelector(".i").textContent = t.intro;
    var go = root.querySelector(".go");
    go.textContent = t.go;
    go.onclick = function () { location.href = ACCESS; };
    toggleEl = root.querySelector(".tg");
    toggleEl.textContent = auto ? t.pause : t.resume;
    toggleEl.onclick = function () {
      auto = !auto;
      sset("auto", auto ? "1" : "0");
      toggleEl.textContent = auto ? t.pause : t.resume;
      if (auto) sset("navs", 0);
      step();
    };
    statusEl = root.querySelector(".st");
    document.body.appendChild(host);
  }

  function tick() {
    banner();
    if (scan()) return;
    try { step(); } catch (e) {}
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", tick);
  else tick();
  setInterval(tick, 600);
})();
