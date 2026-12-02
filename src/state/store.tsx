import { createContext, useContext, useEffect, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { loadState } from "../domain/state";
import type { CoachState } from "../domain/types";

const KEY = "proto-design-coach-v1";

const CoachContext = createContext<{
  state: CoachState;
  setState: Dispatch<SetStateAction<CoachState>>;
} | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState(() => loadState(window.localStorage.getItem(KEY)));
  useEffect(() => {
    window.localStorage.setItem(KEY, JSON.stringify(state));
  }, [state]);
  return <CoachContext.Provider value={{ state, setState }}>{children}</CoachContext.Provider>;
}

export function useCoach() {
  const value = useContext(CoachContext);
  if (!value) throw new Error("工作台状态还没有准备好");
  return value;
}
