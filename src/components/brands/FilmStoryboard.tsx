import {
  fashionFilmDirections, fashionFilmDuration, fashionFilmPresets, fashionFilmScriptMaxLength,
  fashionFilmScriptMaxWords, type FashionFilmDirection,
} from "@/lib/brands/fashion-film";
import styles from "./GenerationStudio.module.css";

type Format = FashionFilmDirection | "clip";

export function FilmFormatPicker({ value, onChange }: { value: Format; onChange: (format: Format) => void }) {
  return (
    <fieldset className={styles.filmFormats}>
      <legend>Ad format</legend>
      <div>
        {([...fashionFilmDirections, "clip"] as const).map(format => (
          <button key={format} type="button" aria-pressed={format === value} onClick={() => onChange(format)}>
            <strong>{format === "clip" ? "Quick motion clip" : fashionFilmPresets[format].label}</strong>
            <span>{format === "clip" ? "5s · Camera motion" : `${fashionFilmDuration}s · ${format === "product-intro" ? "Spoken intro" : "Silent film"}`}</span>
          </button>
        ))}
      </div>
    </fieldset>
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
