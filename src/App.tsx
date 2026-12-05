/** LembaraSmart application entry point: state, feature actions and UI wiring. 
 * Pages live in src/app/AppContent.tsx and src/features/.
 */
import "./styles/global.css";
import "./styles/buttons.css";
import "./styles/sections.css";
import "./styles/responsive.css";
import SiteHeader from "./components/layout/SiteHeader";
import AppContent from "./app/AppContent";
import { useLibraryState } from "./app/useLibraryState";
import { createAuthActions } from "./features/auth/authActions";
import { createBookActions } from "./features/admin/bookActions";
import { createFavoriteActions } from "./features/favorites/favoriteActions";
import { createLoanActions } from "./features/circulation/loanActions";

export default function App() {
  const state = useLibraryState();
  const authActions = createAuthActions(state);
  const bookActions = createBookActions(state);
  const favoriteActions = createFavoriteActions(state);
  const loanActions = createLoanActions(state);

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

      <AppContent
        state={state}
        authActions={authActions}
        bookActions={bookActions}
        favoriteActions={favoriteActions}
        loanActions={loanActions}
      />

      <footer className="footer">
        <span>LembaraSmart</span>
        <span>Designed &amp; Developed by Kahfi Fauzan Habibi</span>
      </footer>
    </div>
  );
}
