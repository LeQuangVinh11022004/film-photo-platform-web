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
      if (!(current in slots)) slots[current] = typeof initial === "function" ? initial() : initial;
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

// The shared Button helper renders as "button"; modal wrappers render as "div".
const sharedComponents = {
  Button: "button",
  ModalActions: "div",
  ModalFooter: "div",
};

test("admin space details load fresh data and status actions update the listing", async () => {
  const ui = harness();
  const { adminMessages } = await load("../src/shared/i18n/adminMessages.ts", {});
  const listed = { spaceId: "s1", providerId: "p1", providerBusinessName: "Provider", name: "Old", type: "STUDIO", address: "Old address", capacity: 2, status: "ACTIVE" };
  const latest = { ...listed, name: "Latest", address: "Latest address", description: "Existing details" };
  let fresh;
  let toggled;
  const { default: Page } = await load("../src/app/(admin)/spaces/page.tsx", {
    react: ui.react, "react/jsx-runtime": jsx, axios: { default: { isAxiosError: () => false } },
    "lucide-react": icons,
    "@/features/admin-space/api": {
      listAdminSpaces: async () => ({ items: [listed], totalItems: 1 }),
      getAdminSpaceById: async (_id, bypass) => { fresh = bypass; return latest; },
      updateAdminSpaceStatus: async (id, status) => {
        toggled = { id, status };
        return { ...latest, status };
      },
    },
    "@/features/admin-provider/api": { listAdminProviders: async () => ({ items: [{ providerId: "p1", businessName: "Provider" }] }) },
    "@/shared/components/AdminPagination": { AdminPagination: "pagination" },
    "@/shared/components/Button": sharedComponents,
    "@/shared/components/PageHeader": { PageHeader: "header" },
    "@/shared/providers/AdminLanguageProvider": { useAdminLanguage: () => ({ messages: adminMessages.en }) },
    "@/shared/hooks/useSmartApiRevalidation": { useApiRevalidationVersion: () => 0 },
  });
  await ui.render(Page);
  const view = ui.find((node) => node.type === "button" && Array.isArray(node.props.children) && node.props.children.includes(adminMessages.en.spaces.actions.view));
  view.props.onClick();
  await ui.render(Page);
  assert.equal(fresh, true);
  assert.equal(ui.find((node) => node.type === "h2" && node.props.children === "Latest")?.props.children, "Latest");
  assert.equal(ui.find((node) => node.type === "dd" && node.props.children === "Latest address")?.props.children, "Latest address");
  const suspend = ui.find((node) => node.type === "button" && Array.isArray(node.props.children) && node.props.children.includes(adminMessages.en.spaces.actions.suspend));
  await suspend.props.onClick();
  await ui.render(Page);
  assert.deepEqual(toggled, { id: "s1", status: "INACTIVE" });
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
  const page = { items: [booking], totalItems: 1, totalPages: 1 };
  let dynamicIndex = 0;
  const { default: Page } = await load("../src/app/(provider)/provider/reservations/page.tsx", {
    react: ui.react, "react/jsx-runtime": jsx, axios: { default: { isAxiosError: () => false } },
    "next/dynamic": { default: () => dynamicIndex++ === 0 ? "details-modal" : "no-show-modal" },
    "lucide-react": icons,
    "@/shared/components/PageHeader": { PageHeader: "header" },
    "@/shared/components/Pagination": { Pagination: "pagination" },
    "@/shared/components/Button": sharedComponents,
    "@/features/provider-reservation/api": {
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
      formatDisplayDateTime: (value) => value, formatDisplayDateTimeRange: () => "window",
      parseUtcIsoDate: (value) => new Date(value),
    },
  }, { window: { confirm: () => true, setInterval: () => 1, clearInterval() {} } });
  await ui.render(Page);
  ui.find((node) => node.type === "button" && node.props.title === "Check out").props.onClick();
  await ui.render(Page);
  assert.equal(checkOut.id, "booking");
  assert.equal(checkOut.schedule, "current");
  checkOut = undefined;
  ui.find((node) => node.type === "button" && node.props.title === "View details").props.onClick();
  await ui.render(Page);
  const modal = ui.find((node) => node.type === "details-modal");
  assert.equal(modal.props.allocations[1].canCheckOut, true);
  modal.props.onSegmentAction("check-out", "current");
  await ui.render(Page);
  assert.equal(checkOut.id, "booking");
  assert.equal(checkOut.schedule, "current");
  allocations = [allocation("next", "CONFIRMED", true, false)];
  version++;
  await ui.render(Page);
  const updated = ui.find((node) => node.type === "details-modal");
  assert.equal(updated.props.allocations[0].canCheckIn, true);
  assert.equal(updated.props.allocations[0].canCheckOut, false);
});

test("provider can submit a space condition and clear its note", async () => {
  const ui = harness();
  const validation = await load("../src/shared/utils/validation.ts", {});
  const operatingHours = await load("../src/features/provider-space/operatingHours.ts", {});
  const spaceModalShared = await load("../src/features/provider-space/components/spaceModalShared.tsx", {
    react: ui.react, "react/jsx-runtime": jsx, "lucide-react": icons,
    "@/features/provider-space/operatingHours": operatingHours,
    "@/shared/components/ResolvedImage": { ResolvedImage: "image" },
  });
  const { StudioModal } = await load("../src/features/provider-space/components/StudioModal.tsx", {
    react: ui.react, "react/jsx-runtime": jsx, "lucide-react": icons,
    "@/features/provider-space/addressGeocoding": {
      extractCityDistrictFromAddress: () => ({ city: "", district: "" }),
      normalizeAddressKey: (value) => value,
      verifyRealAddress: async () => ({ valid: true }),
    },
    "@/features/provider-space/components/SpaceAddressMapModal": { SpaceAddressMapModal: "map-modal" },
    "@/features/provider-space/components/spaceModalShared": spaceModalShared,
    "@/features/provider-space/operatingHours": operatingHours,
    "@/shared/components/ConfirmDeleteDialog": { ConfirmDeleteDialog: "confirm" },
    "@/shared/components/Button": sharedComponents,
    "@/shared/utils/imageUpload": {},
    "@/shared/utils/validation": validation,
  });
  let submitted;
  const props = {
    open: true, mode: "edit", onClose() {}, onSubmit: (data) => { submitted = data; },
    space: {
      name: "Studio", type: "STUDIO", address: "Address 123", capacity: 2,
      hourlyRate: 1000, description: "", status: "INACTIVE", conditionStatus: "DAMAGED", statusNote: "Old note",
      details: {
        lengthM: 2, widthM: 3, heightM: 4,
        artisticStyle: "Daylight", lightingConditions: "North light",
        acousticDetails: "Quiet", usagePolicies: "No smoking",
        supportedProcesses: "", amenities: "Cyclorama Wall",
        operatingHours: JSON.stringify({ monday: "09:00-18:00" }),
      },
    },
  };
  await ui.render(StudioModal, props);
  ui.find((node) => node.type === "select" && node.props.id === "studio-condition").props.onChange({ target: { value: "GOOD" } });
  ui.find((node) => node.type === "input" && node.props.value === "Old note").props.onChange({ target: { value: "" } });
  for (let stepIdx = 0; stepIdx < 3; stepIdx++) {
    await ui.render(StudioModal, props);
    await ui.find((node) => node.type === "form").props.onSubmit({ preventDefault() {} });
  }
  assert.equal(submitted.conditionStatus, "GOOD");
  assert.equal(submitted.statusNote, "");
  assert.equal(submitted.status, "INACTIVE");
});

test("reservation details show only backend-authorized segment actions", async () => {
  const { ReservationDetailsModal } = await load("../src/features/provider-reservation/components/ReservationDetailsModal.tsx", {
    "react/jsx-runtime": jsx,
    "next/link": { default: "a" },
    "@/shared/components/Button": sharedComponents,
    "@/shared/providers/ProviderLanguageProvider": { useProviderLanguage: () => ({ messages: {
      reservations: { checkIn: "Check in", checkOut: "Check out" },
    } }) },
    "@/shared/utils/scheduleTimezone": {
      formatDisplayDate: (value) => value, formatDisplayDateTime: (value) => value,
      formatUtcIsoWindowLocal: () => "window", utcIsoToLocalParts: () => null,
    },
  });
  let action;
  const tree = ReservationDetailsModal({
    reservation: { bookingId: "booking", photographerName: "Photographer", spaceName: "Studio", bookingDate: "2026-12-07", startTime: "08:00", endTime: "09:00", totalAmount: 0, status: "IN_PROGRESS", sessionStatus: "IN_PROGRESS", createdAt: "2026-12-07", equipment: [] },
    allocations: [
      { scheduleId: "old", resourceType: "STUDIO", resourceName: "Old", status: "COMPLETED", quantity: 1, startAt: "", endAt: "", canCheckIn: false, canCheckOut: false },
      { scheduleId: "current", resourceType: "STUDIO", resourceName: "Current", status: "IN_PROGRESS", quantity: 1, startAt: "", endAt: "", canCheckIn: false, canCheckOut: true },
    ],
    spaceSlots: [], selectedSlotBySchedule: {}, onSegmentAction: (...args) => { action = args; },
  });
  function buttons(node) {
    if (!node || typeof node !== "object") return [];
    if (Array.isArray(node)) return node.flatMap(buttons);
    return [...(node.type === "button" ? [node] : []), ...buttons(node.props?.children)];
  }
  const allButtons = buttons(tree);
  assert.equal(allButtons.some((button) => button.props.children === "Check in"), false);
  allButtons.find((button) => button.props.children === "Check out").props.onClick();
  assert.deepEqual(action, ["check-out", "current"]);
});

test("provider equipment API derives unit state from units array and uses quantity-based space assignment routes", async () => {
  const calls = [];
  const api = await load("../src/features/provider-equipment/api/index.ts", {
    "@/services/endpoints": { endpoints: { provider: { equipment: "/provider/equipment", spaces: "/provider/spaces" } } },
    "@/services/httpClient": {
      httpClient: {
        get: async (url, config) => {
          calls.push({ method: "GET", url, config });
          return {
            data: {
              equipmentId: "eq-1",
              providerId: "pv-1",
              equipmentType: "STUDIO",
              name: "Hasselblad 500C/M",
              category: "CAMERA",
              rentalPrice: 250000,
              images: [],
              units: [
                { unitId: "u-1", serialNumber: "SN-001", status: "INACTIVE", conditionStatus: "UNDER_MAINTENANCE", statusNote: "Cleaning" },
                { unitId: "u-2", serialNumber: "SN-002", status: "ACTIVE", conditionStatus: "GOOD", statusNote: null },
              ],
            },
          };
        },
        put: async (url, data) => { calls.push({ method: "PUT", url, data }); return { data: null }; },
        delete: async (url, config) => { calls.push({ method: "DELETE", url, config }); return { data: null }; },
      },
    },
    "@/features/provider-space/imageUrl": { providerSpaceImageUrl: (u) => u },
    "@/shared/utils/imageUpload": { prepareImageForUpload: async (f) => f },
    "@/shared/utils/scheduleTimezone": {
      convertAvailabilityFromUtc: (x) => x,
      convertAvailabilityRequestToUtc: (x) => x,
      expandLocalDateRangeToUtcQuery: () => ({}),
    },
  });

  const eq = await api.getMyProviderEquipment("eq-1");
  assert.equal(eq.unitId, "u-1");
  assert.equal(eq.serialNumber, "SN-001");
  assert.equal(eq.status, "ACTIVE");
  assert.equal(eq.conditionStatus, "GOOD");
  assert.equal(eq.statusNote, "Cleaning");

  await api.assignMyProviderEquipmentToSpace("eq-1", "sp-1", {
    quantity: 2,
    isIncludedInSpaceRate: false,
    overrideRentalPrice: 180000,
  });
  await api.removeMyProviderEquipmentFromSpace("eq-1", "sp-1", { unitIds: ["u-1"] });
  await api.removeMyProviderEquipmentFromSpace("eq-1", "sp-1", { quantity: 1 });
  await api.removeMyProviderEquipmentFromSpace("eq-1", "sp-1");

  const plain = (x) => JSON.parse(JSON.stringify(x));
  assert.deepEqual(plain(calls[1]), {
    method: "PUT",
    url: "/provider/equipment/eq-1/spaces/sp-1",
    data: { quantity: 2, isIncludedInSpaceRate: false, overrideRentalPrice: 180000 },
  });
  assert.equal(calls[2].method, "DELETE");
  assert.equal(calls[2].url, "/provider/equipment/eq-1/spaces/sp-1");
  assert.deepEqual(plain(calls[2].config.params), { unitIds: ["u-1"] });
  assert.equal(calls[2].config.paramsSerializer.indexes, null);
  assert.deepEqual(plain(calls[3].config.params), { quantity: 1 });
  assert.equal(calls[4].config, undefined);
});

test("provider payments API requests GET /provider/payments with filters", async () => {
  let captured;
  const api = await load("../src/features/provider-transaction/api/index.ts", {
    "@/services/endpoints": { endpoints: { provider: { payments: "/provider/payments" } } },
    "@/services/httpClient": {
      httpClient: {
        get: async (url, config) => {
          captured = { url, config };
          return { data: { items: [], page: 1, pageSize: 20, totalItems: 0, totalPages: 0 } };
        },
      },
    },
  });
  await api.listMyProviderPayments({ status: "SUCCESS", transactionType: "DEPOSIT", page: 1, pageSize: 20 });
  assert.equal(captured.url, "/provider/payments");
  assert.deepEqual(captured.config.params, { status: "SUCCESS", transactionType: "DEPOSIT", page: 1, pageSize: 20 });
});
