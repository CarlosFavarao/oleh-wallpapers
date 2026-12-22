import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { defaultTheme, ThemeProvider } from "../src/theme";
import { Specimen } from "./specimen";

const container = document.getElementById("root");
if (!container) throw new Error("missing #root");

createRoot(container).render(
  <StrictMode>
    <ThemeProvider theme={defaultTheme}>
      <Specimen />
    </ThemeProvider>
  </StrictMode>,
);
