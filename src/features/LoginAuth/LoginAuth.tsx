import type {Dispatch,SetStateAction,FormEvent} from "react";
import "./LoginAuth.css";
import { Input } from "../../components/ui/input";
import GoogleAuthButton from "./GoogleAuthButton";
type Mode="login"|"register";
type AuthForm={display_name:string;email:string;password:string};
type Props={authMode:Mode;authForm:AuthForm;setAuthForm:Dispatch<SetStateAction<AuthForm>>;
 busy:boolean;handleAuth:(event:FormEvent<HTMLFormElement>)=>Promise<void>;
 setAuthMode:(mode:Mode|null)=>void; setForgotOpen:(value:boolean)=>void;resetMessages:()=>void;handleGoogle:()=>Promise<void>;};
export default function LoginAuth({authMode,authForm,setAuthForm,busy,handleAuth,setAuthMode,setForgotOpen,resetMessages,handleGoogle}:Props){
 return (
<section className="auth-panel">
            <div className="section-head">
              <div>
                <span className="eyebrow light">
                  AKUN ANGGOTA
                </span>

                <h2>
                  {authMode === "login"
                    ? "Masuk ke akun"
                    : "Daftar akun baru"}
                </h2>
                <p className="auth-method-explainer">
                  {authMode === "login"
                    ? "Gunakan email dan password yang sudah didaftarkan, termasuk Gmail, atau pilih akun Google di bawah."
                    : "Daftar menggunakan email apa pun, termasuk Gmail. Kami akan memverifikasi alamat tersebut dengan kode OTP."}
                </p>
              </div>

              <button
                className="button button-ghost"
                onClick={() => {
                  setAuthMode(null);
                  resetMessages();
                }}
              >
                Tutup
              </button>
            </div>

            <form
              className="auth-form"
              onSubmit={(e) =>
                void handleAuth(e)
              }
            >
              {authMode === "register" && (
                <label>
                  Nama panggilan

                  <Input
                    required
                    minLength={2}
                    maxLength={50}
                    value={
                      authForm.display_name
                    }
                    onChange={(e) =>
                      setAuthForm({
                        ...authForm,
                        display_name:
                          e.target.value,
                      })
                    }
                    autoComplete="nickname"
                  />
                </label>
              )}

              <label>
                Email

                <Input
                  required
                  type="email"
                  value={authForm.email}
                  onChange={(e) =>
                    setAuthForm({
                      ...authForm,
                      email: e.target.value,
                    })
                  }
                  autoComplete="email"
                />
              </label>

              <label>
                Kata sandi

                <Input
                  required
                  type="password"
                  minLength={
                    authMode === "register"
                      ? 10
                      : 1
                  }
                  value={authForm.password}
                  onChange={(e) =>
                    setAuthForm({
                      ...authForm,
                      password: e.target.value,
                    })
                  }
                  autoComplete={
                    authMode === "login"
                      ? "current-password"
                      : "new-password"
                  }
                />
              </label>

              <button
                className="button button-primary"
                disabled={busy}
              >
                {busy
                  ? "Memproses..."
                  : authMode === "login"
                    ? "Masuk"
                    : "Daftar dengan email & OTP"}
              </button>
            </form>

            <div className="google-auth-separator" aria-hidden="true">atau gunakan akun Google</div>
            <GoogleAuthButton busy={busy} onClick={handleGoogle}
              label={authMode === "login" ? "Masuk dengan Google" : "Daftar / masuk dengan Google"} />
            <p className="auth-method-explainer auth-method-explainer--below">
              Email Gmail yang sudah diverifikasi melalui OTP dapat digunakan kembali dengan Google.
              Riwayat pinjaman dan favorit tetap berada pada satu akun anggota yang sama.
            </p>

            {authMode === "login" && (
              <button
                className="forgot-link"
                type="button"
                onClick={() => {
                  resetMessages();
                  setAuthMode(null);
                  setForgotOpen(true);
                }}
              >
                Lupa password?
              </button>
            )}

            <p className="form-switch">
              {authMode === "login"
                ? "Belum punya akun?"
                : "Sudah punya akun?"}

              {" "}

              <button
                onClick={() => {
                  resetMessages();

                  setAuthMode(
                    authMode === "login"
                      ? "register"
                      : "login"
                  );
                }}
              >
                {authMode === "login"
                  ? "Daftar sekarang"
                  : "Masuk di sini"}
              </button>
            </p>
          </section>
 );
}
