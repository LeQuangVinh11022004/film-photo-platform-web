import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const source = await readFile(new URL("../src/shared/layouts/AdminWorkspaceShell.tsx", import.meta.url), "utf8");
const javascript = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020 },
}).outputText;

test("returning to an earlier admin page does not leave a loading overlay", () => {
  const exports = {};
  const state = [];
  let stateIndex = 0;
  let pathname = "/admin/dashboard";
  const element = (type, props) => ({ type, props });
  const react = {
    createContext: () => ({ Provider: "context-provider" }),
    useContext: () => ({}),
    useState(initial) {
      const index = stateIndex++;
      if (!(index in state)) state[index] = initial;
      return [state[index], (next) => {
        state[index] = typeof next === "function" ? next(state[index]) : next;
      }];
    },
    useSyncExternalStore: (_subscribe, getSnapshot) => getSnapshot(),
  };
  const language = { messages: { common: { closeMenu: "Close", loading: "Loading" } } };
  const stubs = new Proxy({}, { get: (_target, name) => String(name) });
  vm.runInNewContext(javascript, {
    exports,
    URL,
    window: { location: { href: "http://localhost/admin/dashboard" }, localStorage: { getItem: () => null } },
    require(name) {
      if (name === "react") return react;
      if (name === "react/jsx-runtime") return { jsx: element, jsxs: element };
      if (name === "next/navigation") return {
        usePathname: () => pathname,
        useRouter: () => ({ push: (href) => { pathname = new URL(href, "http://localhost").pathname; } }),
      };
      if (name === "@/shared/providers/AdminLanguageProvider") return {
        AdminLanguageProvider: "language-provider",
        useAdminLanguage: () => language,
      };
      if (name === "@/shared/hooks/useSmartApiRevalidation") return {
        ApiRevalidationContext: { Provider: "revalidation-provider" },
        useSmartApiRevalidation: () => 0,
      };
      if (name === "@/services/loadingState") return {
        subscribeToApiLoading: () => () => {},
        isApiLoading: () => false,
        getServerApiLoadingSnapshot: () => false,
      };
      return stubs;
    },
  });
  const workspace = exports.AdminWorkspaceShell({ children: "page content" }).props.children.props.children;
  function render() {
    stateIndex = 0;
    return workspace.type(workspace.props);
  }
  function find(node, predicate) {
    if (!node || typeof node !== "object") return undefined;
    if (Array.isArray(node)) return node.map((item) => find(item, predicate)).find(Boolean);
    if (predicate(node)) return node;
    return find(node.props?.children, predicate);
  }

  let tree = render();
  const toolbar = find(tree, (node) => typeof node.type === "function" && node.type.name === "AdminToolbar");
  toolbar.props.onNavigate("/users");
  render();
  pathname = "/admin/dashboard";
  tree = render();
  const main = find(tree, (node) => node.type === "main");
  assert.notEqual(main.props["aria-busy"], true);
  assert.equal(find(main, (node) => node.type === "AdminLoadingState"), undefined);
});
