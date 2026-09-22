"use client";
import { useFormStatus } from "react-dom";

export function SubmitButton({
  children, pending, className = "btn btn-primary", ...rest
}: { children: React.ReactNode; pending?: string; className?: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const status = useFormStatus();
  return (
    <button {...rest} type="submit" className={className} disabled={status.pending || rest.disabled}>
      {status.pending ? (pending ?? "Working…") : children}
    </button>
  );
}
