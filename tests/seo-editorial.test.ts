import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { campaigns, isCampaignId } from "../src/lib/campaigns";
import { occasions } from "../src/lib/editorial";
import { eventLooks } from "../src/lib/event-looks";
import { entries } from "../src/lib/seo/content";
import {
  isApproved,
  publicPages,
  publishedEntries,
} from "../src/lib/seo/registry";

test("reviewed editorial content has distinct metadata, usable images and canonical related links", () => {
  for (const key of ["path", "h1", "title", "description", "intro"] as const) {
    const values = publishedEntries.map((entry) =>
      entry[key].trim().toLowerCase(),
    );
    assert.equal(new Set(values).size, values.length, "Duplicate " + key);
  }
  for (const page of publishedEntries) {
    assert.match(page.path, /^\/(?:[a-z0-9-]+\/)*[a-z0-9-]+$/);
    assert.ok(
      existsSync("public/editorial/" + page.image + ".webp"),
      page.path,
    );
    for (const link of page.related) {
      assert.notEqual(link, page.path);
      assert.ok(publicPages.has(link), page.path + " links to " + link);
    }
    assert.ok(
      page.sections.every(
        (section) => section.title.trim() && section.text.trim(),
      ),
    );
    assert.ok(page.faqs.every((faq) => faq.q.trim() && faq.a.trim()));
  }
  assert.ok(publishedEntries.some((page) => page.kind === "article"));
  assert.ok(publishedEntries.some((page) => page.kind === "tool"));
});

test("drafts, explicitly excluded content and empty pages fail the publication gate", () => {
  const page = entries.find((item) => item.path === "/virtual-try-on")!;
  assert.ok(isApproved(page));
  assert.equal(isApproved({ ...page, status: "draft" }), false);
  assert.equal(isApproved({ ...page, indexable: false }), false);
  assert.equal(isApproved({ ...page, sections: [] }), false);
  assert.equal(isApproved({ ...page, updated: "" }), false);
});

test("campaigns use existing hero stories and canonical pages or prefilled outfit builders", () => {
  assert.equal(isCampaignId("inactive"), false);
  assert.equal(eventLooks[campaigns["spring-weddings"].firstStory].name, "Garden wedding");
  assert.equal(eventLooks[campaigns["valentines-day"].firstStory].name, "Birthday dinner");
  for (const [id, campaign] of Object.entries(campaigns)) {
    assert.ok(isCampaignId(id));
    const look = eventLooks[campaign.firstStory];
    assert.ok(look && existsSync("public" + look.photo.src));
    for (const link of [campaign.href, campaign.secondaryHref]) {
      const url = new URL(link, "https://wearit.invalid");
      if (url.pathname === "/builder") {
        assert.ok(url.searchParams.get("q")?.trim());
      } else {
        assert.ok(publicPages.has(url.pathname), id + " links to " + link);
      }
    }
  }
  for (const occasion of occasions)
    assert.ok(publicPages.has("/" + occasion.slug));
});
