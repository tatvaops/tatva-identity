"use client";

import { useEffect } from "react";
import { product } from "@/lib/config";

/**
 * Last-resort fallback when the root layout itself fails. It replaces the whole
 * document, so it renders its own <html>/<body> and uses inline styles: the app
 * stylesheet and fonts may be what failed to load.
 */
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
      </head>
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          background: "#f4f5f8",
          color: "#0b1028",
          fontFamily: '"Source Sans 3", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px",
          boxSizing: "border-box",
        }}
      >
        <main
          role="alert"
          style={{
            width: "100%",
            maxWidth: "480px",
            background: "#ffffff",
            border: "1px solid #dde1ea",
            padding: "28px 24px",
            boxSizing: "border-box",
          }}
        >
          <p
            style={{
              margin: 0,
              fontSize: "12px",
              fontWeight: 600,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              color: "#111a42",
            }}
          >
            {product.name}
          </p>
          <h1
            style={{
              margin: "12px 0 0",
              fontFamily: '"Source Serif 4", Georgia, "Times New Roman", serif',
              fontSize: "28px",
              fontWeight: 600,
              lineHeight: 1.2,
              color: "#111a42",
            }}
          >
            Something went wrong
          </h1>
          <p style={{ margin: "12px 0 0", fontSize: "14px", lineHeight: 1.6, color: "#3d4463" }}>
            This page couldn&apos;t load. Try again in a moment. If it keeps happening, go back to the home page.
          </p>
          <div style={{ marginTop: "20px", display: "flex", gap: "14px", alignItems: "center", flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={reset}
              style={{
                background: "#2437d4",
                color: "#ffffff",
                border: "none",
                padding: "10px 18px",
                fontSize: "14px",
                fontWeight: 600,
                cursor: "pointer",
                fontFamily: "inherit",
              }}
            >
              Try again
            </button>
            {/* A plain anchor on purpose: the router may be what failed. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/" style={{ fontSize: "14px", fontWeight: 500, color: "#2437d4" }}>
              Go to home
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
