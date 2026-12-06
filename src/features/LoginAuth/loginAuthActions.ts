/** Email/Google login, registration initiation, and logout. 
 * OTP verification screens remain in their own TSX components.
 */
import type { FormEvent } from "react";
import { GoogleAuthProvider, signInWithPopup, signOut } from "@firebase/auth";
import { auth as firebaseAuth } from "../../firebase";
import { isStaff, staffDashboardView } from "../../shared/types";
import { api, jsonRequest } from "../../shared/api";
import type { useAppState } from "../../app/useAppState";
import {appViewFromPath,isRoleAllowedOnView} from "../../app/paymentRoutes";

type AppState = ReturnType<typeof useAppState>;

export function createLoginAuthActions(state: AppState) {
  const {
    authMode,
    busy,
    setBusy,
    resetMessages,
    authForm,
    setRegisterEmail,
    setRegistrationDelivery,
    setAuthMode,
    setMessage,
    setPendingLoginEmail,
    setPendingLoginDelivery,
    setAuthForm,
    setUser,
    setSetupRequired,
    setGoogleLinked,
    loadFavorites,
    loadAdmin,
    setError,
    setWelcomeMember,
    setForgotOpen,
    setFavorites,
    setAdminBooks,
    setView,
    setFormOpen
  } = state;

  async function handleAuth(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!authMode || busy) return;

    setBusy(true);
    resetMessages();

    try {
      const url =
        authMode === "register"
          ? "/api/auth/register"
          : "/api/auth/login";

      const result = await api(
        url,
        jsonRequest(
          "POST",
          authForm
        )
      );

      if (authMode === "register") {
        if (!result.pending) throw new Error("Pendaftaran belum dikirim sebagai OTP.");
        setRegisterEmail(authForm.email.trim().toLowerCase());
        setRegistrationDelivery(result.delivery === "local" ? "local" : "email");
        setAuthMode(null);
        setMessage(result.message || "Permintaan kode OTP berhasil diproses.");
        return;
      }

      if (result.pending_otp && authMode === "login") {
        setPendingLoginEmail(authForm.email.trim().toLowerCase());
        setPendingLoginDelivery(result.delivery === "local" ? "local" : "email");
        setAuthForm(previous => ({...previous, password:""}));
        setAuthMode(null);
        setMessage(result.message || "Masukkan kode OTP yang diterima melalui email untuk menyelesaikan login.");
        return;
      }

      if (!result.user) {
        throw new Error("Respons akun tidak valid.");
      }

      setUser(result.user);
      setView((appViewFromPath(window.location.pathname) &&
          appViewFromPath(window.location.pathname)!=="home" && isRoleAllowedOnView(appViewFromPath(window.location.pathname)!,result.user.role))
          ? appViewFromPath(window.location.pathname)! : staffDashboardView(result.user.role),
          result.user.role);
      setSetupRequired(Boolean(result.setup_required));
      setGoogleLinked(Boolean(result.google_linked));
      setAuthMode(null);

      setAuthForm({
        display_name: "",
        email: "",
        password: "",
      });

      if (!result.setup_required) await loadFavorites();

      if (!result.setup_required && isStaff(result.user.role)) {
        await loadAdmin();
      }

      setMessage(
        `Selamat datang, ${result.user.display_name}!`
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Login gagal."
      );
    } finally {
      setBusy(false);
    }
  }

  // Google dipakai untuk autentikasi, sementara sesi aplikasi tetap cookie D1.
  // Akun Owner/Admin lama hanya bisa di-link setelah login D1.
  async function handleGoogle(link = false) {
    if (busy) return;
    if (!firebaseAuth) {
      setError("Firebase belum dikonfigurasi. Periksa VITE_FIREBASE_* di .env.local.");
      return;
    }
    setBusy(true);
    resetMessages();
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      const signedIn = await signInWithPopup(firebaseAuth, provider);
      const idToken = await signedIn.user.getIdToken();
      const result = await api(
        link ? "/api/auth/firebase/link" : "/api/auth/firebase/google",
        jsonRequest("POST", { idToken })
      );

      if (link) {
        setGoogleLinked(true);
        setMessage("Akun Google berhasil dihubungkan. Login Google sudah aktif.");
      } else {
        if (!result.user) throw new Error("Akun dari backend belum diterima.");
        setUser(result.user);
        setView((appViewFromPath(window.location.pathname) &&
          appViewFromPath(window.location.pathname)!=="home" && isRoleAllowedOnView(appViewFromPath(window.location.pathname)!,result.user.role))
          ? appViewFromPath(window.location.pathname)! : staffDashboardView(result.user.role),
          result.user.role);
        setWelcomeMember(result.new_account ? result.user : null);
        const me = await api("/api/auth/me");
        setSetupRequired(Boolean(me.setup_required));
        setGoogleLinked(true);
        setAuthMode(null);
        setRegisterEmail("");
        setForgotOpen(false);
        setAuthForm({ display_name: "", email: "", password: "" });
        if (!me.setup_required) await loadFavorites();
        if (!me.setup_required && isStaff(result.user.role)) await loadAdmin();
        setMessage(`Selamat datang, ${result.user.display_name}!`);
      }
    } catch (cause) {
      const info = cause instanceof Error ? cause.message : "Login Google gagal.";
      setError(info.includes("popup-closed-by-user")
        ? "Login Google dibatalkan."
        : info);
    } finally {
      // Akun Firebase tidak dipakai sebagai sesi kedua yang terpisah.
      await signOut(firebaseAuth).catch(() => undefined);
      setBusy(false);
    }
  }

  async function logout() {
    if (busy) return;

    setBusy(true);
    resetMessages();

    try {
      await api("/api/auth/logout", {
        method: "POST",
      });

      setUser(null);
      setWelcomeMember(null);
      setGoogleLinked(false);
      setSetupRequired(false);
      setFavorites([]);
      setAdminBooks([]);

      setView("home");
      setFormOpen(false);

      setMessage(
        "Kamu sudah logout."
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Gagal logout."
      );
    } finally {
      setBusy(false);
    }
  }

  return { handleAuth, handleGoogle, logout };
}
