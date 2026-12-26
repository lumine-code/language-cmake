const { describe, beforeEach, afterEach, it } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

describe("CMake bracket argument delimiters", () => {
  let editor;

  beforeEach(async () => {
    const pack = await lumine.packages.activatePackage(path.resolve(__dirname, "../.."));
    editor = await lumine.workspace.open();
    editor.setGrammar(pack.grammars.find((grammar) => grammar.scopeName === "source.cmake"));
  });

  afterEach(() => editor.destroy());

  async function parse(text) {
    editor.setText(text);
    assert.equal(await editor.whenGrammarSettled(), true);
    return editor.getSyntaxNodeAtBufferPosition([0, 0], (node) => !node.parent);
  }

  for (const argument of ["[=[a]]=]", "[==[value]===]still] ]==]", "[=[a\0b]]=]"]) {
    it(`keeps mismatched closing characters inside ${JSON.stringify(argument)}`, async () => {
      const root = await parse(`message(${argument})\nset(NEXT ok)\n`);
      assert.equal(root.hasError, false);
      assert.deepEqual(
        root.descendantsOfType("bracket_argument").map((node) => node.text),
        [argument],
      );
      assert.equal(root.descendantsOfType("normal_command").length, 2);
      assert.ok(
        editor
          .scopeDescriptorForBufferPosition([0, 10])
          .getScopesArray()
          .includes("string.quoted.other.bracket.cmake"),
      );
    });
  }

  it("reparses a trailing bracket after an unsaved content edit", async () => {
    await parse("message([=[value]=])\n");
    const root = await parse("message([=[value]]=])\n");
    assert.equal(root.hasError, false);
    assert.equal(root.descendantsOfType("bracket_argument")[0].text, "[=[value]]=]");
  });
});
