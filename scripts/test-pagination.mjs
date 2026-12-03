import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const source = await readFile(new URL("../src/shared/components/Pagination.tsx", import.meta.url), "utf8");
const javascript = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020 },
}).outputText;
const exports = {};
const element = (type, props) => ({ type, props });
vm.runInNewContext(javascript, {
  exports,
  require(name) {
    if (name === "react") return { useMemo: (callback) => callback() };
    if (name === "react/jsx-runtime") return { jsx: element, jsxs: element };
    throw new Error(`Unexpected dependency: ${name}`);
  },
});

function findButtons(node) {
  if (!node || typeof node !== "object") return [];
  if (Array.isArray(node)) return node.flatMap(findButtons);
  return [
    ...(node.type === "button" ? [node] : []),
    ...findButtons(node.props?.children),
  ];
}

test("the current page cannot trigger another loading cycle", () => {
  const changes = [];
  const tree = exports.Pagination({
    currentPage: 2,
    totalItems: 30,
    itemsPerPage: 10,
    onPageChange: (page) => changes.push(page),
  });
  const buttons = findButtons(tree);
  const current = buttons.find((button) => button.props["aria-current"] === "page");
  assert.equal(current.props.disabled, true);
  current.props.onClick();
  assert.deepEqual(changes, []);
  const otherPage = buttons.find((button) => button.props.children === 3);
  otherPage.props.onClick();
  assert.deepEqual(changes, [3]);
});
