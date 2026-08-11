"use client";

import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";

interface QuantitySelectorLabels {
  quantity: string;
  decrease: string;
  increase: string;
}

const DEFAULT_LABELS: QuantitySelectorLabels = {
  quantity: "Số lượng",
  decrease: "Giảm số lượng",
  increase: "Tăng số lượng",
};

export function QuantitySelector({ value, onChange, max = 99, disabled = false, labels = DEFAULT_LABELS }: { value: number; onChange: (value: number) => void; max?: number; disabled?: boolean; labels?: QuantitySelectorLabels }) {
  return (
    <div className="inline-flex h-11 items-center rounded-xl border bg-card" role="group" aria-label={labels.quantity}>
      <Button type="button" variant="ghost" size="icon-lg" aria-label={labels.decrease} disabled={disabled || value <= 1} onClick={() => onChange(Math.max(1, value - 1))}><Minus aria-hidden="true" /></Button>
      <output className="min-w-10 text-center text-sm font-semibold" aria-live="polite">{value}</output>
      <Button type="button" variant="ghost" size="icon-lg" aria-label={labels.increase} disabled={disabled || value >= max} onClick={() => onChange(Math.min(max, value + 1))}><Plus aria-hidden="true" /></Button>
    </div>
  );
}
