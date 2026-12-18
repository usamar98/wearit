import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  preferredLocale,
  translator,
  languages,
} from "../src/lib/i18n/locales.ts";
test("language negotiation uses the explicit preference, regional tags, weights and English fallback", () => {
  assert.equal(preferredLocale("it", "de-DE"), "it");
  assert.equal(
    preferredLocale("invalid", "de-CH;q=0.1,fr-CA;q=0.9,es;q=0"),
    "fr",
  );
  assert.equal(preferredLocale(undefined, "nl, es-MX"), "es");
  assert.equal(preferredLocale(undefined, "fr;q=0, pt-BR"), "en");
});
test("all dictionaries preserve interpolation fields and dollar values", () => {
  let keys;
  for (const lang of Object.keys(languages).filter((l) => l !== "en")) {
    const dict = JSON.parse(
      readFileSync(
        new URL("../src/lib/i18n/" + lang + ".json", import.meta.url),
        "utf8",
      ),
    );
    keys ??= Object.keys(dict).sort();
    assert.deepEqual(Object.keys(dict).sort(), keys);
    for (const [key, value] of Object.entries(dict)) {
      const fields = (str) => (str.match(/\{\w+\}/g) || []).sort();
      assert.ok(value.trim());
      assert.deepEqual(fields(value), fields(key), key);
    }
    assert.ok(
      translator(dict)("Save {amount} a year", { amount: "$98" }).includes(
        "$98",
      ),
    );
  }
});
