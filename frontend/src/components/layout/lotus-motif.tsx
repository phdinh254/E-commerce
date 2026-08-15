import { cn } from "@/lib/utils";

export function LotusMotif({ className, ...props }: React.ComponentPropsWithoutRef<"svg">) {
  return (
    <svg
      viewBox="0 0 240 240"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("pointer-events-none select-none", className)}
      aria-hidden="true"
      {...props}
    >
      <path
        d="M 116 44 C 122 44 154 72 148 120 C 142 168 74 162 82 210"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.55"
      />
      <path
        d="M 130 20 C 130 20 78 52 84 100 C 90 148 148 138 142 182"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.35"
      />
    </svg>
  );
}
