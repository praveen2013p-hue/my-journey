"use client";

import { useEffect } from "react";
import { isPrivacyOn, maskAmounts, maskBareNumberAfterSymbol, onPrivacyChange, setPrivacy } from "@/lib/privacy";

const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "INPUT", "SELECT", "OPTION", "TEMPLATE"]);
const MASKED_ATTRS = ["title", "aria-label"] as const;

/**
 * Watches the page and, while privacy mode is on, swaps every money amount
 * in text (and in title / aria-label tooltips) for "₹••••". The real text is
 * kept aside and put back the moment privacy mode is turned off. React keeps
 * working normally: when it writes a new value into a text node we treat that
 * as the new original and mask it again.
 */
export function PrivacyMask() {
  useEffect(() => {
    const root = document.body;
    /** node -> the real text React (or the server) put there */
    const originals = new Map<Text, string>();
    /** node -> the masked text we wrote, so our own writes can be told apart from React's */
    const written = new WeakMap<Text, string>();
    const attrOriginals = new Map<Element, Map<string, string>>();
    let on = isPrivacyOn();

    function skipped(el: Element | null): boolean {
      for (let e = el; e; e = e.parentElement) {
        if (SKIP_TAGS.has(e.tagName)) return true;
        if (e.hasAttribute("data-privacy-skip")) return true;
        if ((e as HTMLElement).isContentEditable) return true;
      }
      return false;
    }

    function previousText(node: Text): string {
      // Server-rendered HTML puts <!-- --> between adjacent text nodes; skip those.
      let prev = node.previousSibling;
      while (prev && prev.nodeType === Node.COMMENT_NODE) prev = prev.previousSibling;
      return prev && prev.nodeType === Node.TEXT_NODE ? (originals.get(prev as Text) ?? prev.nodeValue ?? "") : "";
    }

    function maskText(node: Text) {
      const current = node.nodeValue ?? "";
      if (written.get(node) === current) return; // our own write
      if (!current.trim() || skipped(node.parentElement)) {
        originals.delete(node);
        return;
      }
      const masked = maskBareNumberAfterSymbol(previousText(node), current) ?? maskAmounts(current);
      if (masked === current) {
        originals.delete(node);
        return;
      }
      originals.set(node, current);
      written.set(node, masked);
      node.nodeValue = masked;
    }

    function maskAttrs(el: Element) {
      for (const name of MASKED_ATTRS) {
        const value = el.getAttribute(name);
        if (value == null) continue;
        const saved = attrOriginals.get(el);
        if (saved && saved.has(`w:${name}`) && saved.get(`w:${name}`) === value) continue;
        const masked = maskAmounts(value);
        if (masked === value || skipped(el)) continue;
        const map = saved ?? new Map<string, string>();
        map.set(name, value);
        map.set(`w:${name}`, masked);
        attrOriginals.set(el, map);
        el.setAttribute(name, masked);
      }
    }

    /** Number fields: blur the ones that hold money, leave % / year / count fields readable. */
    function tagInput(input: HTMLInputElement) {
      if (input.hasAttribute("data-privacy-input")) return;
      const context =
        (input.closest("label")?.textContent ?? "") +
        " " +
        (input.getAttribute("aria-label") ?? "") +
        " " +
        (input.name ?? "") +
        " " +
        (input.parentElement?.textContent ?? "");
      const money = /₹|\$|amount|cost|value|price|budget|sip|fee|saved|spent|target|corpus|lumpsum|withdraw|deposit/i.test(context);
      const notMoney = /%|\byears?\b|\byr\b|months?|days?|qty|quantity|count|rate/i.test(context);
      input.setAttribute("data-privacy-input", money || !notMoney ? "blur" : "keep");
    }

    function walk(start: Node) {
      if (start.nodeType === Node.TEXT_NODE) {
        maskText(start as Text);
        return;
      }
      if (start.nodeType !== Node.ELEMENT_NODE) return;
      const el = start as Element;
      if (skipped(el)) return;
      if (el instanceof HTMLInputElement && el.type === "number") tagInput(el);
      el.querySelectorAll<HTMLInputElement>('input[type="number"]').forEach(tagInput);
      maskAttrs(el);
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
        acceptNode: (n) =>
          n.nodeType === Node.ELEMENT_NODE &&
          (SKIP_TAGS.has((n as Element).tagName) || (n as Element).hasAttribute("data-privacy-skip"))
            ? NodeFilter.FILTER_REJECT
            : NodeFilter.FILTER_ACCEPT,
      });
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        if (n.nodeType === Node.TEXT_NODE) maskText(n as Text);
        else maskAttrs(n as Element);
      }
    }

    function restoreAll() {
      for (const [node, text] of originals) {
        if (node.isConnected && written.get(node) === node.nodeValue) node.nodeValue = text;
      }
      originals.clear();
      for (const [el, map] of attrOriginals) {
        for (const name of MASKED_ATTRS) {
          if (map.has(name) && el.getAttribute(name) === map.get(`w:${name}`)) el.setAttribute(name, map.get(name)!);
        }
      }
      attrOriginals.clear();
    }

    const observer = new MutationObserver((mutations) => {
      if (!on) return;
      for (const m of mutations) {
        if (m.type === "characterData") maskText(m.target as Text);
        else if (m.type === "attributes") {
          const el = m.target as Element;
          const map = attrOriginals.get(el);
          // React wrote a new tooltip - forget the old original.
          if (map && el.getAttribute(m.attributeName!) !== map.get(`w:${m.attributeName}`)) map.delete(`w:${m.attributeName}`);
          maskAttrs(el);
        } else {
          m.addedNodes.forEach(walk);
          // A sibling "₹" text node can arrive after its number; re-check the next node.
          if (m.target.nodeType === Node.ELEMENT_NODE) {
            m.addedNodes.forEach((n) => {
              let next = n.nextSibling;
              while (next && next.nodeType === Node.COMMENT_NODE) next = next.nextSibling;
              if (next?.nodeType === Node.TEXT_NODE) maskText(next as Text);
            });
          }
        }
      }
    });

    function start() {
      walk(root);
      observer.observe(root, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
        attributeFilter: [...MASKED_ATTRS],
      });
    }

    // Wait until React has finished hydrating (streamed pages hydrate in
    // pieces after the first paint): changing server-rendered text before
    // that would be reported as a hydration mismatch. Until then CSS keeps
    // the page hidden when privacy mode is on, so nothing real flashes.
    let cancelled = false;
    let idleId = 0;
    const begin = () => {
      const run = () => {
        if (cancelled) return;
        on = isPrivacyOn();
        if (on) start();
        document.documentElement.dataset.privacyReady = "1";
      };
      if (typeof window.requestIdleCallback === "function") idleId = window.requestIdleCallback(run, { timeout: 600 });
      else idleId = window.setTimeout(run, 50);
    };
    if (document.readyState !== "loading") begin();
    else document.addEventListener("DOMContentLoaded", begin, { once: true });

    const off = onPrivacyChange((next) => {
      on = next;
      if (!document.documentElement.dataset.privacyReady) return; // first pass will pick it up
      if (next) {
        start();
      } else {
        observer.disconnect();
        restoreAll();
      }
    });

    // Shift + H flips privacy mode from anywhere except while typing.
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === "h") {
        e.preventDefault();
        setPrivacy(!isPrivacyOn());
      }
    };
    window.addEventListener("keydown", onKey);

    return () => {
      window.removeEventListener("keydown", onKey);
      cancelled = true;
      document.removeEventListener("DOMContentLoaded", begin);
      if (typeof window.cancelIdleCallback === "function") window.cancelIdleCallback(idleId);
      else window.clearTimeout(idleId);
      off();
      observer.disconnect();
      restoreAll();
    };
  }, []);

  return null;
}
