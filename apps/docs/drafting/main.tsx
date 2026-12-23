import "./app.css";
import { Toaster } from "@orz/ui/components/sonner";
import { ThemeProvider } from "@orz/ui/theme";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createThemes } from "../src/themes.ts";

const root = document.getElementById("root");
if (!root) throw new Error("no #root");

// Each on its own, so the Tasks page fetches none of what Releases shows its files with.
const Demo =
  root.dataset.demo === "tasks"
    ? (await import("../src/demos/tasks/tasks.tsx")).Tasks
    : (await import("../src/demos/releases/releases.tsx")).Releases;

createRoot(root).render(
  <StrictMode>
    <ThemeProvider store={createThemes()}>
      <div className="page">
        <Demo />
      </div>
      <Toaster />
    </ThemeProvider>
  </StrictMode>,
);
