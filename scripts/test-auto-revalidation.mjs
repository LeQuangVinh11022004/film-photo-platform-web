import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

async function loadModule(path, globals) {
  const source = await readFile(new URL(path, import.meta.url), "utf8");
  const javascript = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const exports = {};
  vm.runInNewContext(javascript, { exports, ...globals });
  return exports;
}

test("automatically applies changed data only while the route is active", async () => {
  const listeners = new Map();
  const state = { version: 0, visible: "visible", online: true };
  let interval;
  let resolveCheck;
  let calls = 0;
  let effect;
  const window = {
    setInterval(callback, delay) {
      assert.equal(delay, 45_000);
      interval = callback;
      return 1;
    },
    clearInterval() { interval = undefined; },
    addEventListener(name, callback) { listeners.set(name, callback); },
    removeEventListener(name) { listeners.delete(name); },
  };
  const document = {
    get visibilityState() { return state.visible; },
    addEventListener(name, callback) { listeners.set(name, callback); },
    removeEventListener(name) { listeners.delete(name); },
  };
  const react = {
    createContext: () => ({}),
    useContext: () => 0,
    useState: () => [state.version, (update) => { state.version = update(state.version); }],
    useEffect: (callback) => { effect = callback; },
  };
  const hookModule = await loadModule("../src/shared/hooks/useSmartApiRevalidation.ts", {
    require(name) {
      if (name === "react") return react;
      if (name === "@/services/httpClient") return {
        revalidateActiveRouteData(path) {
          assert.equal(path, "/provider/community");
          calls += 1;
          return new Promise((resolve) => { resolveCheck = resolve; });
        },
      };
      throw new Error(`Unexpected dependency: ${name}`);
    },
    window,
    document,
    navigator: { get onLine() { return state.online; } },
    console,
  });
  hookModule.useSmartApiRevalidation("/provider/community");
  const cleanup = effect();
  assert.equal(calls, 1);
  resolveCheck({ changed: false });
  await new Promise((resolve) => setImmediate(resolve));

  state.visible = "hidden";
  interval();
  assert.equal(calls, 1);
  state.visible = "visible";
  state.online = false;
  listeners.get("online")();
  assert.equal(calls, 1);
  state.online = true;
  listeners.get("online")();
  interval();
  assert.equal(calls, 2);
  resolveCheck({ changed: true });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(state.version, 1);

  interval();
  resolveCheck({ changed: false });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(state.version, 1);

  interval();
  cleanup();
  resolveCheck({ changed: true });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(state.version, 1);
  assert.equal(interval, undefined);
  assert.equal(listeners.size, 0);
});

test("revalidates every cached route target and ignores responses superseded by mutations", async () => {
  const window = { location: { pathname: "/provider/equipment" } };
  const cache = await loadModule("../src/services/apiCache.ts", { window, Date, console });
  const response = (value) => ({ data: { value }, config: { url: "/provider/equipment" } });
  for (let index = 0; index < 7; index += 1) {
    cache.setCachedApiResponse(`anon::/provider/equipment/${index}`, response(index), 30_000, { url: `/provider/equipment/${index}` });
  }
  const targets = cache.getActiveRouteCacheTargets("/provider/equipment");
  assert.equal(targets.length, 7);
  const key = "anon::/provider/equipment/0";
  const target = targets.find((item) => item.key === key);
  cache.invalidateCacheForMutation("/provider/equipment");
  assert.equal(cache.updateCachedEntryAndCheckChanged(key, response("stale"), 30_000, undefined, target.fingerprint), false);
  assert.equal(cache.getCachedApiResponse(key), null);

  cache.setCachedApiResponse(key, response("old"), 30_000, { url: "/provider/equipment/0" });
  const oldFingerprint = cache.getActiveRouteCacheTargets("/provider/equipment")[0].fingerprint;
  cache.setCachedApiResponse(key, response("new"), 30_000, { url: "/provider/equipment/0" });
  assert.equal(cache.updateCachedEntryAndCheckChanged(key, response("stale"), 30_000, undefined, oldFingerprint), false);
  assert.equal(cache.getCachedApiResponse(key).data.value, "new");
});
