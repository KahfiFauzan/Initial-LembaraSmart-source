/** LembaraSmart application entry point: state, feature actions and UI wiring. 
 * Pages live in src/app/AppPages.tsx and src/features/.
 */
import "./styles/global.css";
import "./styles/buttons.css";
import "./styles/sections.css";
import "./styles/responsive.css";
import SiteHeader from "./components/layout/SiteHeader";
import AppPages from "./app/AppPages";
import { useAppState } from "./app/useAppState";
import { createAuthActions } from "./features/auth/authActions";
import { createBookManagementActions } from "./features/admin/bookManagementActions";
import { createFavoriteActions } from "./features/favorites/favoriteActions";
import { createLoanRequestActions } from "./features/circulation/loanRequestActions";

export default function App() {
  const state = useAppState();
  const authActions = createAuthActions(state);
  const bookManagementActions = createBookManagementActions(state);
  const favoriteActions = createFavoriteActions(state);
  const loanRequestActions = createLoanRequestActions(state);

  return (
    <div className="site">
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
        onLogout={() => void authActions.logout()}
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
        authActions={authActions}
        bookManagementActions={bookManagementActions}
        favoriteActions={favoriteActions}
        loanRequestActions={loanRequestActions}
      />

      <footer className="footer">
        <span>LembaraSmart</span>
        <span>Designed &amp; Developed by Kahfi Fauzan Habibi</span>
      </footer>
    </div>
  );
}
