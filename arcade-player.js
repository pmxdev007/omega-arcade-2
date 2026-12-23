/* Omega Arcade player login for games.

   Easiest way, for a game with a name box:
     <script src="arcade-player.js"></script>
     <input id="name" data-arcade-name>
   The box is filled in and locked when the player is logged in, and gets a login button when not.

   With code:
     await OmegaArcade.ready
     OmegaArcade.player            { id, name, display } or null; admin: true for the arcade's owner
     OmegaArcade.login()           opens the login; call it from a click
     OmegaArcade.onChange(fn)      runs when somebody logs in or out
   Multiplayer, so nobody can fake a name:
     pass = await OmegaArcade.pass(myConnectionId)            the player joining sends this
     who  = await OmegaArcade.verify(pass, theirConnectionId) the host checks it: { id, name, display, admin } or null */
(() => {
  "use strict"; if (globalThis.OmegaArcade) return;
  const SERVER = "https://omega-arcade.fun", GITHUB = "https://pmxdev007.github.io", REPO = GITHUB + "/omega-arcade-2/", here = globalThis.location, origin = here?.origin || "";
  const fun = /^https:\/\/[a-z0-9-]+\.omega-arcade\.fun$/.test(origin), git = origin === GITHUB && here.pathname.startsWith("/omega-arcade-2/"), home = fun ? SERVER + "/" : git ? REPO : "";
  const file = git ? decodeURIComponent(here.pathname.split("/").pop()).toLowerCase() : "", slug = fun ? here.hostname.split(".")[0] : file.replace(/\.html?$/, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  const heard = new Set(); let key = null, waiting = 0, none = 0;
  /* the server's public key, or null while the server is not up */
  async function getKey() {
    if (Date.now() - none < 6e4) return null;
    key ||= patient(signal => fetch(SERVER + "/api/key", { signal }).then(r => { if (!r.ok) throw new Error("no key"); return r.json(); })).then(k => crypto.subtle.importKey("jwk", k, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]));
    try { return await key; } catch { key = null; none = Date.now(); return null; }
  }
  /* a game that is busy loading can run out the clock on an answer that already arrived, so ask again before giving up */
  const patient = async f => { for (let i = 0; ; i++) try { return await f(AbortSignal.timeout?.(15000)); } catch (e) { if (i === 2) throw e; await new Promise(r => setTimeout(r, 400)); } };
  const ask = aim => patient(async signal => {
    const q = aim ? "for=" + encodeURIComponent(aim) : "", o = { cache: "no-store", signal };
    if (fun) return (await fetch("/_arcade/me?" + q, o)).json();
    let u = null; try { u = JSON.parse(localStorage.getItem("oa2.user")); } catch {} if (!u?.id) return { player: null };
    if (!u.token) return { player: { id: u.id, name: u.name, display: u.name } };      /* logged in, but the arcade server is not up yet: a name without proof */
    return (await fetch(`${SERVER}/api/player?game=${encodeURIComponent(file)}&${q}`, { ...o, headers: { Authorization: "Bearer " + u.token } })).json();
  });
  async function refresh() {
    if (!home) return; let p; try { p = (await ask()).player || null; } catch { return; }       /* no connection: keep what we knew */
    const old = A.player; A.player = p; if (p) clearInterval(waiting); if (old?.id !== p?.id || old?.name !== p?.name || old?.admin !== p?.admin) for (const f of heard) try { f(p); } catch (e) { console.error(e); }
  }
  const bytes = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
  const A = globalThis.OmegaArcade = {
    player: null, canLogin: !!home, refresh, onChange(f) { heard.add(f); return () => heard.delete(f); },
    login() { if (!home) return false; window.open(home + "#login", "_blank"); clearInterval(waiting); let n = 0; waiting = setInterval(() => { if (++n > 200) clearInterval(waiting); else refresh(); }, 3000); return true; },
    async pass(aim) { if (!A.player || !aim) return null; try { return (await ask(String(aim))).pass || null; } catch { return null; } },
    /* false while the arcade server is not up, so names can't be proven yet */
    async canVerify() { return !!await getKey(); },
    async verify(pass, aim) {
      try {
        if (typeof pass !== "string" || pass.length > 1500) return null; const [body, sig] = pass.split("."), d = JSON.parse(new TextDecoder().decode(bytes(body)));
        if (d.for !== String(aim) || d.game !== slug || !(d.exp > Date.now() - 6e4)) return null;      /* a minute of slack for clocks that run fast */
        const k = await getKey(); if (!k) return null;
        return await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, k, bytes(sig), new TextEncoder().encode(body)) ? { id: d.id, name: d.name, display: d.display, admin: d.admin === true } : null;
      } catch { return null; }
    },
    /* turn a normal name box into the arcade login */
    attach(input) {
      if (!home || input.dataset.arcadeReady) return; input.dataset.arcadeReady = "1"; const b = document.createElement("button"); b.type = "button"; b.textContent = "Log in with Omega Arcade"; b.className = "arcade-login"; b.style.cssText = "display:block;margin-top:8px;padding:9px 14px;border:0;background:#2ff3d0;color:#02120f;font:600 14px/1.2 system-ui,sans-serif;cursor:pointer"; b.onclick = () => A.login(); input.after(b);
      const show = p => { b.hidden = !!p; b.style.display = p ? "none" : "block"; if (p) { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, input.maxLength > 0 ? p.name.slice(0, input.maxLength) : p.name); input.dispatchEvent(new Event("input", { bubbles: true })); input.dispatchEvent(new Event("change", { bubbles: true })); } input.readOnly = !!p; input.title = p ? "Your Omega Arcade name" : ""; };
      A.ready.then(() => show(A.player)); heard.add(show);
    },
  };
  A.ready = refresh();
  if (home) { addEventListener("focus", refresh); addEventListener("storage", e => { if (e.key === "oa2.user") refresh(); }); const scan = () => document.querySelectorAll("input[data-arcade-name]").forEach(A.attach); document.readyState === "loading" ? addEventListener("DOMContentLoaded", scan) : scan(); }
})();
