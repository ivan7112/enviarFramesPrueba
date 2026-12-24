interface SignalDiagramProps {
  mode: "video" | "stream" | "detection";
}

const RULER_TICKS = Array.from({ length: 15 }, (_, index) => index * 20);

export function SignalDiagram({ mode }: SignalDiagramProps) {
  return (
    <svg
      viewBox="0 0 280 44"
      aria-hidden="true"
      focusable="false"
      style={{ display: "block", width: "100%", height: "auto", color: "inherit" }}
    >
      <g stroke="currentColor" strokeOpacity={0.2} strokeWidth={1}>
        <line x1={0} y1={34} x2={280} y2={34} />
        {RULER_TICKS.map((x) => (
          <line key={x} x1={x} y1={34} x2={x} y2={38} />
        ))}
      </g>

      {mode === "video" && (
        <g>
          <rect
            x={4}
            y={6}
            width={232}
            height={20}
            rx={1}
            fill="none"
            stroke="currentColor"
            strokeOpacity={0.35}
            strokeDasharray="3 3"
          />
          <rect x={244} y={6} width={32} height={20} rx={1} fill="currentColor" />
        </g>
      )}

      {mode === "stream" && (
        <g fill="currentColor">
          <rect x={4} y={6} width={52} height={20} rx={1} />
          <rect x={76} y={6} width={52} height={20} rx={1} />
          <rect x={148} y={6} width={52} height={20} rx={1} />
          <rect x={220} y={6} width={52} height={20} rx={1} />
        </g>
      )}

      {mode === "detection" && (
        <g fill="currentColor">
          <rect x={48} y={6} width={4} height={20} rx={1} />
          <rect x={136} y={6} width={4} height={20} rx={1} />
          <rect x={238} y={6} width={4} height={20} rx={1} />
        </g>
      )}
    </svg>
  );
}
