import { StrictMode, useEffect, useRef } from "react";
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
 *
 * On animationend the animation class is removed: a filled animation
 * leaves a computed transform (even an identity matrix), which would
 * make this wrapper the containing block for position: fixed
 * children - the bottom tab bar would scroll with the page instead
 * of staying pinned to the viewport.
 */
function RouteTransition({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const done = () => el.classList.add("route-done");
    el.addEventListener("animationend", done, { once: true });
    return () => el.removeEventListener("animationend", done);
  }, [location.pathname]);

  return (
    <div key={location.pathname} className="route-transition" ref={ref}>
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
