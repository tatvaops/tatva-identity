"use client";

import { useEffect } from "react";
import { product } from "@/lib/config";

/**
 * Last-resort fallback when the root layout itself fails. It replaces the whole
 * document, so it renders its own <html>/<body> and a tiny self-contained stylesheet:
 * the app stylesheet and fonts may be what failed to load.
 */
const CSS = `
*,*::before,*::after{box-sizing:border-box}
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;
  background:linear-gradient(165deg,#f9fafb 0%,#fff6f1 48%,#ffe8dc 100%);color:#0f172a;
  font-family:Manrope,"Segoe UI",system-ui,-apple-system,sans-serif;-webkit-font-smoothing:antialiased;letter-spacing:-0.011em}
.ge-card{width:100%;max-width:460px;background:#fff;border:1px solid rgba(15,23,42,.09);border-radius:16px;padding:28px 24px;
  box-shadow:0 1px 2px rgba(15,23,42,.05),0 24px 56px -16px rgba(15,23,42,.2);text-align:center}
.ge-tile{width:48px;height:48px;margin:0 auto;display:grid;place-items:center;border-radius:14px;color:#b45309;
  border:1px solid rgba(180,83,9,.25);background:linear-gradient(180deg,#fff 0%,#f7f7f8 100%);box-shadow:0 1px 2px rgba(15,23,42,.05)}
.ge-eyebrow{margin:18px 0 0;font-size:11px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:#4b5563}
.ge-title{margin:10px 0 0;font-family:Newsreader,Georgia,"Times New Roman",serif;font-size:30px;font-weight:500;line-height:1.1;letter-spacing:-.03em}
.ge-body{margin:12px auto 0;max-width:360px;font-size:15px;line-height:1.65;color:#374151}
.ge-actions{margin-top:24px;display:flex;gap:8px;justify-content:center;flex-wrap:wrap}
.ge-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:0 18px;border-radius:9999px;
  font:inherit;font-size:14px;font-weight:500;text-decoration:none;cursor:pointer;transition:background-color .15s ease-out,border-color .15s ease-out}
.ge-primary{background:#1f35d8;color:#fff;border:0;box-shadow:inset 0 1px 0 rgba(255,255,255,.16),0 0 0 1px #1a2db6,0 1px 2px rgba(15,23,42,.16)}
.ge-primary:hover{background:#1829b4}
.ge-secondary{background:#fff;color:#0f172a;border:1px solid rgba(15,23,42,.12);box-shadow:0 1px 2px rgba(15,23,42,.05)}
.ge-secondary:hover{border-color:rgba(15,23,42,.22);background:#fafafa}
.ge-btn:focus-visible{outline:2px solid #4f63ff;outline-offset:2px}
.ge-ref{margin:22px 0 0;font-size:12px;color:#4b5563}
.ge-ref code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px;padding:2px 6px;border-radius:6px;
  border:1px solid rgba(15,23,42,.09);background:#f8f8f9;color:#374151;user-select:all}
@media (prefers-reduced-motion:reduce){.ge-btn{transition:none}}
`;

export default function GlobalError({ error, reset }: Readonly<{ error: Error & { digest?: string }; reset: () => void }>) {
  useEffect(() => {
    // Only the digest: the message can carry server details and is already in the server logs.
    console.error("IDENTITI root layout error", error.digest ?? "no-digest");
  }, [error]);

  return (
    <html lang="en">
      <head>
        <title>{`Something went wrong · ${product.name}`}</title>
        <meta name="robots" content="noindex" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <style>{CSS}</style>
      </head>
      <body>
        <main role="alert" className="ge-card">
          <div className="ge-tile" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" />
              <path d="M12 9v4" />
              <path d="M12 17h.01" />
            </svg>
          </div>
          <p className="ge-eyebrow">{product.name}</p>
          <h1 className="ge-title">Something went wrong</h1>
          <p className="ge-body">
            This page couldn&apos;t load. It&apos;s usually temporary: try again in a moment, or go back to the home page.
          </p>
          <div className="ge-actions">
            <button type="button" onClick={reset} className="ge-btn ge-primary">
              Try again
            </button>
            {/* A plain anchor on purpose: the router may be what failed. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/" className="ge-btn ge-secondary">
              Go to home
            </a>
          </div>
          {error.digest ? (
            <p className="ge-ref">
              Reference <code>{error.digest}</code>
            </p>
          ) : null}
        </main>
      </body>
    </html>
  );
}
