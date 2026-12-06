/** LembaraSmart application entry point: state, feature actions and UI wiring. 
 * Pages live in src/app/AppPages.tsx and src/features/.
 */
import "./styles/global.css";
import "./styles/buttons.css";
import "./styles/sections.css";
import "./styles/responsive.css";
import SiteHeader from "./components/layout/SiteHeader";
import StaffNavigation from "./components/layout/StaffNavigation";
import { isStaff } from "./shared/types";
import "./styles/staff-workspace.css";
import AppPages from "./app/AppPages";
import { useAppState } from "./app/useAppState";
import { createLoginAuthActions } from "./features/LoginAuth/loginAuthActions";
import { createManajemenBukuActions } from "./features/ManajemenBuku/manajemenBukuActions";
import { createFavoritBukuActions } from "./features/FavoritBuku/favoritBukuActions";
import { createPeminjamanBukuActions } from "./features/PeminjamanBuku/peminjamanBukuActions";

export default function App() {
  const state = useAppState();
  const loginAuthActions = createLoginAuthActions(state);
  const manajemenBukuActions = createManajemenBukuActions(state);
  const favoritBukuActions = createFavoritBukuActions(state);
  const peminjamanBukuActions = createPeminjamanBukuActions(state);

  const staffWorkspace = Boolean(state.user && isStaff(state.user.role) && !state.setupRequired);
  return (
    <div className={staffWorkspace ? "site ls-staff-workspace" : "site"}>
      {staffWorkspace && state.user && <StaffNavigation user={state.user} view={state.view} onGo={view => {
        if (view === "admin") state.setFormOpen(false);
        state.setView(view);
      }} />}
      <SiteHeader
        user={state.user}
        setupRequired={state.setupRequired}
        view={state.view}
        busy={state.busy}
        setView={state.setView}
        setFormOpen={state.setFormOpen}
        onLogin={() => {
          state.resetMessages();
          state.setAuthMode("login");
          state.setForgotOpen(false);
        }}
        onLogout={() => void loginAuthActions.logout()}
        onProfile={() => {
          state.resetMessages();
          state.setAuthMode(null);
          state.setForgotOpen(false);
          state.setView("profile");
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
        onViewLoan={id => {
          state.setSelectedLoanId(id);
          state.setView("loans");
        }}
      />

      <AppPages
        state={state}
        loginAuthActions={loginAuthActions}
        manajemenBukuActions={manajemenBukuActions}
        favoritBukuActions={favoritBukuActions}
        peminjamanBukuActions={peminjamanBukuActions}
      />

      <footer className="footer">
        <span>LembaraSmart</span>
        <span>Designed &amp; Developed by Kahfi Fauzan Habibi</span>
      </footer>
    </div>
  );
}
