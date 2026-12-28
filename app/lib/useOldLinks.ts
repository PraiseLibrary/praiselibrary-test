import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router";
import { isOldLink, oldLinkTarget, type OldIds } from "./oldLinks";

const json = <T,>(name: string) => fetch(`${import.meta.env.BASE_URL}${name}`).then((r) => { if (!r.ok) throw new Error(name); return r.json() as Promise<T>; });

/** Moves links from the old Bubble site to the matching page. Call once, in the app shell. */
export function useOldLinks() {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    if (!isOldLink(pathname, search)) return;
    let current = true;
    oldLinkTarget(pathname, search, { songs: () => json<Record<string, string>>("song-ids.json"), ids: () => json<OldIds>("ids.json") })
      .catch(() => "/songs/") // the lookup file didn't load: All songs is the best guess
      .then((to) => { if (current) navigate(to, { replace: true }); });
    return () => { current = false; };
  }, [pathname, search, navigate]);
}
