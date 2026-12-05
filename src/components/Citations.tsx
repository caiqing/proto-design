import { formatCitation, resolveCitations } from "../data/library";

export function CitationNotes({ ids }: { ids: readonly string[] | undefined }) {
  const items = resolveCitations(ids);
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
