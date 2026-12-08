import {
  fashionFilmDirections, fashionFilmDuration, fashionFilmPresets, fashionFilmScriptMaxLength,
  fashionFilmScriptMaxWords, type FashionFilmDirection,
} from "@/lib/brands/fashion-film";
import { miniMaxMaxSeconds, miniMaxMinSeconds, miniMaxPromptMaxLength } from "@/lib/brands/minimax-ad";
import styles from "./GenerationStudio.module.css";

export type FilmFormat = FashionFilmDirection | "clip" | "minimax";
const formats = [
  { id: "minimax", label: "Custom ad from a prompt", detail: "MiniMax H3 Max · 5–30s" },
  ...fashionFilmDirections.map(id => ({
    id, label: fashionFilmPresets[id].label, detail: `${fashionFilmDuration}s · ${id === "product-intro" ? "Spoken intro" : "Silent film"}`,
  })),
  { id: "clip", label: "Quick motion clip", detail: "5s · Camera motion" },
] satisfies { id: FilmFormat; label: string; detail: string }[];
const durations = Array.from({ length: miniMaxMaxSeconds - miniMaxMinSeconds + 1 }, (_, i) => miniMaxMinSeconds + i);

export function FilmFormatPicker({ value, onChange }: { value: FilmFormat; onChange: (format: FilmFormat) => void }) {
  return (
    <fieldset className={styles.filmFormats}>
      <legend>Ad format</legend>
      <div>
        {formats.map(format => (
          <button key={format.id} type="button" aria-pressed={format.id === value} onClick={() => onChange(format.id)}>
            <strong>{format.label}</strong>
            <span>{format.detail}</span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function MiniMaxBrief({ prompt, setPrompt, seconds, setSeconds, shots }: {
  prompt: string; setPrompt: (next: string) => void; seconds: number; setSeconds: (next: number) => void; shots: number;
}) {
  return (
    <section className={styles.customBrief} aria-label="Custom video brief">
      <label htmlFor="minimax-ad-prompt">Ad prompt</label>
      <textarea id="minimax-ad-prompt" name="adPrompt" required rows={4} value={prompt}
        maxLength={miniMaxPromptMaxLength} onChange={event => setPrompt(event.target.value)}
        aria-describedby="minimax-ad-help" placeholder="Follow the model as she walks into the light. Move in on the jacket’s embroidered cuff, then pull back as she turns." />
      <small id="minimax-ad-help">Describe the action, camera movement, sound and final shot. For a modeling ad, start with a photo of someone wearing the garment.</small>
      <div className={styles.durationControl}>
        <label htmlFor="minimax-ad-duration">Ad duration
          <select id="minimax-ad-duration" name="durationSeconds" value={seconds} onChange={event => setSeconds(Number(event.target.value))}>
            {durations.map(duration => <option key={duration} value={duration}>{duration} seconds</option>)}
          </select>
        </label>
        <p aria-live="polite">{shots === 1 ? "One continuous take" : `${shots} takes edited together`} · 1080p generation · MP4 export</p>
      </div>
    </section>
  );
}

export function FilmStoryboard({ direction, script, onScript, error }: {
  direction: FashionFilmDirection; script: string; onScript: (script: string) => void; error: string | null;
}) {
  const preset = fashionFilmPresets[direction];
  const words = script.trim().split(/\s+/).filter(Boolean).length;
  return (
    <section className={styles.storyboard} aria-label="Shot plan">
      <h3>Shot plan</h3>
      <p>{preset.description}</p>
      <ol>
        {preset.shots.map((shot, index) => {
          const start = preset.shots.slice(0, index).reduce((sum, previous) => sum + previous.seconds, 0);
          return <li key={shot.label}><span>{start}–{start + shot.seconds}s</span>
            <details><summary>{shot.label}</summary><p>{shot.direction}</p></details>
          </li>;
        })}
      </ol>
      {direction === "product-intro" && (
        <div className={styles.spokenCopy}>
          <label htmlFor="film-script">Presenter’s spoken line</label>
          <textarea id="film-script" name="filmScript" value={script} required rows={2}
            maxLength={fashionFilmScriptMaxLength} aria-invalid={Boolean(error)}
            aria-describedby={error ? "film-script-help film-script-error" : "film-script-help"} onChange={event => onScript(event.target.value)} />
          <small id="film-script-help">Write in English. Include a short call to action if you want one spoken. {words}/{fashionFilmScriptMaxWords} words.</small>
          {error && <p id="film-script-error" role="alert" className={styles.error}>{error}</p>}
        </div>
      )}
    </section>
  );
}
