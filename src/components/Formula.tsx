export function Formula({ lines }: { lines: readonly string[] }) {
  return (
    <div className="space-y-1.5 font-mono text-[15px] leading-relaxed">
      {lines.map((l) => (
        <p key={l}>{l}</p>
      ))}
    </div>
  );
}
