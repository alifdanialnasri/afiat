import { Navigate, Route, Routes, useParams } from "react-router-dom";
import { isOnboarded } from "./storage";
import { Onboarding } from "./screens/Onboarding";
import { Home } from "./screens/Home";
import { Sensitivities } from "./screens/Sensitivities";
import { Scan } from "./screens/Scan";
import { Review } from "./screens/Review";
import { Result } from "./screens/Result";
import { History } from "./screens/History";
import { SafePicks } from "./screens/SafePicks";
import { Feedback } from "./screens/Feedback";
import { Learn } from "./screens/Learn";
import { Profile } from "./screens/Profile";
import { Sources } from "./screens/Sources";
import { getHistory } from "./history";
import type { HistoryEntry } from "./history";

/** Resolve a saved entry for the read-only result view. */
function entryForId(id?: string): HistoryEntry | undefined {
  if (!id) return undefined;
  return getHistory().find((e) => e.id === id);
}

function ResultEntryLoader() {
  const { id } = useParams();
  const entry = entryForId(id);
  if (!entry) return <Navigate to="/history" replace />;
  return <Result entry={entry} />;
}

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
      <Route path="/review" element={<Review />} />
      <Route path="/result" element={<Result />} />
      <Route path="/result/:id" element={<ResultEntryLoader />} />
      <Route path="/history" element={<History />} />
      <Route path="/picks" element={<SafePicks />} />
      <Route path="/learn" element={<Learn />} />
      <Route path="/feedback" element={<Feedback />} />
      <Route path="/profile" element={<Profile />} />
      <Route path="/sources" element={<Sources />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
