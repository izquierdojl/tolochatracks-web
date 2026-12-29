import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { AboutRedirect } from "./auth/AboutRedirect.tsx";
import { RequireSession } from "./auth/RequireSession.tsx";
import { SessionWatcher } from "./auth/SessionWatcher.tsx";
import { Layout } from "./components/Layout.tsx";
import { Loading } from "./components/ui.tsx";
import { AccessoriesPage } from "./pages/AccessoriesPage.tsx";
import { AccessoryPage } from "./pages/AccessoryPage.tsx";
import { AccessoryTypesPage } from "./pages/AccessoryTypesPage.tsx";
import { AccountsPage } from "./pages/AccountsPage.tsx";
import { ActivityPage } from "./pages/ActivityPage.tsx";
import { ChangePasswordPage } from "./pages/ChangePasswordPage.tsx";
import { HomePage } from "./pages/HomePage.tsx";
import { ImportPage } from "./pages/ImportPage.tsx";
import { LoginPage } from "./pages/LoginPage.tsx";
import { NotFoundPage } from "./pages/NotFoundPage.tsx";
import { SettingsPage } from "./pages/SettingsPage.tsx";
import { TagsPage } from "./pages/TagsPage.tsx";
import { TracksPage } from "./pages/TracksPage.tsx";
import { TrashPage } from "./pages/TrashPage.tsx";

// Aparte, para que el mapa y las gráficas no pesen en las demás páginas.
const TrackPage = lazy(async () => ({
  default: (await import("./pages/TrackPage.tsx")).TrackPage,
}));

export function App() {
  return (
    <>
      <SessionWatcher />
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<HomePage />} />
          {/* Direcciones anteriores. */}
          <Route path="/acerca" element={<AboutRedirect />} />
          <Route path="/cuenta" element={<Navigate to="/configuracion" replace />} />
          <Route path="/acceso" element={<LoginPage />} />
          <Route element={<RequireSession level="session" />}>
            <Route path="/cambiar-clave" element={<ChangePasswordPage />} />
          </Route>
          <Route element={<RequireSession level="account" />}>
            <Route path="/registro" element={<ActivityPage />} />
            <Route path="/configuracion" element={<SettingsPage />} />
            <Route path="/importar" element={<ImportPage />} />
            <Route path="/rutas" element={<TracksPage />} />
            <Route path="/accesorios" element={<AccessoriesPage />} />
            <Route path="/accesorios/nuevo" element={<AccessoryPage />} />
            <Route path="/accesorios/tipos" element={<AccessoryTypesPage />} />
            <Route path="/accesorios/:id" element={<AccessoryPage />} />
            <Route path="/etiquetas" element={<TagsPage />} />
            <Route path="/papelera" element={<TrashPage />} />
            <Route
              path="/rutas/:id"
              element={
                <Suspense fallback={<Loading />}>
                  <TrackPage />
                </Suspense>
              }
            />
          </Route>
          <Route element={<RequireSession level="admin" />}>
            <Route path="/administracion/cuentas" element={<AccountsPage />} />
          </Route>
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </>
  );
}
