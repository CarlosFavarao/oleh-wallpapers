import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { CHANGED_EVENT, type WallpaperBridge } from "./bridge";
import { WallpaperApp } from "./wallpaper-app";

const bridge: WallpaperBridge = {
  getActive: () => invoke("get_active_wallpaper"),
  readActivePackage: () => invoke("read_active_package"),
  onChanged: (listener) => listen(CHANGED_EVENT, listener),
  reportStopped: (report) => invoke("report_wallpaper_stopped", report),
};

const container = document.getElementById("root");
if (!container) {
  throw new Error("Missing #root element");
}

createRoot(container).render(
  <StrictMode>
    <WallpaperApp bridge={bridge} />
  </StrictMode>,
);
