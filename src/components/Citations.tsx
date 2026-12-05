import { formatCitation, resolveCitations, type LibraryCitation } from "../data/library";

export function CitationNotes({
  ids,
  extra = [],
}: {
  ids: readonly string[] | undefined;
  extra?: readonly LibraryCitation[];
}) {
  const fromLibrary = resolveCitations(ids);
  const known = new Set(fromLibrary.map((item) => item.id));
  const more = extra.filter((item) => ids?.includes(item.id) && !known.has(item.id));
  const items = [...fromLibrary, ...more];
  if (items.length === 0) return null;
  return (
    <div className="citations">
      {items.map((item) => (
        <p key={item.id} className="citation" data-citation={item.id}>
          {formatCitation(item)}{" "}
          <a href={item.compiledUrl} target="_blank" rel="noopener noreferrer">
            编译页
          </a>
        </p>
      ))}
    </div>
  );
}
