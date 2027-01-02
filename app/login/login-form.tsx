"use client";
import GoogleSignInButton from "../../components/google-signin-button";
import Brand from "../../components/brand";
import { useEffect, useState } from "react";
import {handoverKind,handoverPath,handoverStorageKey} from "../../lib/organisation-handover";
import { CheckCircle2 } from "lucide-react";
export default function Login({ googleEnabled, googleNotice, returnTo }: { googleEnabled: boolean; googleNotice?: string; returnTo?: string | null }) {
  const organisationCreate = returnTo === "/organisations?create=1";
  const [mode, setMode] = useState<"login" | "register">("login"),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(googleNotice || "");
  function resumeHandover(kind:unknown):string|null {
    if (!handoverKind(kind)) return null;
    try {const stored=JSON.parse(sessionStorage.getItem(handoverStorageKey)||'null');const path=stored?.kind===kind?handoverPath(kind,stored.token):null;if(path)sessionStorage.removeItem(handoverStorageKey);return path;} catch {return null;}
  }
  useEffect(()=>{const resume=new URLSearchParams(window.location.search).get('resume');if(handoverKind(resume)){const path=resumeHandover(resume);window.location.replace(path||'/organisations');}},[]);
  return (
    <>
      <header className="header">
        <Brand />
      </header>
      <main className="student-shell login-shell">
        <section className="start-card">
          <span className="pill">QUIZ CREATORS</span>
          <h1>
            {mode === "register"
              ? "Create your account."
              : "Your creator workspace."}
          </h1>
          <p className="lead">
            {organisationCreate
              ? "Sign in or create a free account to set up your organisation. No individual plan is needed — organisation billing is separate, and you will land straight back at organisation creation."
              : "Create quizzes and surveys, share participant links and review responses."}
          </p>
          {mode === "register" && (
            <div className="auth-benefit">
              <CheckCircle2 size={20} />
              20 free AI questions every month
            </div>
          )}
          <div className="row login-actions">
            <button
              className={"btn small " + (mode === "login" ? "" : "outline")}
              onClick={() => {
                setMode("login");
                setError("");
              }}
            >
              Sign in
            </button>
            <button
              className={"btn small " + (mode === "register" ? "" : "outline")}
              onClick={() => {
                setMode("register");
                setError("");
              }}
            >
              Create account
            </button>
            {googleEnabled && <GoogleSignInButton compact returnTo={returnTo}/>}
          </div>
          {googleEnabled && (
            <p className="fine">
              By continuing with Google, you agree to the <a href="/terms">Terms of Use</a> and acknowledge the <a href="/privacy">Privacy Policy</a>.
            </p>
          )}
          {error && (
            <p className="alert" role="alert">
              {error}
            </p>
          )}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError("");
              try {
                const r = await fetch("/api/account", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ action: mode, email, password }),
                });
                const x: any = await r.json();
                if (!r.ok) throw Error(x.error);
                const destination = new URLSearchParams(
                  window.location.search,
                ).get("next");
                const continuation=resumeHandover(destination);
                window.location.assign(
                  continuation || returnTo || (x.isAdmin ? "/admin" : destination === "surveys"
                    ? "/surveys"
                    : destination === "admin"
                      ? "/admin"
                      : destination === "admin-health"
                        ? "/admin/health"
                        : destination === "admin-users"
                          ? "/admin/users"
                          : destination === "pricing"
                            ? "/pricing"
                            : mode === "register"
                              ? "/profile?welcome=1"
                              : "/teacher"),
                );
              } catch (e) {
                setError((e as Error).message);
                setBusy(false);
              }
            }}
          >
            <label>
              Email address
              <input
                type="email"
                autoComplete="email"
                required
                maxLength={254}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label>
              Password
              <input
                type="password"
                autoComplete={
                  mode === "register" ? "new-password" : "current-password"
                }
                required
                minLength={mode === "register" ? 12 : 1}
                maxLength={128}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            <p hidden={mode !== "login"}>
              <a className="text-link" href="/forgot-password">
                Forgot your password?
              </a>
            </p>
            <p className="fine">
              {mode === "register" ? "Use at least 12 characters. " : ""}
              Participants do not need an account to take a quiz or complete a
              survey.
            </p>
            {mode === "register" && (
              <p className="fine">
                By creating an account, you agree to the{" "}
                <a href="/terms">Terms of Use</a> and acknowledge the{" "}
                <a href="/privacy">Privacy Policy</a>.
              </p>
            )}
            <button className="btn" disabled={busy}>
              {busy
                ? "Please wait…"
                : mode === "register"
                  ? "Create account"
                  : "Sign in"}
            </button>
          </form>
        </section>
      </main>
    </>
  );
}
