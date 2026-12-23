/** How long a model is. Without a measurement it is worked out from the scale, taking a real car as 4.5 metres. */
export function sizeOf({ length_mm, scale }: { length_mm: number | null; scale: string }) {
  if (length_mm) return { mm: length_mm, measured: true };
  const part = Number(/^1\s*[:/]\s*(\d{1,3})$/.exec(scale.trim())?.[1]);
  return part >= 4 ? { mm: Math.round(4500 / part), measured: false } : null;
}
export type Size = NonNullable<ReturnType<typeof sizeOf>>;
export const lengthText = ({ mm, measured }: Size) => (measured ? `${mm / 10} cm` : `About ${Math.round(mm / 10)} cm`);
