import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Button } from "../components/ui";

export type AuthChrome = {
  showLogout: boolean;
  name: string;
};

const AuthChromeContext = createContext<AuthChrome>({ showLogout: false, name: "" });

export function useAuthChrome(): AuthChrome {
  return useContext(AuthChromeContext);
}

type GatePhase =
  | { kind: "open" }
  | { kind: "loading" }
  | { kind: "down"; message: string }
  | { kind: "out"; logtoConfigured: boolean; devSession: boolean; message: string }
  | { kind: "in"; name: string; dev: boolean };

export function AuthGate({ children }: { children: ReactNode }) {
  const required = window.__PRECLASS_AUTH__ === true;
  const [phase, setPhase] = useState<GatePhase>(required ? { kind: "loading" } : { kind: "open" });

  useEffect(() => {
    if (!required) return;
    let live = true;
    void loadSession().then((next) => {
      if (live) setPhase(next);
    });
    return () => {
      live = false;
    };
  }, [required]);

  async function enterDev() {
    const result = await startDevSession();
    if (!result.ok) {
      setPhase({ kind: "down", message: result.error });
      return;
    }
    setPhase(await loadSession());
  }

  if (!required || phase.kind === "open") {
    return <AuthChromeContext.Provider value={{ showLogout: false, name: "" }}>{children}</AuthChromeContext.Provider>;
  }
  if (phase.kind === "in") {
    return (
      <AuthChromeContext.Provider value={{ showLogout: true, name: phase.name }}>{children}</AuthChromeContext.Provider>
    );
  }
  return <LoginScreen phase={phase} onDev={() => void enterDev()} onRetry={() => void loadSession().then(setPhase)} />;
}

function LoginScreen({
  phase,
  onDev,
  onRetry,
}: {
  phase: Exclude<GatePhase, { kind: "open" } | { kind: "in" }>;
  onDev: () => void;
  onRetry: () => void;
}) {
  if (phase.kind === "loading") {
    return (
      <section data-screen="login" className="gate">
        <h1>正在确认登录</h1>
        <p>工作台先不打开。</p>
      </section>
    );
  }
  if (phase.kind === "down") {
    return (
      <section data-screen="login" className="gate">
        <h1>暂时打不开</h1>
        <p className="warn">{phase.message}</p>
        <div className="actions">
          <Button onClick={onRetry}>再试一次</Button>
        </div>
      </section>
    );
  }
  return (
    <section data-screen="login" className="gate">
      <h1>课前复盘</h1>
      <p className="lead">登录后才能看学员、对话和草稿。</p>
      <p>登录走已有的 auth.mindvector.cn。这里不另建一套账号。</p>
      {phase.message ? <p className="warn">{phase.message}</p> : null}
      <div className="actions">
        <a className="btn" href="/auth/login">
          登录
        </a>
        {phase.devSession ? (
          <Button kind="quiet" onClick={onDev}>
            本机走查进入
          </Button>
        ) : null}
      </div>
      {phase.devSession ? (
        <p className="quiet">本机走查不经过登录中心。Mini 上不要打开这项。</p>
      ) : null}
    </section>
  );
}

async function loadSession(): Promise<GatePhase> {
  try {
    const response = await fetch("/api/session", { credentials: "include" });
    if (!response.ok) return { kind: "down", message: "暂时连不上本机后端，工作台没有打开。" };
    const body = (await response.json()) as {
      authenticated?: boolean;
      name?: string;
      dev?: boolean;
      logtoConfigured?: boolean;
      devSession?: boolean;
      message?: string;
    };
    if (body.authenticated) return { kind: "in", name: body.name?.trim() || "已登录教练", dev: body.dev === true };
    return {
      kind: "out",
      logtoConfigured: body.logtoConfigured === true,
      devSession: body.devSession === true,
      message: typeof body.message === "string" ? body.message : "",
    };
  } catch {
    return { kind: "down", message: "暂时连不上本机后端，工作台没有打开。" };
  }
}

async function startDevSession(): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const response = await fetch("/api/dev-session", { method: "POST", credentials: "include" });
    const body = (await response.json()) as { ok?: boolean; error?: string };
    if (!response.ok || body.ok !== true) {
      return { ok: false, error: body.error || "本机走查没有进入。工作台没有打开。" };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "暂时连不上本机后端，工作台没有打开。" };
  }
}
