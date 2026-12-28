import type { AnchorHTMLAttributes } from "react";
import { hashOf, router } from "../router";
export default function Link({ href, scroll, onClick, ...p }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; scroll?: boolean }) {
  return <a {...p} href={hashOf(href)} onClick={(e) => {
    onClick?.(e);
    if (e.defaultPrevented) return;
    e.preventDefault();
    router.push(href, { scroll });
  }} />;
}
