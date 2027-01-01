import { NOINDEX, REPO } from "../site";

// "Edit ... text" links open a wording file in GitHub, for the test copy only. NOINDEX is never set for the
// site itself, and tests/pages.mjs stops the site publishing if one of these links appears there.
export function EditText({ file, name, className }: { file: string; name: string; className: string }) {
  if (!NOINDEX) return null;
  return <p className={className}><a href={`https://github.com/${REPO}/edit/main/content/${file}`} target="_blank" rel="noopener">Edit {name} text</a></p>;
}
