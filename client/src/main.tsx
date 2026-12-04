import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, useLocation } from "react-router-dom";
import "@fontsource-variable/fraunces";
import "@fontsource-variable/inter";
import "./theme.css";
import { App } from "./App";
import { LangProvider } from "./i18n/LangContext";
import { BackgroundBlobs } from "./components/BackgroundBlobs";

/** Soft fade + 12px slide-up on route change (~250ms). */
function RouteTransition({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  return (
    <div key={location.pathname} className="route-transition">
      {children}
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <LangProvider>
        <BackgroundBlobs />
        <RouteTransition>
          <App />
        </RouteTransition>
      </LangProvider>
    </BrowserRouter>
  </StrictMode>
);
