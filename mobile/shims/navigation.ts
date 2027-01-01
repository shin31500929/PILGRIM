import { NotFoundError, RedirectError } from "../action";
import { router, useLocation } from "../router";

export function redirect(url: string): never {
  throw new RedirectError(url);
}

export function notFound(): never {
  throw new NotFoundError();
}

export function useRouter() {
  return router;
}

export function usePathname() {
  return useLocation().pathname;
}

export function useSearchParams() {
  return new URLSearchParams(useLocation().search);
}
