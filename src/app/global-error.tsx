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
          background: "linear-gradient(165deg, #f9fafb 0%, #fff1ec 48%, #ffe4d9 100%)",
          color: "#0f172a",
          fontFamily: 'Manrope, "Segoe UI", system-ui, sans-serif',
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
            border: "1px solid rgba(15, 23, 42, 0.1)",
            borderRadius: "16px",
            padding: "28px 24px",
            boxSizing: "border-box",
            boxShadow: "0 8px 28px rgba(15, 23, 42, 0.06)",
          }}
        >
          <p
            style={{
              margin: 0,
              fontSize: "12px",
              fontWeight: 600,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              color: "#1f35d8",
            }}
          >
            {product.name}
          </p>
          <h1
            style={{
              margin: "12px 0 0",
              fontFamily: 'Newsreader, Georgia, "Times New Roman", serif',
              fontSize: "28px",
              fontWeight: 500,
              lineHeight: 1.15,
              letterSpacing: "-0.03em",
              color: "#0f172a",
            }}
          >
            Something went wrong
          </h1>
          <p style={{ margin: "12px 0 0", fontSize: "14px", lineHeight: 1.6, color: "#4b5563" }}>
            This page couldn&apos;t load. Try again in a moment. If it keeps happening, go back to the home page.
          </p>
          <div style={{ marginTop: "20px", display: "flex", gap: "14px", alignItems: "center", flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={reset}
              style={{
                background: "#1f35d8",
                color: "#ffffff",
                border: "none",
                borderRadius: "9999px",
                padding: "10px 18px",
                fontSize: "14px",
                fontWeight: 600,
                cursor: "pointer",
                fontFamily: "inherit",
                boxShadow: "0 12px 40px -12px rgba(31, 53, 216, 0.42)",
              }}
            >
              Try again
            </button>
            {/* A plain anchor on purpose: the router may be what failed. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/" style={{ fontSize: "14px", fontWeight: 500, color: "#1f35d8" }}>
              Go to home
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
