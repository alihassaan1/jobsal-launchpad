// Language-aware routing. Albanian pages live at the plain path (/jobs),
// English pages under /en (/en/jobs). Internal links and navigation go through
// these wrappers so the visitor stays in the language they are reading.
import { forwardRef, useCallback } from "react";
import {
  Link as RRLink,
  NavLink as RRNavLink,
  Navigate as RRNavigate,
  useLocation,
  useNavigate as useRRNavigate,
  type LinkProps,
  type NavLinkProps,
  type NavigateProps,
  type NavigateOptions,
  type To,
} from "react-router-dom";

export type Lang = "sq" | "en";

export const langFromPath = (pathname: string): Lang =>
  pathname === "/en" || pathname.startsWith("/en/") ? "en" : "sq";

/** The same page without the /en prefix. */
export const stripLang = (pathname: string): string => {
  if (pathname === "/en") return "/";
  return pathname.startsWith("/en/") ? pathname.slice(3) : pathname;
};

/** Paths that are never language-prefixed (admin, auth callbacks, payment returns). */
const UNPREFIXED = /^\/(admin|auth\/confirm|reset-password|subscribe\/confirm|unsubscribe)(\/|$)/;

export function localizePath(path: string, lang: Lang): string {
  if (!path.startsWith("/") || path.startsWith("//")) return path;
  const base = stripLang(path);
  if (lang === "sq" || UNPREFIXED.test(base)) return base;
  return base === "/" ? "/en" : `/en${base}`;
}

function localizeTo(to: To, lang: Lang): To {
  if (typeof to === "string") return localizePath(to, lang);
  if (to && typeof to === "object" && typeof to.pathname === "string") {
    return { ...to, pathname: localizePath(to.pathname, lang) };
  }
  return to;
}

export function useLang(): Lang {
  return langFromPath(useLocation().pathname);
}

export const Link = forwardRef<HTMLAnchorElement, LinkProps>(function Link({ to, ...rest }, ref) {
  const lang = useLang();
  return <RRLink ref={ref} to={localizeTo(to, lang)} {...rest} />;
});

export const NavLink = forwardRef<HTMLAnchorElement, NavLinkProps>(function NavLink({ to, ...rest }, ref) {
  const lang = useLang();
  return <RRNavLink ref={ref} to={localizeTo(to, lang)} {...rest} />;
});

export function Navigate({ to, ...rest }: NavigateProps) {
  const lang = useLang();
  return <RRNavigate to={localizeTo(to, lang)} {...rest} />;
}

export function useNavigate() {
  const navigate = useRRNavigate();
  const lang = useLang();
  return useCallback(
    (to: To | number, options?: NavigateOptions) => {
      if (typeof to === "number") return navigate(to);
      return navigate(localizeTo(to, lang), options);
    },
    [navigate, lang],
  );
}
