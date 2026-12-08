import assert from "node:assert/strict";
import test from "node:test";
import {
  buildFashionFilmShots, defaultFashionFilmScript, fashionFilmDirections, fashionFilmDuration,
  fashionFilmInputError, fashionFilmPresets, fashionFilmScriptMaxLength, fashionFilmScriptMaxWords,
  isFashionFilmDirection,
} from "../src/lib/brands/fashion-film";

test("each ad sends the three storyboard timings shown to the merchant to the multi-shot API", () => {
  const product = "Striped knit";
  for (const direction of fashionFilmDirections) {
    const script = direction === "product-intro" ? defaultFashionFilmScript(product) : undefined;
    const shots = buildFashionFilmShots(direction, product, script);
    assert.equal(shots.length, 3);
    assert.deepEqual(shots.map((shot) => shot.duration), fashionFilmPresets[direction].shots.map((shot) => String(shot.seconds)));
    assert.equal(shots.reduce((total, shot) => total + Number(shot.duration), 0), fashionFilmDuration);
    for (const shot of shots) {
      assert.deepEqual(Object.keys(shot).sort(), ["duration", "prompt"]);
      assert.match(shot.prompt, /reference model, garment cut, color, pattern/);
    }
    assert.match(shots[0].prompt, /Striped knit/);
    assert.match(shots[2].prompt, /beside.*end-card overlay/);
  }
  assert.match(buildFashionFilmShots("runway", product)[0].prompt, /runway walk/);
  assert.match(buildFashionFilmShots("editorial", product)[1].prompt, /Rack focus/);
});

test("only the presenter's seven-second opening take asks for the reviewed spoken line", () => {
  const script = "meet the striped knit. take a look at how it moves.";
  const shots = buildFashionFilmShots("product-intro", "Striped knit", script);
  assert.equal(shots[0].duration, "7");
  assert.match(shots[0].prompt, /synchronized lips/);
  assert.ok(shots[0].prompt.includes(JSON.stringify(script)));
  assert.ok(shots.slice(1).every((shot) => !shot.prompt.includes(script)));
  assert.throws(() => buildFashionFilmShots("product-intro", "Striped knit"), /line for the presenter/);
});

test("the default presenter copy fits the spoken slot for short, long or missing product names", () => {
  assert.match(defaultFashionFilmScript("  Ash   jacket "), /Ash jacket/);
  for (const name of ["", ".", "word ".repeat(40), "a".repeat(130), "Tricot côtelé"]) {
    assert.equal(fashionFilmInputError("product-intro", defaultFashionFilmScript(name)), null);
  }
});

test("the form and server reject unknown directions, stray dialogue and scripts that cannot fit", () => {
  assert.equal(isFashionFilmDirection("product-intro"), true);
  assert.equal(isFashionFilmDirection("constructor"), false);
  assert.ok(fashionFilmInputError("unknown"));
  assert.ok(fashionFilmInputError("editorial", "hello"));
  assert.equal(fashionFilmInputError("runway"), null);
  for (const script of [undefined, 12, "  ", ".", "word ".repeat(fashionFilmScriptMaxWords + 1), "a".repeat(fashionFilmScriptMaxLength + 1)]) {
    assert.ok(fashionFilmInputError("product-intro", script));
  }
  assert.equal(fashionFilmInputError("product-intro", "word ".repeat(fashionFilmScriptMaxWords).trim()), null);
});
