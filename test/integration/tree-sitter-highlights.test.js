const { describe, beforeEach, afterEach, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { Point } = require("lumine");

const highlightsPath = path.join(__dirname, "../..", "grammars", "cmake-highlights.scm");

describe("CMake Tree-sitter highlights", () => {
  let editor;
  let languageMode;

  beforeEach(async () => {
    await lumine.packages.activatePackage("language-cmake");
  });

  afterEach(() => editor?.destroy());

  async function setUp(text) {
    editor = await lumine.workspace.open("CMakeLists.txt");
    editor.setText(text);
    languageMode = editor.getBuffer().languageMode;
    await languageMode.ready;
  }

  function scopesAt(row, text, occurrence = 0) {
    const line = editor.lineTextForBufferRow(row);
    let column = -1;
    for (let index = 0; index <= occurrence; index++) column = line.indexOf(text, column + 1);
    assert.notEqual(column, -1);
    return editor.scopeDescriptorForBufferPosition([row, column]).getScopesArray();
  }

  async function rawCaptures(startRow, endRow) {
    const queryCaptures = (await editor.getGrammar().getQuery("highlightsQuery")).captures(
      editor.languageMode.tree.rootNode,
      {
        startPosition: new Point(startRow, 0),
        endPosition: new Point(endRow, 0),
      },
    );
    return queryCaptures;
  }

  it("preserves command-sensitive argument scopes", async () => {
    await setUp(`function(build target option)
endfunction()
macro(run argument)
endmacro()
set(NAME value CACHE STRING "doc")
unset(NAME CACHE)
list(APPEND ITEMS value)
list(LENGTH ITEMS ITEM_COUNT)
list(TRANSFORM ITEMS APPEND suffix OUTPUT_VARIABLE OUTPUT)
if(NAME AND OTHER)
endif()
custom(alpha beta)`);

    assert.ok(scopesAt(0, "build").includes("entity.name.function.cmake"));
    assert.ok(scopesAt(0, "target").includes("variable.parameter.cmake"));
    assert.ok(scopesAt(2, "run").includes("entity.name.function.macro.cmake"));
    assert.ok(scopesAt(2, "argument").includes("variable.parameter.cmake"));
    assert.ok(scopesAt(4, "NAME").includes("variable.other.cmake"));
    assert.ok(scopesAt(4, "CACHE").includes("storage.modifier.cmake"));
    assert.ok(scopesAt(4, "STRING").includes("support.type.cmake"));
    assert.ok(scopesAt(5, "CACHE").includes("storage.modifier.cmake"));
    assert.ok(scopesAt(6, "ITEMS").includes("variable.other.cmake"));
    assert.ok(scopesAt(7, "ITEM_COUNT").includes("variable.other.cmake"));
    assert.ok(scopesAt(8, "OUTPUT", 1).includes("variable.other.cmake"));
    assert.ok(scopesAt(9, "AND").includes("keyword.operator.word.cmake"));
    assert.ok(scopesAt(11, "alpha").includes("constant.other.cmake"));
  });

  it("keeps a 6000-row normal command leaf-rooted and local", async () => {
    const querySource = fs.readFileSync(highlightsPath, "utf8");
    assert.doesNotMatch(querySource, /\(normal_command\s*\n(?:[^\n]*\n){0,4}\s*\(argument_list/);

    await setUp(
      ["custom(", ...Array.from({ length: 6000 }, (_, index) => `  value_${index}`), ")"].join(
        "\r\n",
      ),
    );
    const captures = await rawCaptures(3000, 3006);
    assert.ok(captures.length <= 64);
    assert.equal(
      captures.every(
        (capture) =>
          capture.node.startPosition.row >= 3000 && capture.node.startPosition.row < 3006,
      ),
      true,
    );
  });
});
