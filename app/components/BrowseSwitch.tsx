import { NavLink } from "react-router";

/** Songs or albums. Phones only: the tab bar has no room for an Albums tab, so it sits under Songs. */
export function BrowseSwitch() {
  return (
    <nav className="browse-switch" aria-label="Browse by">
      <NavLink to="/songs/">All songs</NavLink>
      <NavLink to="/albums/">Albums</NavLink>
    </nav>
  );
}
