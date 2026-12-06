import { mountEnhancements } from "./interface.mjs";

export default async function activate(folium) {
  if (folium.env.context !== "main") return;
  if (folium.host.folia !== "0.8.2") throw Error("此版本适用于 Folia 0.8.2。");
  const asset = name => new URL("./assets/" + name, document.baseURI).href;
  const [kit, playback, covers, locale, sourceStates, registry, omni] = await Promise.all([
    import(asset("kit-aPl166Ug.js")),
    import(asset("usePlaybackStore-DJtC5D2M.js")),
    import(asset("coverUrl-BWd-u1LS.js")),
    import(asset("noLyricLines-9PGjVfjx.js")),
    import(asset("paramStore-RKSY9PSR.js")),
    import(asset("providerRegistry-C2PueBVL.js")), import(asset("omni-D4J3aTd5.js"))
  ]);
  const settings = folium.registries.settingsSections.register({
    id: "appearance", label: "入口与封面",
    settings: [
      {key:"capsules", type:"boolean", label:"首页显示音源胶囊", defaultValue:true},
      {key:"covers", type:"boolean", label:"队列显示歌曲封面", defaultValue:true}
    ]
  });
  const pinKey = id => "s" + Array.from(new TextEncoder().encode(id), byte => byte.toString(16).padStart(2,"0")).join("");
  let enabled = [], pins = null, stopPins = null, signature, refresh = () => {};
  function applySources(snapshot) {
    if (!Array.isArray(snapshot?.sources)) return;
    const rows = new Map(snapshot.sources.filter(row => row.state === "enabled").map(row => [row.sourceId,row]));
    const catalog = new Map(folium.omni.listProviders().map(p => [p.providerId,p]));
    enabled = registry.p([...rows.keys()]).map(id => {
      const name = rows.get(id).name, lang = locale.Ji.language || "zh-CN";
      const localized = typeof name === "string" ? name : name?.[lang] || name?.[lang.split("-")[0]] || name?.["zh-CN"] || name?.en;
      return {id, name:localized || catalog.get(id)?.displayName || id};
    });
    const next = JSON.stringify(enabled);
    if (next !== signature) {
      signature = next;
      stopPins?.();
      // Keep the settings scope used by 1.1.0 so explicit choices survive an update.
      const fields = enabled.map(({id,name}) => ({key:pinKey(id), type:"boolean", label:name, defaultValue:false}));
      pins = sourceStates.t("settings:" + folium.modId + ":pinned-sources", locale.p(fields, folium.modId));
      stopPins = pins.onChange(() => refresh());
    }
    refresh();
  }
  let latest = null;
  const onSources = snapshot => { latest = snapshot; applySources(snapshot); };
  const offSources = sourceStates.q(onSources);
  const initial = await sourceStates.g();
  if (!latest) onSources(initial);
  const offRegistry = registry.m(() => { if (latest) applySources(latest); });
  const stop = mountEnhancements({
    prefs: () => settings.settings.get(),
    providers: () => {
      const catalog = new Map(folium.omni.listProviders().map(p => [p.providerId,p]));
      const values = pins?.get() || {};
      return enabled.map(({id,name}) => ({shortName:name,providerId:id,...catalog.get(id),pinned:values[pinKey(id)] === true}));
    },
    mountChecks(container) {
      const root = locale.ls().createRoot(container);
      return {
        update(providers) {
          const items = providers.map(p => ({
            id:"pin-source-" + p.providerId, label:p.displayName || p.shortName || p.providerId,
            checked:p.pinned, onChange:value => pins.set({[pinKey(p.providerId)]:value})
          }));
          root.render(locale.cs().jsx(kit.P,{items}));
        },
        dispose:() => root.unmount()
      };
    },
    switchError: () => folium.ui.toast("音源切换未完成，请重新打开首页后再试。",{type:"error"}),
    cover(index) {
      const song = playback.D.getState().playQueue[index];
      const src = song && playback.L(playback.W(song));
      return src ? covers.a(src, 96) : "";
    },
    listen(schedule) {
      refresh = schedule;
      return [
        settings.settings.onChange(schedule), omni.F.subscribe(schedule),
        folium.events.on("account.changed", schedule),
        folium.events.on("playback.queueChanged", schedule)
      ];
    }

  });
  return () => { offSources(); offRegistry(); stopPins?.(); stop(); settings.unregister(); };
}
