import { motion } from "framer-motion";
import { ErrorBoundary } from "./components/ErrorBoundary.tsx";
import type { ReactNode } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { ChatWidget } from "./components/ChatAssistant.tsx";
import { PublicFooter, PublicHeader } from "./components/Layout.tsx";
import { Skeleton, ToastProvider } from "./components/ui.tsx";
import { AuthProvider, homeFor, useAuth, type User } from "./lib/auth.tsx";
import { LiveProvider } from "./lib/live.tsx";
import AdminApp from "./pages/admin.tsx";
import DoctorApp from "./pages/doctor.tsx";
import FdePage from "./pages/Fde.tsx";
import HomePage from "./pages/Home.tsx";
import LoginPage from "./pages/Login.tsx";
import PatientApp from "./pages/patient.tsx";
import { AgentsFlow } from "./pages/AgentsFlow.tsx";
import { useClinicConfig } from "./lib/config.ts";

function Public({ children }: { children: ReactNode }) {
  return (
    <>
      <PublicHeader />
      <motion.main initial={{ opacity: 0.001 }} animate={{ opacity: 1 }} transition={{ duration: 0.25 }}><ErrorBoundary>{children}</ErrorBoundary></motion.main>
      <PublicFooter />
      <ChatWidget />
    </>
  );
}

function RequireRole({ role, children }: { role: User["role"]; children: ReactNode }) {
  const { user, ready } = useAuth();
  const loc = useLocation();
  if (!ready) return <div className="mx-auto max-w-md space-y-3 p-10"><Skeleton className="h-10" /><Skeleton className="h-40" /></div>;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname)}&role=${role}`} replace />;
  if (user.role !== role) return <Navigate to={homeFor(user.role)} replace />;
  return <>{children}</>;
}

function NotFound() {
  return (
    <div className="mx-auto max-w-lg px-4 py-24 text-center">
      <p className="font-display text-6xl font-bold text-brand">404</p>
      <h1 className="mt-4 text-2xl font-bold">Page not found</h1>
      <p className="mt-2 text-muted">The page you are looking for does not exist or has moved.</p>
      <a href="/" className="mt-6 inline-block rounded-xl bg-brand px-5 py-2.5 text-sm font-medium text-white">Back to home</a>
    </div>
  );
}

function AppRoutes() {
  useClinicConfig(); // re-renders the app when the admin changes the clinic configuration
  const loc = useLocation();
  return (
      <ErrorBoundary resetKey={loc.pathname}>
        <Routes location={loc}>
          <Route path="/" element={<Public><HomePage /></Public>} />
          <Route path="/fde" element={<Public><FdePage /></Public>} />
          <Route path="/how-agents-work" element={<Public><div className="mx-auto max-w-6xl px-4 py-12 md:px-6"><AgentsFlow /></div></Public>} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/patient/*" element={<RequireRole role="patient"><PatientApp /></RequireRole>} />
          <Route path="/doctor/*" element={<RequireRole role="doctor"><DoctorApp /></RequireRole>} />
          <Route path="/admin/*" element={<RequireRole role="admin"><AdminApp /></RequireRole>} />
          <Route path="*" element={<Public><NotFound /></Public>} />
        </Routes>
      </ErrorBoundary>
  );
}

function Shell() {
  const { token } = useAuth();
  return (
    <LiveProvider token={token}>
      <AppRoutes />
    </LiveProvider>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <Shell />
      </AuthProvider>
    </ToastProvider>
  );
}
