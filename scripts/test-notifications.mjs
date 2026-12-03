import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

async function load(file, dependencies, globals = {}) {
  const source = await readFile(new URL(file, import.meta.url), "utf8");
  const javascript = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const exports = {};
  vm.runInNewContext(javascript, {
    exports,
    ...globals,
    require(name) {
      if (!(name in dependencies)) throw new Error(`Unexpected dependency: ${name}`);
      return dependencies[name];
    },
  });
  return exports;
}

test("notification API uses authenticated client with fresh reads and backend routes", async () => {
  const calls = [];
  const api = await load("../src/features/notification/api.ts", {
    "@/services/endpoints": { endpoints: { notifications: "/notifications" } },
    "@/services/httpClient": { httpClient: {
      get: async (url, config) => {
        calls.push({ method: "GET", url, config });
        return { data: url.endsWith("unread-count") ? { unreadCount: 3 } : { items: [] } };
      },
      patch: async (url) => { calls.push({ method: "PATCH", url }); },
    } },
  });
  assert.equal((await api.getNotifications(2)).items.length, 0);
  assert.equal(await api.getUnreadNotificationCount(), 3);
  await api.markNotificationRead("id/value");
  await api.markAllNotificationsRead();
  assert.equal(calls[0].url, "/notifications");
  assert.equal(calls[0].config.params.page, 2);
  assert.equal(calls[0].config.params.pageSize, 20);
  assert.equal(calls[0].config.headers["X-Bypass-Cache"], "true");
  assert.equal(calls[1].config.headers["X-Bypass-Cache"], "true");
  assert.deepEqual(calls.map(({ method, url }) => `${method} ${url}`), [
    "GET /notifications", "GET /notifications/unread-count",
    "PATCH /notifications/id%2Fvalue/read", "PATCH /notifications/read-all",
  ]);
});

test("inbox polls, paginates, marks read and retains mutation errors", async () => {
  const slots = [];
  let index = 0;
  let dirty = false;
  let effects = [];
  let timer;
  let pageRequests = [];
  let unread = 2;
  let failMutation = false;
  let delayedResponse;
  const react = {
    useState(initial) {
      const current = index++;
      if (!(current in slots)) slots[current] = initial;
      return [slots[current], (value) => {
        const next = typeof value === "function" ? value(slots[current]) : value;
        if (!Object.is(next, slots[current])) { slots[current] = next; dirty = true; }
      }];
    },
    useRef(initial) {
      const current = index++;
      if (!(current in slots)) slots[current] = { current: initial };
      return slots[current];
    },
    useEffect(callback, dependencies) {
      const current = index++;
      const previous = slots[current];
      if (!previous || dependencies.some((value, i) => !Object.is(value, previous.dependencies[i]))) {
        effects.push(() => {
          previous?.cleanup?.();
          slots[current] = { dependencies, cleanup: callback() };
        });
      }
    },
  };
  const item = (id, isRead = false) => ({ notificationId: id, title: id, message: "Message", isRead, createdAt: "2026-01-01T00:00:00Z" });
  const api = {
    getUnreadNotificationCount: async () => unread,
    getNotifications: async (page) => {
      pageRequests.push(page);
      if (delayedResponse) {
        const response = delayedResponse;
        delayedResponse = undefined;
        return response;
      }
      return { items: [item(`item-${page}`, unread === 0)], page, pageSize: 20, totalItems: 21, totalPages: 2, unreadCount: unread };
    },
    markNotificationRead: async () => { if (failMutation) throw new Error("failed"); unread -= 1; },
    markAllNotificationsRead: async () => { unread = 0; },
  };
  const element = (type, props) => ({ type, props });
  const { NotificationInbox } = await load("../src/shared/components/NotificationInbox.tsx", {
    react,
    "react/jsx-runtime": { jsx: element, jsxs: element },
    "lucide-react": { Bell: "bell-icon" },
    "@/features/notification/api": api,
    "@/shared/utils/scheduleTimezone": { formatVietnamDateTime: () => "Vietnam time" },
  }, {
    document: { visibilityState: "visible", addEventListener() {}, removeEventListener() {} },
    navigator: { onLine: true },
    window: { setInterval(callback) { timer = callback; return 1; }, clearInterval() {}, addEventListener() {}, removeEventListener() {} },
    console: { error() {} },
  });
  let tree;
  async function settle() {
    for (let i = 0; i < 10; i += 1) {
      dirty = false;
      index = 0;
      effects = [];
      tree = NotificationInbox({ locale: "en" });
      effects.forEach((effect) => effect());
      await new Promise((resolve) => setImmediate(resolve));
      if (!dirty) return;
    }
    throw new Error("Notification component did not settle");
  }
  function find(node, predicate) {
    if (!node || typeof node !== "object") return undefined;
    if (Array.isArray(node)) return node.map((child) => find(child, predicate)).find(Boolean);
    if (predicate(node)) return node;
    return find(node.props?.children, predicate);
  }
  const button = (text) => find(tree, (node) => node.type === "button" && node.props.children === text);

  await settle();
  assert.match(find(tree, (node) => node.type === "button").props["aria-label"], /2 unread/);
  unread = 3;
  timer();
  await settle();
  assert.match(find(tree, (node) => node.type === "button").props["aria-label"], /3 unread/);
  find(tree, (node) => node.type === "button").props.onClick();
  await settle();
  assert.equal(pageRequests.at(-1), 1);
  button("Next").props.onClick();
  await settle();
  assert.equal(pageRequests.at(-1), 2);
  button("Mark as read").props.onClick();
  await settle();
  assert.match(find(tree, (node) => node.type === "button").props["aria-label"], /2 unread/);
  assert.equal(pageRequests.at(-1), 2);
  failMutation = true;
  button("Mark as read").props.onClick();
  await settle();
  assert.ok(find(tree, (node) => node.props?.role === "alert"));
  failMutation = false;
  let resolveOldResponse;
  delayedResponse = new Promise((resolve) => { resolveOldResponse = resolve; });
  timer();
  button("Mark all as read").props.onClick();
  await settle();
  assert.match(find(tree, (node) => node.type === "button").props["aria-label"], /0 unread/);
  assert.equal(find(tree, (node) => node.props?.role === "alert"), undefined);
  resolveOldResponse({ items: [item("stale")], page: 2, pageSize: 20, totalItems: 21, totalPages: 2, unreadCount: 2 });
  await settle();
  assert.match(find(tree, (node) => node.type === "button").props["aria-label"], /0 unread/);
  assert.equal(find(tree, (node) => node.type === "h3" && node.props.children === "stale"), undefined);
});
