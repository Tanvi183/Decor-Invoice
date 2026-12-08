"use client";

import { useSyncExternalStore } from "react";

export type Theme = "light" | "dark";
const KEY = "theme";
const subs = new Set<() => void>();

/** The stored choice wins; otherwise follow the operating system. */
function resolve(): Theme {
  try {
    const t = localStorage.getItem(KEY);
    if (t === "light" || t === "dark") return t;
  } catch {}
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

function apply(t: Theme) {
  const el = document.documentElement;
  el.classList.toggle("light", t === "light");
  el.classList.toggle("dark", t === "dark");
  el.style.colorScheme = t;
}

export function setTheme(t: Theme) {
  try {
    localStorage.setItem(KEY, t);
  } catch {}
  apply(t);
  subs.forEach((s) => s());
}

export const toggleTheme = () => setTheme(resolve() === "light" ? "dark" : "light");

function subscribe(cb: () => void) {
  subs.add(cb);
  const mq = window.matchMedia("(prefers-color-scheme: light)");
  const onSys = () => {
    if (!localStorage.getItem(KEY)) {
      apply(resolve());
      cb();
    }
  };
  mq.addEventListener("change", onSys);
  return () => {
    subs.delete(cb);
    mq.removeEventListener("change", onSys);
  };
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, resolve, () => "dark");
}

/** Runs before first paint (inlined in <head>) so there is no dark flash in light mode. */
export const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem("${KEY}");if(t!=="light"&&t!=="dark"){t=matchMedia("(prefers-color-scheme: light)").matches?"light":"dark"}var e=document.documentElement;e.classList.remove("light","dark");e.classList.add(t);e.style.colorScheme=t}catch(_){}})();`;
