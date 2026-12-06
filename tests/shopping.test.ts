import { test } from "node:test";
import assert from "node:assert/strict";
import { normalize, safeUrl } from "../src/lib/shopping/normalize";
import { outfitBoards } from "../src/lib/shopping/outfits";
import {
  providerReady,
  readTask,
  submit,
  taskPriority,
} from "../src/lib/shopping/providers";
import { cost, sortOffers, type Plan } from "../src/lib/shopping/types";

const shoppingResult = {
  title: "Wool coat",
  seller: "Fixture store",
  product_images: ["https://images.fixture.test/coat.jpg"],
  product_id: "1000",
  price: 80,
  currency: "USD",
  shopping_url: "https://www.google.com/shopping/product/1000",
  delivery_info: { delivery_message: "Free delivery" },
};
test("Google Shopping results retain real merchant routes, exact cents and product IDs", () => {
  const [p] = normalize(
    "dataforseo",
    "text",
    { items: [{ items: [shoppingResult] }] },
    "US",
  );
  assert.equal(p.priceCents, 8000);
  assert.equal(p.totalCents, 8000);
  assert.equal(p.category, "tops");
  assert.equal(p.merchant, "Fixture store");
  assert.equal(p.compare?.product_id, "1000");
  const [missingLink] = normalize(
    "dataforseo",
    "text",
    { items: [{ ...shoppingResult, shopping_url: null }] },
    "US",
  );
  assert.equal(missingLink.url, null);
  assert.equal(missingLink.compare?.product_id, "1000");
});
test("duplicate retailer offers strip only tracking parameters and retain variants", () => {
  const make = (link: string, price: number) => ({
    title: "Velvet dress",
    link,
    extracted_price: price,
    price: "$" + price,
    name: "Fixture",
    shipping_extracted: 4.25,
  });
  const data = {
    product_results: {
      stores: [
        make("https://store.fixture.test/dress?utm_source=g", 10),
        make("https://store.fixture.test/dress?gclid=abc", 10),
        make("https://store.fixture.test/dress?size=L", 11),
      ],
    },
  };
  const offers = normalize("serpapi", "compare", data, "US");
  assert.equal(offers.length, 2);
  assert.equal(offers[0].totalCents, 1425);
  assert.equal(offers[1].match, "exact");
  assert.equal(offers[0].compare, null);
});
test("image match modes preserve unknown prices and local currency", () => {
  const raw = {
    link: "https://store.fixture.test/knit",
    title: "Cream sweater",
    source: "Fixture",
    thumbnail: "https://store.fixture.test/p.jpg",
  };
  const [a] = normalize(
    "serpapi",
    "image",
    { exact_matches: [raw] },
    "US",
    true,
  );
  assert.equal(a.match, "exact");
  assert.equal(a.priceCents, null);
  assert.equal(a.currency, null);
  const [b] = normalize(
    "serpapi",
    "image",
    {
      visual_matches: [
        {
          ...raw,
          price: { value: "£14.99", extracted_value: 14.99, currency: "£" },
        },
      ],
    },
    "GB",
  );
  assert.equal(b.currency, "GBP");
  assert.equal(b.priceCents, 1499);
  assert.equal(b.match, "similar");
});
test("documented DataForSEO seller sample uses the direct listing, base price and tax-inclusive total", () => {
  // Projection of the shops_list example at docs.dataforseo.com/v3/merchant/google/sellers/task_get/advanced/.
  const url = "https://www.ebay.com/itm/355103005673?chn=ps&mkevt=1&mkcid=28";
  const [p] = normalize(
    "dataforseo",
    "compare",
    {
      items: [
        {
          type: "shops_list",
          title: "Apple iPhone 8 Plus",
          seller_name: "eBay",
          url,
          base_price: 200,
          shipping_price: null,
          total_price: 220.5,
          currency: "USD",
          details: "Free delivery by Thu, Apr 11",
        },
      ],
    },
    "US",
  );
  assert.equal(p.url, url);
  assert.equal(p.priceCents, 20000);
  assert.equal(p.totalCents, 22050);
  assert.equal(p.merchant, "eBay");
});
test("documented DataForSEO visual response preserves nested image and unknown price", () => {
  // Projection of the organic example at docs.dataforseo.com/v3/serp/google/search_by_image/task_get/advanced/.
  const url =
    "https://www.redbubble.com/i/art-board-print/Golden-Tropical-Bloom-Blue-Green-Jungle-Leaves-by-EscapistDecor/64463975.5E8EA";
  const image =
    "https://encrypted-tbn2.gstatic.com/images?q=tbn:ANd9GcTZbQrafPWoRqWZ9On0nVXTPlzUpCjyqA5-RliIbwjszGnqBMVN";
  const [p] = normalize(
    "dataforseo",
    "image",
    {
      items: [
        {
          type: "organic",
          title: "Golden Tropical Bloom",
          domain: "$10.82* • Redbubble",
          url,
          price: null,
          images: [{ type: "images_element", url, image_url: image }],
        },
      ],
    },
    "US",
  );
  assert.equal(p.image, image);
  assert.equal(p.url, url);
  assert.equal(p.merchant, "www.redbubble.com");
  assert.equal(p.priceCents, null);
});
test("price sorting uses known delivery costs and leaves unpriced images last", () => {
  const [base] = normalize(
    "dataforseo",
    "text",
    { items: [shoppingResult] },
    "US",
  );
  const expensive = { ...base, id: "a", priceCents: 1000, totalCents: 2500 };
  const cheaper = { ...base, id: "b", priceCents: 1500, totalCents: null };
  const unknown = { ...base, id: "c", priceCents: null, totalCents: null };
  assert.deepEqual(
    sortOffers([unknown, expensive, cheaper], "asc").map((v) => v.id),
    ["b", "a", "c"],
  );
  assert.deepEqual(
    sortOffers([unknown, expensive, cheaper], "desc").map((v) => v.id),
    ["a", "b", "c"],
  );
});
test("budget boards use single-currency real linked offers with complete categories and valid totals", () => {
  const plan: Plan = {
    name: "City look",
    pieces: [
      { label: "Coat", query: "camel wool coat", category: "tops" },
      { label: "Jeans", query: "denim jeans", category: "bottoms" },
    ],
  };
  function offer(title: string, price: number, extra = {}) {
    return normalize(
      "dataforseo",
      "text",
      {
        items: [
          {
            ...shoppingResult,
            title,
            price,
            shopping_url:
              "https://store.fixture.test/" + encodeURIComponent(title),
            ...extra,
          },
        ],
      },
      "US",
    )[0];
  }
  const groups = [
    [
      offer("Camel coat", 40),
      offer("Wool jacket", 28),
      offer("Coat", 2, { currency: "EUR" }),
      offer("Wool shorts", 1),
    ],
    [
      offer("Denim jeans", 24),
      offer("Blue trousers", 33),
      offer("Denim jeans late", 3, {
        delivery_info: { delivery_message: "Delivery by 2026-12-27" },
      }),
    ],
  ];
  const boards = outfitBoards(plan, groups, "USD", 7000, "2026-12-25");
  assert.ok(boards.length > 0 && boards.length <= 3);
  for (const b of boards) {
    assert.equal(b.items.length, 2);
    assert.ok(b.total <= 7000);
    assert.equal(
      b.total,
      b.items.reduce((s, p) => s + cost(p)!, 0),
    );
    assert.equal(b.items[0].currency, "USD");
    assert.equal(b.items[0].category, "tops");
    assert.notEqual(b.items[1].title, "Denim jeans late");
  }
  assert.equal(boards[0].total, 5200);
  assert.deepEqual(
    outfitBoards(plan, groups, "USD", 4900),
    outfitBoards(plan, groups, "USD", 4900),
  );
  assert.deepEqual(outfitBoards(plan, [groups[0], []], "USD", 10000), []);
  assert.deepEqual(outfitBoards(plan, groups, "USD", 1), []);
});
test("unsafe links, installments, and price ranges never become comparable offers", () => {
  for (const value of [
    "javascript:evil()",
    "https://127.0.0.1/x",
    "file:///x",
    "https://user:pw@store.example/x",
  ])
    assert.equal(safeUrl(value), null);
  assert.deepEqual(
    normalize(
      "dataforseo",
      "text",
      { items: [{ ...shoppingResult, price_multiplier: 12 }] },
      "US",
    ),
    [],
  );
});
test("missing provider secrets stop search before a network call", () => {
  const saved = process.env.SERPAPI_API_KEY;
  delete process.env.SERPAPI_API_KEY;
  try {
    assert.throws(() => providerReady("serpapi"), /awaiting provider setup/);
  } finally {
    if (saved) process.env.SERPAPI_API_KEY = saved;
  }
});
test("DataForSEO submits once then reads pending and ready task results", async (t) => {
  const previous = [
    process.env.DATAFORSEO_LOGIN,
    process.env.DATAFORSEO_PASSWORD,
  ];
  process.env.DATAFORSEO_LOGIN = "test";
  process.env.DATAFORSEO_PASSWORD = "test";
  const taskId = "01010101-0000-0000-0000-000000000001";
  const calls: { url: string; method: string; body: unknown }[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    calls.push({
      url,
      method: init.method!,
      body: init.body ? JSON.parse(String(init.body)) : null,
    });
    const task =
      calls.length === 1
        ? { id: taskId, status_code: 20100 }
        : calls.length === 2
          ? { id: taskId, status_code: 40602 }
          : { status_code: 20000, result: [{ items: [shoppingResult] }] };
    return Response.json({ status_code: 20000, tasks: [task] });
  });
  try {
    const args = {
      mode: "text" as const,
      query: "coat",
      market: "US" as const,
    };
    assert.deepEqual(await submit("dataforseo", args), { taskId });
    assert.deepEqual(await readTask(taskId, args), { taskId });
    const result = await readTask(taskId, args);
    assert.ok("offers" in result);
    assert.equal(result.offers[0].title, "Wool coat");
    assert.deepEqual(
      calls.map((c) => c.method),
      ["POST", "GET", "GET"],
    );
    assert.match(calls[0].url, /merchant\/google\/products\/task_post$/);
    assert.deepEqual(calls[0].body, [
      {
        location_code: 2840,
        language_code: "en",
        priority: taskPriority(),
        keyword: "coat",
        depth: 40,
      },
    ]);
  } finally {
    for (const [i, key] of [
      "DATAFORSEO_LOGIN",
      "DATAFORSEO_PASSWORD",
    ].entries()) {
      if (previous[i]) process.env[key] = previous[i];
      else delete process.env[key];
    }
  }
});
