import { useEffect, useState } from "react";

// Câte secunde au trecut de la startedAt (se actualizează la fiecare secundă)
export function useElapsedSeconds(startedAt: Date | null) {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    if (!startedAt) return;
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [startedAt]);

  if (!startedAt || now === null) return 0;
  return Math.max(0, Math.floor((now - startedAt.getTime()) / 1000));
}