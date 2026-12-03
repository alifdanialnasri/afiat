import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import "@fontsource-variable/fraunces";
import "@fontsource-variable/inter";
import "./theme.css";
import { App } from "./App";
import { LangProvider } from "./i18n/LangContext";

const router = createBrowserRouter([
  {
    path: "/",
    element: (
      <LangProvider>
        <App />
      </LangProvider>
    ),
  },
]);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>
);
