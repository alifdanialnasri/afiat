import { Navigate, Route, Routes } from "react-router-dom";
import { isOnboarded } from "./storage";
import { Onboarding } from "./screens/Onboarding";
import { Home } from "./screens/Home";
import { Sensitivities } from "./screens/Sensitivities";
import { Scan } from "./screens/Scan";
import { History } from "./screens/History";
import { Learn } from "./screens/Learn";
import { Profile } from "./screens/Profile";

export function App() {
  const onboarded = isOnboarded();

  return (
    <Routes>
      <Route
        path="/"
        element={onboarded ? <Navigate to="/home" replace /> : <Onboarding />}
      />
      <Route path="/home" element={onboarded ? <Home /> : <Navigate to="/" replace />} />
      <Route
        path="/sensitivities"
        element={onboarded ? <Sensitivities /> : <Navigate to="/" replace />}
      />
      <Route path="/scan" element={<Scan />} />
      <Route path="/history" element={<History />} />
      <Route path="/learn" element={<Learn />} />
      <Route path="/profile" element={<Profile />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
