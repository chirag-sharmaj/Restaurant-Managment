export function DietaryBadge({ dietary }: { dietary: string }) {
  const styles: Record<string, { border: string; dot: string; label: string }> = {
    VEG: { border: 'border-emerald-700', dot: 'bg-emerald-700', label: 'Veg' },
    VEGAN: { border: 'border-teal-700', dot: 'bg-teal-700', label: 'Vegan' },
    NON_VEG: { border: 'border-rose-700', dot: 'bg-rose-700', label: 'Non-Veg' },
    GLUTEN_FREE: { border: 'border-amber-700', dot: 'bg-amber-700', label: 'GF' },
  };
  const s = styles[dietary] ?? styles.VEG;

  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-stone-600">
      <span
        aria-hidden="true"
        className={`w-3 h-3 rounded-[2px] border ${s.border} flex items-center justify-center`}
      >
        <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} />
      </span>
      <span>{s.label}</span>
    </span>
  );
}
