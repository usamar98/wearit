export const fashionFilmDirections = ["runway", "editorial", "product-intro"] as const;
export type FashionFilmDirection = (typeof fashionFilmDirections)[number];
export const fashionFilmDuration = 15;
export const fashionFilmScriptMaxWords = 15;
export const fashionFilmScriptMaxLength = 120;

type FilmShot = { label: string; seconds: number; direction: string };
type FilmPreset = { label: string; description: string; shots: readonly FilmShot[] };

export const fashionFilmPresets = {
  runway: {
    label: "Runway walk",
    description: "Follow the model down the runway, cut to the garment in motion, then hold on the final turn.",
    shots: [
      { label: "Walk toward camera", seconds: 5, direction: "Open on the supplied pose. The model steps into a measured runway walk. Track backward at their pace at waist height, widening to show their stride and the garment together. Keep the face and feet inside the frame." },
      { label: "Follow the stride", seconds: 6, direction: "Cut on a planted foot to a three-quarter tracking shot on the same side of the walking axis. Travel alongside the model for two more steps. Frame the garment closely enough to see how its outline changes with each step. Keep the walk continuous across the cut." },
      { label: "Turn and hold", seconds: 4, direction: "Cut wide as the model reaches their mark. They plant one foot, make a controlled quarter turn toward the lens and hold the pose. Frame the whole outfit slightly off-center, leaving clean space beside it for an end-card overlay." },
    ],
  },
  editorial: {
    label: "Editorial model showcase",
    description: "Move from a sculpted pose to a fabric close-up, then reveal the silhouette in a second pose.",
    shots: [
      { label: "Strike the first pose", seconds: 4, direction: "Start on the supplied pose. The model shifts weight to one hip and turns one shoulder toward the existing key light. Orbit a few degrees around them, keeping the garment's silhouette clear and the model's feet planted." },
      { label: "Show the fabric", seconds: 6, direction: "Cut to a close insert of one fabric detail visible in the photograph. The model lightly touches that detail and releases it. Keep fingertip contact natural. Rack focus from the fingertips to the surface as it settles, revealing its actual texture." },
      { label: "Reveal the silhouette", seconds: 5, direction: "Match cut from the resting hand to a wider portrait. The model opens their stance and looks just past the lens. Ease the camera back until the whole garment reads cleanly. Hold the last beat with quiet background beside the model for an end-card overlay." },
    ],
  },
  "product-intro": {
    label: "Spoken product introduction",
    description: "The model introduces the garment in your words, demonstrates one detail and turns to show the fit.",
    shots: [
      { label: "Speak to camera", seconds: 7, direction: "Open on the reference model, framed for eye contact with the entire mouth visible. The model addresses the lens in a relaxed conversational voice. Keep the camera steady and the mouth unobstructed until the line is complete." },
      { label: "Demonstrate a detail", seconds: 4, direction: "Cut to the garment. The same presenter traces one edge or seam already visible in the photo with a fingertip and releases it. Keep the garment sharp and record soft room tone only." },
      { label: "Show the fit", seconds: 4, direction: "Cut back wide. The presenter makes a small half step and turns three-quarters to show how the garment sits, then holds a friendly look to camera. Leave clear space beside the presenter for an end-card overlay. Continue the same room tone without speech." },
    ],
  },
} satisfies Record<FashionFilmDirection, FilmPreset>;

export function isFashionFilmDirection(value: unknown): value is FashionFilmDirection {
  return fashionFilmDirections.some((direction) => direction === value);
}

export function fashionFilmInputError(direction: unknown, script?: unknown): string | null {
  if (!isFashionFilmDirection(direction)) return "Choose a fashion film format.";
  if (direction !== "product-intro") {
    return script === undefined || script === "" ? null : "Spoken copy is available for the product introduction.";
  }
  if (typeof script !== "string" || !/[\p{L}\p{N}]/u.test(script)) return "Add a short line for the presenter to say.";
  const line = script.trim();
  if (line.length > fashionFilmScriptMaxLength || line.split(/\s+/u).length > fashionFilmScriptMaxWords) {
    return `Keep the presenter line to ${fashionFilmScriptMaxWords} words and ${fashionFilmScriptMaxLength} characters so it fits the opening shot.`;
  }
  return null;
}

export function defaultFashionFilmScript(productName: string): string {
  const name = productName.trim().replace(/\s+/gu, " ").replace(/[.!?]+$/u, "");
  const line = `a closer look at ${name}. watch the shape as i turn.`;
  if (/[\p{L}\p{N}]/u.test(name) && !fashionFilmInputError("product-intro", line)) return line;
  return "take a closer look at this piece. watch how it moves as i turn.";
}

export function buildFashionFilmShots(direction: FashionFilmDirection, productName: string, script?: string) {
  const error = fashionFilmInputError(direction, script);
  if (error) throw new Error(error);

  const name = productName.trim().replace(/\s+/gu, " ").slice(0, 80);
  const source = name ? `The featured garment is ${JSON.stringify(name)}.` : "Feature the garment in the approved photograph.";
  const continuity = "Keep the reference model, garment cut, color, pattern, styling, lighting and location consistent. Add no graphics or lettering.";
  return fashionFilmPresets[direction].shots.map((shot, index) => {
    const parts = [shot.direction, continuity];
    if (index === 0) {
      parts.unshift(source);
      if (direction === "product-intro" && script) {
        parts.push(`The presenter says this English line once, verbatim, with synchronized lips: ${JSON.stringify(script.trim())}`);
      }
    }
    return { prompt: parts.join(" "), duration: String(shot.seconds) };
  });
}
