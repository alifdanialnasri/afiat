import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, useLocation } from "react-router-dom";
import "@fontsource-variable/fraunces";
import "@fontsource-variable/inter";
import "./theme.css";
import { App } from "./App";
import { LangProvider } from "./i18n/LangContext";
import { ScanProvider } from "./scanContext";
import { BackgroundBlobs } from "./components/BackgroundBlobs";

/**
 * Soft fade + 12px slide-up on route change (~250ms). The keyed div
 * sits INSIDE ScanProvider (main.tsx), so remounting it on navigation
 * never destroys the in-memory scan state.
 */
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
        <ScanProvider>
          <RouteTransition>
            <App />
          </RouteTransition>
        </ScanProvider>
      </LangProvider>
    </BrowserRouter>
  </StrictMode>
);
