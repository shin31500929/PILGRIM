import type { ComponentProps } from "react";
import { router } from "../router";

/** アプリの中の画面へは、ページを読み込み直さずに移る */
export default function Link({ href, onClick, ...props }: ComponentProps<"a"> & { href: string }) {
  return (
    <a
      {...props}
      href={href}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        void router.push(href);
      }}
    />
  );
}
