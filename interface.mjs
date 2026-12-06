const owned = "data-source-capsules-mod";
const online = 'button[data-home-group="online"],button[data-bravais-tab="online"]';
const compact = '[data-testid="home-tabs-menu"]';
const row = '[class~="group/queue-row"]';
const foliaCheck = 'button[data-settings-row="showHomeTabFolia"]';
const relevant = [online, compact, row, foliaCheck].join(",");
const hidden = "data-source-capsules-hidden";

export function mountEnhancements(host) {
  let frame = 0, stopped = false, pending = null;
  const sheet = document.createElement("style");
  sheet.textContent = "[" + hidden + "]{display:none!important}[data-source-pin-options],[data-source-pin-options]>[role=group]{display:contents}";
  document.head.append(sheet);
  function schedule() {
    if (!frame && !stopped) frame = requestAnimationFrame(render);
  }
  const mounts = new Map();
  function syncSettings(providers) {
    for (const [group,mount] of mounts) {
      if (!group.isConnected || !group.contains(mount.container) || !group.querySelector(foliaCheck)) {
        mount.view.dispose(); mount.container.remove(); mounts.delete(group);
      }
    }
    for (const button of document.querySelectorAll(foliaCheck)) {
      const group = button.parentElement;
      if (!group?.querySelector('button[data-settings-row="showHomeTabLocal"]')) continue;
      let mount = mounts.get(group);
      if (!mount) {
        const container = document.createElement("span");
        container.setAttribute("data-source-pin-options","");
        group.append(container);
        mount = {container,view:host.mountChecks(container),signature:null};
        mounts.set(group,mount);
      }
      const signature = JSON.stringify(providers.map(p => [p.providerId,p.displayName,p.shortName,p.pinned]));
      if (signature !== mount.signature) {
        mount.signature = signature;
        mount.view.update(providers);
      }
    }
  }
  function cancel() { pending = null; }
  // Grid, Bravais and mod home pages receive the mounted account controller
  // as a component prop in 0.8.2. Its requestSwitch performs Folia's cleanup,
  // remembers the provider and refreshes the account without opening a dialog.
  function accountFor(anchor) {
    for (const el of [anchor,document.querySelector('[data-library-home="bravais"]')]) {
      if (!el) continue;
      const key = Object.keys(el).find(name => name.startsWith("__reactFiber$"));
      for (let fiber = el[key]; fiber; fiber = fiber.return) {
        const account = fiber.memoizedProps?.account;
        if (typeof account?.requestSwitch === "function") return account;
      }
    }
  }
  async function request(provider, anchor) {
    if (pending?.id === provider.providerId) return;
    const token = pending = {id:provider.providerId,anchor};
    try {
      const result = await accountFor(anchor)?.requestSwitch(token.id);
      if (pending !== token || stopped) return;
      if (result?.status !== "switched") { cancel(); host.switchError(); return; }
      advance(host.providers());
    } catch {
      if (pending === token && !stopped) { cancel(); host.switchError(); }
    }
  }
  function advance(providers) {
    if (!pending) return;
    const {id,anchor} = pending;
    const provider = providers.find(p => p.providerId === id);
    if (!provider?.pinned) { cancel(); return; }
    if (provider.selected) {
      cancel();
      if (anchor.isConnected) anchor.click();
      else document.querySelector(online)?.click();
    }
  }
  function addCapsules(anchor, providers, used, concealed) {
    const parent = anchor.parentElement;
    const group = parent.tagName === "SPAN" ? parent : anchor;
    const nav = group.parentElement;
    const active = providers.find(p => p.selected);
    if (!active?.pinned) { group.setAttribute(hidden,""); concealed.add(group); }
    let preceding = null, following = group;
    const activeIndex = providers.indexOf(active);
    for (const [index,provider] of providers.entries()) {
      if (!provider.pinned || provider.selected) continue;
      const id = provider.providerId;
      const label = provider.shortName || provider.displayName || id;
      if (nav.querySelector('[data-home-group="source-'+CSS.escape(id)+'"],[data-bravais-tab="source-'+CSS.escape(id)+'"]')) continue;
      let button = nav.querySelector('button['+owned+'="'+CSS.escape(id)+'"]');
      if (!button) {
        button = document.createElement("button");
        button.type = "button";
        button.setAttribute(owned, id);
      }
      if (button.textContent !== label) button.textContent = label;
      button.disabled = !provider.configured;
      button.title = provider.configured ? label : label + "（当前不可用）";
      button.className = anchor.className.replace(/\bis-active\b/g, "").trim();
      button.style.cssText = "background:transparent;color:inherit;opacity:.72;font-weight:500;white-space:nowrap;cursor:pointer";
      if (anchor.getAttribute("role") === "tab") {
        button.setAttribute("role","tab"); button.setAttribute("aria-selected","false");
      }
      button.onclick = () => request(provider, anchor);
      if (index < activeIndex) {
        if (preceding) {
          if (preceding.nextElementSibling !== button) preceding.after(button);
        } else if (button.parentElement !== nav || !(button.compareDocumentPosition(group) & Node.DOCUMENT_POSITION_FOLLOWING)) group.before(button);
        preceding = button;
      } else {
        if (following.nextElementSibling !== button) following.after(button);
        following = button;
      }
      used.add(button);
    }
  }
  function addCover(container, used) {
    const button = container.querySelector(':scope > button[data-active]');
    const ordinal = button?.children[1];
    const match = /^#(\d+)$/.exec(ordinal?.textContent.trim() || "");
    if (!match) return;
    let box = button.querySelector('['+owned+'="cover"]');
    const after = ordinal.nextElementSibling;
    if (after && after !== box && after.getAttribute("aria-hidden") === "true") return;
    if (!box) {
      box = document.createElement("span");
      box.setAttribute(owned, "cover");
      box.setAttribute("aria-hidden","true");
      box.style.cssText = "position:relative;display:inline-grid;place-items:center;overflow:hidden;width:32px;height:32px;flex:0 0 32px;margin-right:3px;border-radius:5px;background:var(--st-fill);box-shadow:inset 0 0 0 1px var(--st-line2);pointer-events:none";
      box.textContent = "♪";
      ordinal.after(box);
    }
    used.add(box);
    const src = host.cover(Number(match[1]) - 1) || "";
    if ((box.dataset.src || "") === src) return;
    box.dataset.src = src;
    box.querySelector("img")?.remove();
    if (!src) return;
    const img = document.createElement("img");
    img.alt = ""; img.draggable = false; img.decoding = "async"; img.referrerPolicy = "no-referrer";
    img.style.cssText = "position:absolute;inset:0;width:100%;height:100%;object-fit:cover";
    img.addEventListener("error", () => img.remove(), {once:true});
    img.src = src; box.append(img);
  }
  function render() {
    frame = 0;
    if (stopped) return;
    const prefs = host.prefs(), used = new Set(), concealed = new Set();
    if (mounts.size || document.querySelector(foliaCheck)) syncSettings(host.providers());
    if (prefs.capsules !== false) {
      const anchors = [...document.querySelectorAll(online)];
      const menu = document.querySelector(compact);
      if (anchors.length || menu || pending) {
        const list = host.providers();
        const active = list.find(p => p.selected);
        if (menu && active) {
          const native = Array.from(menu.querySelectorAll('button:not(['+owned+'])')).find(b => [active.shortName,active.displayName].includes(b.getAttribute("aria-label")));
          if (native) anchors.push(native);
        }
        for (const anchor of anchors) addCapsules(anchor, list, used, concealed);
        advance(list);
      }
    } else cancel();
    if (prefs.covers !== false) document.querySelectorAll(row).forEach(el => addCover(el, used));
    document.querySelectorAll("["+owned+"]").forEach(el => { if (!used.has(el)) el.remove(); });
    document.querySelectorAll("["+hidden+"]").forEach(el => { if (!concealed.has(el)) el.removeAttribute(hidden); });
  }
  const observer = new MutationObserver(records => {
    for (const r of records) {
      const el = r.target.nodeType === 1 ? r.target : r.target.parentElement;
      if (!el || el.closest("["+owned+"]")) continue;
      if (el.closest(relevant) || [...r.addedNodes, ...r.removedNodes].some(n => n.nodeType === 1 && !n.hasAttribute(owned) && (n.matches(relevant) || n.querySelector(relevant)))) {
        schedule(); return;
      }
    }
  });
  observer.observe(document.body, {subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:["aria-selected","aria-current","data-active"]});
  const offs = host.listen(schedule);
  schedule();
  return () => {
    stopped = true; cancel(); observer.disconnect(); cancelAnimationFrame(frame);
    offs.forEach(off => off?.());
    document.querySelectorAll("["+owned+"]").forEach(el => el.remove());
    document.querySelectorAll("["+hidden+"]").forEach(el => el.removeAttribute(hidden));
    for (const {view,container} of mounts.values()) { view.dispose(); container.remove(); }
    mounts.clear(); sheet.remove();
  };
}
