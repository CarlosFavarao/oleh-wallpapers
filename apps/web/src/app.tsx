import { useState } from "react";
import { CATALOG, isWallpaperId, WALLPAPER_IDS, type WallpaperId } from "./catalog";
import { type Playback, WallpaperStage } from "./wallpaper-stage";

function initialWallpaper(): WallpaperId {
  const requested = new URLSearchParams(window.location.search).get("wallpaper");
  return isWallpaperId(requested) ? requested : "plasma";
}

export function App() {
  const [id, setId] = useState(initialWallpaper);
  const [playback, setPlayback] = useState<Playback>("playing");

  return (
    <>
      <WallpaperStage entry={CATALOG[id]} playback={playback} />
      <div style={{ position: "fixed", top: 8, left: 8, background: "#000", color: "#fff" }}>
        <select
          aria-label="Wallpaper"
          value={id}
          onChange={(event) => {
            const next = event.target.value;
            if (isWallpaperId(next)) setId(next);
          }}
        >
          {WALLPAPER_IDS.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => setPlayback(playback === "playing" ? "paused" : "playing")}
        >
          {playback === "playing" ? "Pause" : "Play"}
        </button>
      </div>
    </>
  );
}
