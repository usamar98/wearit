// Loaded only by the isolated Next test process. Only loopback traffic can leave this process.
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { unzipSync } from "fflate";
import sharp from "sharp";
const original = globalThis.fetch.bind(globalThis);
const accepted = new Map();
let testTimelines;
// Small, silent 1080p test patterns with real MP4 timelines for each selectable length.
async function timeline(seconds) {
  testTimelines ??= readFile("tests/fixtures/minimax-test-timelines.zip").then(bytes => unzipSync(bytes));
  const bytes = (await testTimelines)[seconds + ".mp4"];
  if (!bytes) throw new Error("Unsupported fixture duration.");
  return new Response(bytes, { headers: { "content-type": "video/mp4" } });
}

function sourceTake(url) {
  const media = new URL(url);
  if (media.origin !== "https://fal.media") return null;
  const match = /^\/fixture\/minimax\/(fixture-[a-z0-9-]+)\.mp4$/.exec(media.pathname);
  return match ? accepted.get(match[1]) : null;
}

function fixtureAssembly(tracks) {
  const visuals = tracks?.filter(track => track.type === "video");
  if (visuals?.length !== 1) throw new Error("A single visual track is required.");
  let elapsed = 0;
  const frames = visuals[0].keyframes;
  if (!Array.isArray(frames) || frames.length < 1 || frames.length > 2) throw new Error("Invalid take count.");
  const sound = tracks.filter(track => track.type === "audio");
  const audioFrames = sound[0]?.keyframes;
  if (sound.length !== 1 || audioFrames?.length !== frames.length ||
      frames.some((frame,index) => ["url","timestamp","duration"].some(key => frame[key] !== audioFrames[index][key]))) {
    throw new Error("The generated soundtrack must follow the picture edit.");
  }
  for (const frame of frames) {
    const take = sourceTake(frame.url);
    if (take?.type !== "take" || frame.timestamp !== elapsed || !Number.isInteger(frame.duration) ||
        frame.duration <= 0 || frame.duration > take.seconds * 1000) throw new Error("Invalid edit timeline or source.");
    elapsed += frame.duration;
  }
  if (elapsed < 5000 || elapsed > 30000 || elapsed % 1000) throw new Error("Invalid ad duration.");
  return { type: "edit", seconds: elapsed / 1000 };
}
let sequence = 0;
globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  const method = (
    init?.method ||
    (input instanceof Request && input.method) ||
    "GET"
  ).toUpperCase();
  if (
    url.hostname === "127.0.0.1" ||
    url.hostname === "localhost" ||
    url.hostname === "[::1]"
  )
    return original(input, init);
  if (url.hostname === "queue.fal.run") {
    if (method === "POST") {
      const payload = JSON.parse(
        init?.body ||
          (input instanceof Request ? await input.clone().text() : "{}"),
      );
      if (payload.prompt?.includes("Fixture denied credentials"))
        return Response.json({ detail: "Fixture denied" }, { status: 401 });
      if (payload.prompt?.includes("Fixture lost acknowledgement"))
        throw new Error("Fixture connection closed after submission");
      const video = ["/image-to-video", "/reference-to-video", "/motion-control", "/upscale/video"].some(suffix => url.pathname.endsWith(suffix));
      const utility = url.pathname.endsWith("/bria/background/remove") ? "cutout" : url.pathname.endsWith("/clarity-upscaler") ? "upscale" : null;
      const photo = ["/nano-banana-3/edit", "/nano-banana-pro/edit","/nano-banana/edit", "/nano-banana-2", "/nano-banana-2/edit", "/image-editing/reframe"].some(suffix => url.pathname.endsWith(suffix));
      const compose = url.pathname.endsWith("/ffmpeg-api/compose");
      const extra=["/kling/v4.5-preview/draft-to-video","/fal-ai/elevenlabs/speech-to-text/scribe-v2","/elevenlabs/tts/eleven-v4","/fal-ai/ffmpeg-api/merge-audio-video"].includes(url.pathname);
      if (!video && !photo && !utility && !compose && !extra)
        throw new Error("Unexpected fixture model");
      const id = "fixture-" + randomUUID();
      if(url.pathname==="/kling/v4.5-preview/image-to-video" || url.pathname==="/meta/muse-video-2/image-to-video"){
        if(!Number.isInteger(payload.duration) || !(payload.image_url || payload.start_image_url) || !payload.prompt)throw new Error("Invalid film");
        accepted.set(id,{type:"take",seconds:payload.duration,draft:payload.resolution==="480p"});
      } else if(url.pathname.endsWith("/draft-to-video")){
        const draft=accepted.get(payload.draft_id);
        if(!draft?.draft || Object.keys(payload).length!==1) throw new Error("Unapproved draft");
        accepted.set(id,{type:"take",seconds:draft.seconds});
      } else if(url.pathname.endsWith("/motion-control")){
        if(!payload.video_url || !payload.image_url || payload.keep_original_sound!==false) throw Error("Motion file missing");
        accepted.set(id,{type:"take",seconds:7});
      } else if(url.pathname.endsWith("/eleven-v4")){
        if(!payload.text)throw Error("No script");
        accepted.set(id,"speech");
      } else if(url.pathname.endsWith("/merge-audio-video")){
        if(!payload.audio_url||!payload.video_url)throw Error("No tracks");
        accepted.set(id,{type:"take",seconds:10});
      } else if(url.pathname.endsWith("/scribe-v2")){
        if(!/^data:audio\/mp4;base64,|^https:\/\/fal\.media\/fixture\/speech\.mp3$/.test(payload.audio_url))throw Error("No audio track");
        accepted.set(id,"transcript");
      } else if (url.pathname.endsWith("/minimax/h3-max/image-to-video")) {
        if (typeof payload.prompt !== "string" || !payload.prompt.trim() || !payload.image_url ||
            payload.resolution !== "1080P" || !Number.isInteger(payload.duration) ||
            payload.duration < 5 || payload.duration > 15) throw new Error("Invalid H3 Max request.");
        accepted.set(id, { type: "take", seconds: payload.duration });
      } else if (url.pathname.endsWith("/o3/standard/reference-to-video")) {
        if (payload.duration !== "10" || payload.aspect_ratio !== "9:16" ||
          !payload.generate_audio || !payload.prompt?.includes("@Image1") ||
          payload.image_urls?.length !== 1) throw new Error("Invalid creator try-on.");
        accepted.set(id,{type:"take",seconds:10});
      } else if (compose) {
        accepted.set(id, fixtureAssembly(payload.tracks));
      } else if(utility) {
        const source=new URL(payload.image_url);
        if(source.hostname!=="127.0.0.1" || source.protocol!=="http:") throw Error("Fixture image must be a signed loopback resource.");
        const originalFile=await original(source);
        if(!originalFile.ok) throw Error("Fixture image unavailable.");
        const bytes=Buffer.from(await originalFile.arrayBuffer());
        const {width,height}=await sharp(bytes).metadata();
        accepted.set(id,{utility,width,height});
      } else if (video && payload.duration === "15") {
        if (!url.pathname.endsWith("/v3/pro/image-to-video") || payload.shot_type !== "customize" ||
            !Array.isArray(payload.multi_prompt) || payload.multi_prompt.length !== 3 || payload.prompt ||
            payload.multi_prompt.reduce((seconds, shot) => seconds + Number(shot.duration), 0) !== 15) {
          return Response.json({ detail: "Invalid fashion film storyboard" }, { status: 422 });
        }
        if (payload.generate_audio && (!payload.multi_prompt[0].prompt.includes("synchronized lips") ||
            payload.multi_prompt[0].duration !== "7")) throw new Error("Invalid spoken introduction.");
        accepted.set(id, "fashion-film");
      } else if (photo && /ivory blazer/i.test(payload.prompt || "")) {
        accepted.set(id, "blazer-portrait");
      } else accepted.set(id, video);
      return Response.json({ status: "IN_QUEUE", request_id: id });
    }
    const id = url.pathname.split("/requests/")[1]?.split("/")[0];
    if (!accepted.has(id)) return Response.json({}, { status: 404 });
    if (url.pathname.endsWith("/status"))
      return Response.json({ status: "COMPLETED", request_id: id });
    const video = accepted.get(id);
    if(video==="speech")return Response.json({audio:{url:"https://fal.media/fixture/speech.mp3"}});
    if(video==="transcript")return Response.json({words:[{type:"word",start:0.32,end:0.8,text:"Ready."},{type:"word",start:2.15,end:3.5,text:"Go."}]});
    if (video === "blazer-portrait") return Response.json(
      { images:[{ url: "https://fal.media/fixture/ivory-blazer.webp" }] },
      { headers: { "x-fal-request-id": id } },
    );
    if (video?.type === "take" || video?.type === "edit") {
      const file = "https://fal.media/fixture/minimax/" + id + ".mp4";
      return Response.json(video.type === "take" ? { video: { url: file },...(video.draft&&{draft_id:id,draft_expires_at:Date.now()+86400000}) } : { video_url: file },
        { headers: { "x-fal-request-id": id } });
    }
    if(typeof video==="object") return Response.json({image:{url:"https://fal.media/fixture/"+id+".png"}},{headers:{"x-fal-request-id":id}});
    return Response.json(
      video
        ? { video: { url: video === "fashion-film" ? "https://fal.media/fixture/fashion-film.mp4" : "https://fal.media/fixture/clip.mp4" } }
        : { images: [{ url: "https://fal.media/fixture/product.webp" }] },
      { headers: { "x-fal-request-id": id } },
    );
  }
  if (url.hostname === "fal.media") {
    if (url.pathname.startsWith("/fixture/minimax/")) {
      const file = sourceTake(url);
      if (!file) return new Response(null, { status: 404 });
      return timeline(file.seconds);
    }
    if(url.pathname.endsWith(".png")){
      const id=url.pathname.slice("/fixture/".length,-4), value=accepted.get(id);
      if(!value?.utility)throw Error("Unregistered utility output.");
      const scale=value.utility==="upscale"?2:1;
      const frame=sharp({create:{width:value.width*scale,height:value.height*scale,channels:4,background:{r:22,g:44,b:66,alpha:value.utility==="cutout"?0.5:1}}});
      return new Response(await frame.png().toBuffer(),{headers:{"content-type":"image/png"}});
    }
    if (url.pathname === "/fixture/fashion-film.mp4") {
      return new Response(await readFile("tests/fixtures/brand-fashion-film.mp4"), { headers: { "content-type": "video/mp4" } });
    }
    const film = url.pathname === "/fixture/clip.mp4";
    return new Response(
      await readFile(
        film
          ? "tests/fixtures/brand-sample.mp4"
          : url.pathname === "/fixture/ivory-blazer.webp"
            ? "public/home-studio/ivory-blazer-model.webp"
            : "public/editorial/holiday-party.webp",
      ),
      { headers: { "content-type": film ? "video/mp4" : "image/webp" } },
    );
  }
  if (url.hostname === "generativelanguage.googleapis.com" && url.pathname.endsWith("/models/fixture-model:generateContent") && method === "POST") {
    const body = JSON.parse(init?.body || (input instanceof Request ? await input.clone().text() : "{}"));
    const context = JSON.parse(body.contents[0].parts[0].text);
    if (body.generationConfig?.responseJsonSchema?.properties?.photography && context.draft && context.product?.name) {
      const providerText=body.contents[0].parts[0].text;
      if (/\b[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}\b|https?:\/\/|\/api\/brands\/|\/storage\/v1\//i.test(providerText) ||
          "asset_id" in context.product || "id" in context.product || "workspace" in context || "evidence" in context)
        throw new Error("Internal IDs or source links reached the model");
      if(context.product.name==="Trench coat" && (context.observedAd?.platform!=="meta" || context.observedAd?.format!=="IMAGE"))
        throw new Error("The permitted creative observation was lost");
      const creative={...context.draft,concept:"Fixture campaign concept for "+context.product.name};
      return Response.json({candidates:[{content:{role:"model",parts:[{text:JSON.stringify(creative)}]},finishReason:"STOP"}]});
    }
    const catalog = context.catalog;
    if (!catalog?.name || !body.generationConfig?.responseJsonSchema?.properties?.question)
      throw new Error("Missing catalog or campaign treatment schema");
    const plan = { angle: "detail", close: "portrait", lead: "materials", support: "details" };
    return Response.json({ candidates: [{ content: { role: "model", parts: [{ text: JSON.stringify({
      introduction: plan, detail: plan, question: plan,
    }) }] }, finishReason: "STOP" }] });
  }
  if (
    url.hostname === "api.scrapecreators.com" &&
    url.pathname === "/v1/facebook/adLibrary/search/ads"
  ) {
    const keyword = url.searchParams.get("query")?.trim();
    if (
      !keyword ||
      url.searchParams.get("country") !== "GB" ||
      url.searchParams.get("media_type") !== "IMAGE"
    )
      return Response.json(
        { success: false, credits_charged: 0 },
        { status: 400 },
      );
    const id = url.searchParams.has("cursor") ? "98202" : "98201";
    return Response.json({
      success: true,
      credits_charged: 1,
      searchResults: [
        {
          ad_archive_id: id,
          page_id: "803",
          page_name: "Test textile house",
          is_active: true,
          snapshot: {
            body: { text: `${keyword}. Discover the collection.` },
            display_format: "IMAGE",
            cta_text: "Shop now",
          },
        },
      ],
      cursor: ++sequence === 1 ? "next-observation" : null,
    });
  }
  throw new Error(
    "Test transport blocked an external request to " + url.hostname,
  );
};
