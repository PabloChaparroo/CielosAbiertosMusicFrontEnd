import { useRef, type RefObject, type UIEvent } from "react";

const tokenPattern = /(\*[^*\n]+\*|\([^()\n]+\)|\{[^}\n]+\}|\[[^\]\n]+\]|:\]|%|(?<!\w)-(?!\w))/g;

function highlightedParts(value: string) {
  return value.split(tokenPattern).map((part, index) => {
    // título "*Se oye en las naciones*": en azul, como se ve en la hoja
    if (/^\*[^*\n]+\*$/.test(part)) {
      return (
        <span key={index} className="font-semibold text-sky underline decoration-sky/40">
          {part}
        </span>
      );
    }
    if (/^\([^()\n]+\)$/.test(part)) {
      return (
        <span key={index} className="text-sky italic">
          {part}
        </span>
      );
    }
    if (/^\{[^}\n]+\}$/.test(part)) {
      return (
        <span key={index} className="font-semibold text-primary">
          {part}
        </span>
      );
    }
    if (/^\[[^\]\n]+\]$/.test(part)) {
      return (
        <span key={index} className="font-semibold text-sky">
          {part}
        </span>
      );
    }
    if (part === ":]" || part === "%" || part === "-") {
      return (
        <span key={index} className="font-semibold text-primary">
          {part}
        </span>
      );
    }
    return <span key={index}>{part}</span>;
  });
}

export function ChordProEditor({
  value,
  onChange,
  textareaRef,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  className: string;
}) {
  const highlightRef = useRef<HTMLPreElement | null>(null);

  const syncScroll = (event: UIEvent<HTMLTextAreaElement>) => {
    const highlight = highlightRef.current;
    if (!highlight) return;
    highlight.scrollTop = event.currentTarget.scrollTop;
    highlight.scrollLeft = event.currentTarget.scrollLeft;
  };

  return (
    <div className="relative overflow-hidden rounded-2xl">
      <pre
        ref={highlightRef}
        aria-hidden="true"
        className={`${className} pointer-events-none absolute inset-0 m-0 overflow-hidden [scrollbar-gutter:stable] whitespace-pre-wrap break-words`}
      >
        {highlightedParts(value)}
        {/* un salto de línea al final el <pre> no lo dibuja (el textarea sí): sin este espacio la
            capa de colores queda más corta y, abajo de todo, desalineada con lo que se escribe */}
        {value.endsWith("\n") ? " " : null}
      </pre>
      {/* keep-font-size: la regla de 16 px para celular (styles.css) achicaba solo el textarea y la
          capa de colores quedaba más grande: al tocar, el cursor caía en otra palabra */}
      <textarea
        ref={textareaRef}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onScroll={syncScroll}
        className={`${className} keep-font-size relative z-10 block [scrollbar-gutter:stable] bg-transparent text-transparent caret-foreground selection:bg-primary/30 selection:text-transparent`}
      />
    </div>
  );
}
