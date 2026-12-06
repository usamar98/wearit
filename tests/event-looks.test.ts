import assert from "node:assert/strict";
import test from "node:test";
import { evergreenLooks, getEventLook, seasonalLooks } from "../src/lib/event-looks";
import { categoryOf } from "../src/lib/shopping/types";

test("each hero has two complete outfits with individually identifiable, searchable pieces", () => {
  const looks = [...evergreenLooks, ...Object.values(seasonalLooks)];
  assert.equal(new Set(looks.map((look) => look.id)).size, looks.length);
  for (const look of looks) {
    assert.match(look.id, /^[a-z0-9-]+$/);
    assert.equal(getEventLook(look.id), look);
    for (const side of ["men", "women"] as const) {
      const pieces = look.outfits[side];
      assert.ok(pieces.length >= 2 && pieces.length <= 4, look.name);
      assert.equal(new Set(pieces.map((piece) => piece.id)).size, pieces.length);
      assert.ok(pieces.some((piece) => piece.category === "shoes"));
      for (const piece of pieces) {
        assert.match(piece.id, /^[a-z0-9-]+$/);
        assert.ok(piece.label.trim());
        assert.ok(piece.query.startsWith(side + "'s "));
        assert.equal(categoryOf(piece.query), piece.category, piece.query);
      }
    }
  }
  for (const unknown of ["", "invalid", "__proto__", "constructor"]) {
    assert.equal(getEventLook(unknown), undefined);
  }
});
