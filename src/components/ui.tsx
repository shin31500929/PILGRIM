import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { ChevronIcon } from "./icons";

export const inputClass =
  "w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5 text-base text-stone-900 focus:border-vermilion focus:outline-none focus:ring-2 focus:ring-vermilion/30";

export function Field({
  label,
  htmlFor,
  error,
  hint,
  required,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string;
  hint?: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1">
      <label htmlFor={htmlFor} className="block text-sm font-medium text-stone-700">
        {label}
        {required && <span className="ml-1 text-vermilion">*</span>}
      </label>
      {children}
      {hint && !error && <p className="text-xs text-stone-500">{hint}</p>}
      {error && (
        <p id={`${htmlFor}-error`} className="text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

export function FormError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">
      {message}
    </p>
  );
}

export function ButtonLink({
  variant = "primary",
  className = "",
  ...props
}: ComponentProps<typeof Link> & { variant?: "primary" | "secondary" }) {
  return <Link className={`${buttonClass(variant)} ${className}`} {...props} />;
}

export function buttonClass(variant: "primary" | "secondary" | "danger" = "primary") {
  const base =
    "inline-flex items-center justify-center gap-1 rounded-lg px-4 py-2.5 text-sm font-medium transition disabled:opacity-60";
  switch (variant) {
    case "primary":
      return `${base} bg-vermilion text-white hover:bg-vermilion-dark`;
    case "secondary":
      return `${base} border border-stone-300 bg-white text-stone-800 hover:bg-stone-50`;
    case "danger":
      return `${base} border border-red-300 bg-white text-red-700 hover:bg-red-50`;
  }
}

/** 画面の見出し。backHref があれば、前の画面へ戻る矢印を付ける */
export function PageHeader({
  title,
  actions,
  backHref,
  backLabel = "戻る",
}: {
  title: string;
  actions?: ReactNode;
  backHref?: string;
  backLabel?: string;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-1">
        {backHref && <BackLink href={backHref} label={backLabel} />}
        <h1 className="min-w-0 font-serif text-2xl font-semibold text-stone-900">{title}</h1>
      </div>
      {actions && <div className="flex gap-2">{actions}</div>}
    </div>
  );
}

export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      aria-label={label}
      className="-ml-3 flex size-11 shrink-0 items-center justify-center rounded-full text-stone-900 hover:bg-stone-100"
    >
      <ChevronIcon className="size-6 rotate-180" />
    </Link>
  );
}

/** 節の見出し。右側に「すべて見る」などのリンクを置ける */
export function SectionHeader({
  title,
  href,
  linkLabel = "すべて見る",
}: {
  title: string;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="font-serif text-lg font-semibold text-stone-900">{title}</h2>
      {href && (
        <Link href={href} className="py-2 text-sm font-medium text-vermilion hover:underline">
          {linkLabel}
        </Link>
      )}
    </div>
  );
}

/** 同じ階層の画面・表示を切り替えるリンクの列 */
export function LinkTabs({
  label,
  items,
  variant = "underline",
}: {
  label: string;
  items: { href: string; label: string; active: boolean }[];
  variant?: "underline" | "segmented";
}) {
  const segmented = variant === "segmented";
  return (
    <nav
      aria-label={label}
      className={
        segmented
          ? "flex rounded-lg border border-stone-200 bg-stone-100 p-1"
          : "mb-6 flex border-b border-stone-200"
      }
    >
      {items.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          scroll={!segmented}
          aria-current={t.active ? "page" : undefined}
          className={`flex min-h-11 flex-1 items-center justify-center px-2 text-center text-sm ${
            segmented
              ? t.active
                ? "rounded-md bg-white font-bold text-stone-900 shadow-sm"
                : "text-stone-600 hover:text-stone-900"
              : t.active
                ? "-mb-px border-b-2 border-vermilion font-bold text-vermilion"
                : "text-stone-600 hover:text-stone-900"
          }`}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

/** 参拝数などの数字を横に並べたカード */
export function StatCard({ items }: { items: { label: string; value: number; href: string }[] }) {
  return (
    <ul className="flex divide-x divide-stone-200 rounded-xl bg-white py-4 shadow-sm">
      {items.map((s) => (
        <li key={s.label} className="flex-1">
          <Link href={s.href} className="group block text-center">
            <span className="block text-xs text-stone-600">{s.label}</span>
            <span className="mt-1 block font-serif text-2xl font-semibold text-stone-900 group-hover:text-vermilion">
              {s.value.toLocaleString()}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** 記録が1件もないときに、最初の記録へ進むボタンだけを置いた枠 */
export function EmptyAction({ href, children }: { href: string; children: ReactNode }) {
  return (
    <EmptyState>
      <ButtonLink href={href} className="w-full max-w-64">
        {children}
      </ButtonLink>
    </EmptyState>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-stone-300 bg-white/60 px-6 py-10 text-center text-stone-600">
      {children}
    </div>
  );
}
