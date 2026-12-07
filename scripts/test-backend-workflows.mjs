import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

async function load(file, dependencies, globals = {}) {
  const source = await readFile(new URL(file, import.meta.url), "utf8");
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const exports = {};
  vm.runInNewContext(code, {
    exports, ...globals,
    require(name) {
      if (!(name in dependencies)) throw new Error(`Unexpected dependency: ${name}`);
      return dependencies[name];
    },
  });
  return exports;
}

function harness() {
  const slots = [];
  let index = 0;
  let effects = [];
  let dirty = false;
  const react = {
    useState(initial) {
      const current = index++;
      if (!(current in slots)) slots[current] = initial;
      return [slots[current], (value) => {
        const next = typeof value === "function" ? value(slots[current]) : value;
        if (!Object.is(next, slots[current])) { slots[current] = next; dirty = true; }
      }];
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
    useMemo(callback) { return callback(); },
    useRef(initial) {
      const current = index++;
      if (!(current in slots)) slots[current] = { current: initial };
      return slots[current];
    },
  };
  let tree;
  async function render(component, props = {}) {
    for (let i = 0; i < 15; i++) {
      dirty = false;
      index = 0;
      effects = [];
      tree = component(props);
      effects.forEach((effect) => effect());
      await new Promise((resolve) => setImmediate(resolve));
      if (!dirty) return tree;
    }
    throw new Error("Component did not settle");
  }
  function find(node, predicate) {
    if (!node || typeof node !== "object") return undefined;
    if (Array.isArray(node)) return node.map((child) => find(child, predicate)).find(Boolean);
    if (predicate(node)) return node;
    return find(node.props?.children, predicate);
  }
  return { react, render, find: (predicate) => find(tree, predicate) };
}

const element = (type, props) => ({ type, props });
const jsx = { jsx: element, jsxs: element };
const icons = new Proxy({}, { get: (_, name) => String(name) });

test("admin edits from fresh detail and preserves fields omitted by the form", async () => {
  const ui = harness();
  const listed = { spaceId: "s1", providerId: "p1", providerBusinessName: "Provider", name: "Old", type: "STUDIO", address: "Old address", capacity: 2, status: "ACTIVE" };
  const latest = { ...listed, name: "Latest", address: "Latest address", description: "Existing details", hourlyRate: 300, conditionStatus: "DAMAGED", details: { artisticStyle: "Original" } };
  let fresh;
  let update;
  const validation = await load("../src/shared/utils/validation.ts", {});
  const { default: Page } = await load("../src/app/(admin)/spaces/page.tsx", {
    react: ui.react, "react/jsx-runtime": jsx, axios: { default: { isAxiosError: () => false } },
    "lucide-react": icons,
    "@/features/admin-space/api": {
      listAdminSpaces: async () => ({ items: [listed], totalItems: 1 }),
      getAdminSpaceById: async (_id, bypass) => { fresh = bypass; return latest; },
      updateAdminSpace: async (id, body) => { update = { id, body }; },
    },
    "@/features/admin-provider/api": { listAdminProviders: async () => ({ items: [{ providerId: "p1", businessName: "Provider" }] }) },
    "@/shared/components/AdminPagination": { AdminPagination: "pagination" },
    "@/shared/components/PageHeader": { PageHeader: "header" },
    "@/shared/providers/AdminLanguageProvider": { useAdminLanguage: () => ({ messages: { common: {} } }) },
    "@/shared/hooks/useSmartApiRevalidation": { useApiRevalidationVersion: () => 0 },
    "@/shared/components/ConfirmDeleteDialog": { ConfirmDeleteDialog: "confirm" },
    "@/shared/utils/validation": validation,
  });
  await ui.render(Page);
  ui.find((node) => node.type === "button" && node.props.title === "Edit space").props.onClick();
  await ui.render(Page);
  assert.equal(fresh, true);
  assert.ok(ui.find((node) => node.type === "input" && node.props.value === "Latest"));
  const nameInput = ui.find((node) => node.type === "input" && node.props.value === "Latest");
  nameInput.props.onChange({ target: { value: "Updated" } });
  await ui.render(Page);
  ui.find((node) => node.type === "form").props.onSubmit({ preventDefault() {} });
  await ui.render(Page);
  assert.equal(update.id, "s1");
  assert.equal(update.body.name, "Updated");
  assert.equal(update.body.description, "Existing details");
  assert.equal(update.body.providerId, "p1");
  assert.equal("hourlyRate" in update.body, false);
  assert.equal("details" in update.body, false);
  assert.equal("conditionStatus" in update.body, false);
});

test("admin detail fetch bypasses cache for edits", async () => {
  let options;
  const api = await load("../src/features/admin-space/api/index.ts", {
    "@/services/endpoints": { endpoints: { admin: { spaces: "/admin/spaces" } } },
    "@/services/httpClient": { httpClient: { get: async (_url, config) => { options = config; return { data: {} }; } } },
  });
  await api.getAdminSpaceById("s1", true);
  assert.equal(options.headers["X-Bypass-Cache"], "true");
});

test("booking actions follow backend flags and target the selected segment", async () => {
  const ui = harness();
  const booking = {
    bookingId: "booking", photographerName: "Photographer", spaceName: "Studio",
    packageName: null, bookingDate: "2026-12-07", startTime: "08:00", endTime: "10:00",
    status: "IN_PROGRESS", sessionStatus: "IN_PROGRESS", totalAmount: 100,
    createdAt: "2026-12-07T01:00:00Z", equipment: [],
  };
  const allocation = (scheduleId, status, canCheckIn, canCheckOut) => ({
    scheduleId, resourceType: "STUDIO", resourceId: scheduleId, resourceName: scheduleId,
    status, quantity: 1, startAt: "2026-12-07T01:00:00Z", endAt: "2026-12-07T02:00:00Z",
    canCheckIn, canCheckOut,
  });
  let allocations = [allocation("old", "COMPLETED", false, false), allocation("current", "IN_PROGRESS", false, true)];
  let version = 0;
  let checkOut;
  const page = { items: [booking], totalItems: 1 };
  const { default: Page } = await load("../src/app/(provider)/provider/reservations/page.tsx", {
    react: ui.react, "react/jsx-runtime": jsx, axios: { default: { isAxiosError: () => false } },
    "@/shared/components/PageHeader": { PageHeader: "header" },
    "@/shared/components/Pagination": { Pagination: "pagination" },
    "@/features/reservation/api": {
      listProviderBookings: async () => page,
      getProviderBooking: async () => booking,
      listProviderBookingAllocations: async () => allocations,
      checkOutProviderBookingSegment: async (id, schedule) => { checkOut = { id, schedule }; },
    },
    "@/features/provider-space/api": {},
    "@/shared/providers/ProviderLanguageProvider": { useProviderLanguage: () => ({ messages: {
      common: {}, reservations: { checkIn: "Check in", checkOut: "Check out", confirmCheckOut: "Confirm" },
    } }) },
    "@/shared/hooks/useSmartApiRevalidation": { useApiRevalidationVersion: () => version },
    "@/shared/utils/scheduleTimezone": {
      formatVietnamDateTime: (value) => value, formatUtcIsoWindowLocal: () => "window",
      utcIsoToLocalParts: () => null,
    },
  }, { window: { confirm: () => true } });
  await ui.render(Page);
  ui.find((node) => node.type === "button" && node.props.children === "View").props.onClick();
  await ui.render(Page);
  assert.equal(ui.find((node) => node.type === "button" && node.props.children === "Check in"), undefined);
  ui.find((node) => node.type === "button" && node.props.children === "Check out").props.onClick();
  await ui.render(Page);
  assert.equal(checkOut.id, "booking");
  assert.equal(checkOut.schedule, "current");
  allocations = [allocation("next", "CONFIRMED", true, false)];
  version++;
  await ui.render(Page);
  assert.ok(ui.find((node) => node.type === "button" && node.props.children === "Check in"));
  assert.equal(ui.find((node) => node.type === "button" && node.props.children === "Check out"), undefined);
});

test("provider can submit a space condition and clear its note", async () => {
  const ui = harness();
  const validation = await load("../src/shared/utils/validation.ts", {});
  const { CreativeSpaceModal } = await load("../src/features/provider-space/components/CreativeSpaceModal.tsx", {
    react: ui.react, "react/jsx-runtime": jsx, "lucide-react": icons,
    "@/shared/components/ResolvedImage": { ResolvedImage: "image" },
    "@/shared/utils/imageUpload": {},
    "@/shared/utils/validation": validation,
  });
  let submitted;
  const props = {
    open: true, mode: "edit", onClose() {}, onSubmit: (data) => { submitted = data; },
    space: {
      name: "Studio", type: "STUDIO", address: "Address 123", capacity: 2,
      hourlyRate: 500, description: "", status: "INACTIVE", conditionStatus: "DAMAGED", statusNote: "Old note",
      details: { lengthM: 2, widthM: 3, heightM: 4, artisticStyle: "", supportedProcesses: "", amenities: [], operatingHours: "" },
    },
  };
  await ui.render(CreativeSpaceModal, props);
  ui.find((node) => node.type === "select" && node.props.id === "space-condition").props.onChange({ target: { value: "GOOD" } });
  ui.find((node) => node.type === "input" && node.props.value === "Old note").props.onChange({ target: { value: "" } });
  await ui.render(CreativeSpaceModal, props);
  ui.find((node) => node.type === "form").props.onSubmit({ preventDefault() {} });
  assert.equal(submitted.conditionStatus, "GOOD");
  assert.equal(submitted.statusNote, "");
  assert.equal(submitted.status, "INACTIVE");
});
