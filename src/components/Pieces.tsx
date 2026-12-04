type Kind = "p" | "n" | "b" | "r" | "q" | "k";

export function Piece({ kind }: { kind: Kind }) {
  return (
    <svg viewBox="0 0 80 80" className="piece" aria-hidden="true">
      {shape(kind)}
    </svg>
  );
}

function shape(kind: Kind) {
  switch (kind) {
    case "p":
      return (
        <>
          <circle cx="40" cy="24" r="10" />
          <path d="M28 62h24l-4-16H32z" />
          <rect x="24" y="62" width="32" height="6" />
        </>
      );
    case "r":
      return (
        <path d="M22 18h8v8h4V18h12v8h4V18h8v14H22zm0 14h36v24H22zm-4 24h44v6H18z" />
      );
    case "n":
      return (
        <path
          fillRule="evenodd"
          d="M18 66h34l-4-12c6-4 12-12 8-22-2-8-10-14-16-12l4-8-8 4c-2-6-12-8-16 0-6 10-2 18 4 22-6 4-8 12-6 18zM34 28a3 3 0 1 0 0.1 0"
        />
      );
    case "b":
      return (
        <path
          fillRule="evenodd"
          d="M40 8a5 5 0 1 0 0.2 0M24 54c0-14 6-24 16-32 10 8 16 18 16 32zM37 30h6v16h-6zM24 56h32l4 6H20zM22 64h36v6H22z"
        />
      );
    case "q":
      return (
        <>
          <circle cx="22" cy="22" r="4" />
          <circle cx="40" cy="16" r="4" />
          <circle cx="58" cy="22" r="4" />
          <path d="M18 28l8 28h28l8-28-14 10L40 24 32 38z" />
          <rect x="22" y="62" width="36" height="6" />
        </>
      );
    case "k":
      return (
        <>
          <path d="M36 8h8v8h8v8h-8v6h-8v-6h-8V16h8z" />
          <path d="M18 36l10 20h24l10-20-12 8L40 30 30 44z" />
          <rect x="22" y="62" width="36" height="6" />
        </>
      );
    default: {
      const neverKind: never = kind;
      return neverKind;
    }
  }
}
