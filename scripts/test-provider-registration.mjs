import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

async function load(path, require) {
  const source = await readFile(new URL(path, import.meta.url), "utf8");
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText;
  const exports = {};
  vm.runInNewContext(code, { exports, require });
  return exports;
}

const element = (type, props) => ({ type, props: props ?? {} });
const jsx = { jsx: element, jsxs: element, Fragment: "fragment" };
const validation = await load("../src/shared/utils/validation.ts", () => { throw new Error("Unexpected import"); });

function find(node, predicate) {
  if (!node || typeof node !== "object") return undefined;
  if (Array.isArray(node)) return node.map((item) => find(item, predicate)).find(Boolean);
  if (predicate(node)) return node;
  return find(node.props?.children, predicate) ?? find(node.props?.footer, predicate);
}

async function setup(registerProvider) {
  const state = [];
  let stateIndex = 0;
  const react = {
    useState(initial) {
      const index = stateIndex++;
      if (!(index in state)) state[index] = initial;
      return [state[index], (next) => {
        state[index] = typeof next === "function" ? next(state[index]) : next;
      }];
    },
  };
  const page = await load("../src/app/(auth)/register-provider/page.tsx", (name) => {
    if (name === "react/jsx-runtime") return jsx;
    if (name === "react") return react;
    if (name === "axios") return { isAxiosError: (error) => error.isAxiosError };
    if (name === "@/shared/utils/validation") return validation;
    if (name === "@/features/admin-auth") return { registerProvider };
    return new Proxy({}, { get: (_target, key) => String(key) });
  });
  function render() {
    stateIndex = 0;
    return page.default();
  }
  function change(id, value) {
    find(render(), (node) => node.props.id === id).props.onChange({ target: { value } });
  }
  function button(text) {
    return find(render(), (node) => node.type === "button" && typeof node.props.children === "string" && node.props.children.includes(text));
  }
  return { render, change, button };
}

async function fillForm(app) {
  for (const [id, value] of Object.entries({
    name: "Test Provider",
    email: "provider@example.test",
    username: "testprovider",
    password: "password123",
    "confirm-password": "password123",
  })) app.change(id, value);
  app.button("Continue to Business").props.onClick();
  for (const [id, value] of Object.entries({
    "business-name": "Test Studio",
    phone: "0901234567",
    location: "123 Test Street",
    description: "Film studio",
  })) app.change(id, value);
}

test("landing page exposes the provider registration route", async () => {
  const page = await load("../src/app/page.tsx", (name) => name === "react/jsx-runtime" ? jsx : new Proxy({}, { get: (_target, key) => String(key) }));
  const link = find(page.default(), (node) => node.props.href === "/register-provider");
  assert.ok(link);
});

test("registration API posts to the provider endpoint", async () => {
  const { endpoints } = await load("../src/services/endpoints.ts", () => { throw new Error("Unexpected import"); });
  let request;
  const api = await load("../src/features/admin-auth/api/index.ts", (name) => {
    if (name === "@/services/endpoints") return { endpoints };
    if (name === "@/services/httpClient") return { httpClient: { post: async (url, body) => { request = { url, body }; return { data: { userId: "provider-id" } }; } } };
    return {};
  });
  const input = { username: "testprovider" };
  await api.registerProvider(input);
  assert.equal(request.url, "/auth/register/provider");
  assert.equal(request.body, input);
});

test("registration submits provider details and shows pending approval", async () => {
  let request;
  const app = await setup(async (input) => { request = input; return { userId: "provider-id" }; });
  await fillForm(app);
  await find(app.render(), (node) => node.type === "form").props.onSubmit({ preventDefault() {} });
  assert.equal(request.businessName, "Test Studio");
  assert.equal(request.username, "testprovider");
  assert.equal(request.address, "123 Test Street");
  assert.ok(find(app.render(), (node) => node.props.role === "dialog"));
});

test("registration displays conflict details and returns to the affected step", async () => {
  const app = await setup(async () => {
    throw { isAxiosError: true, response: { data: { title: "Conflict", detail: "Email is already registered." } } };
  });
  await fillForm(app);
  await find(app.render(), (node) => node.type === "form").props.onSubmit({ preventDefault() {} });
  assert.ok(find(app.render(), (node) => node.props.id === "email"));
  assert.ok(find(app.render(), (node) => node.props.children === "Email is already registered."));
  assert.equal(find(app.render(), (node) => node.props.role === "dialog"), undefined);
});
