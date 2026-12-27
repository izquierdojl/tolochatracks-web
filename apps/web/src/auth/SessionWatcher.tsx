import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { onAccessError } from "../api/client.ts";
import { setSessionExpired } from "./expired.ts";
import { withReturn } from "./returnTo.ts";
import { replaceSession, SESSION_KEY } from "./session.ts";

/** Reacciona cuando la API deja de reconocer la sesión o cambian los permisos. */
export function SessionWatcher() {
  const client = useQueryClient();
  const navigate = useNavigate();

  useEffect(
    () =>
      onAccessError((code) => {
        if (code !== "UNAUTHENTICATED") {
          void client.invalidateQueries({ queryKey: SESSION_KEY });
          return;
        }
        if (!client.getQueryData(SESSION_KEY)) return;
        const { pathname, search, hash } = window.location;
        setSessionExpired(true);
        replaceSession(client, null);
        void navigate(withReturn("/acceso", `${pathname}${search}${hash}`), { replace: true });
      }),
    [client, navigate],
  );
  return null;
}
