export function Stars({ value, count }: { value: number; count?: number }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span role="img" aria-label={`${value} out of 5 stars`} className="relative inline-block leading-none tracking-tight text-concrete-dark">
        ★★★★★
        <span aria-hidden className="absolute inset-y-0 left-0 overflow-hidden whitespace-nowrap text-[#a86c00]" style={{ width: `${value * 20}%` }}>
          ★★★★★
        </span>
      </span>
      {count !== undefined && <span className="hint">{count === 1 ? "1 review" : `${count} reviews`}</span>}
    </span>
  );
}
