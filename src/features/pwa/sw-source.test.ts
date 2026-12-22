import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SW_CACHE_PREFIX } from "@/features/pwa/constants";
import {
  MAX_OFFLINE_ASSETS,
  offlineAssetPaths,
  removalServiceWorkerSource,
  serviceWorkerSource,
  serviceWorkerVersion,
} from "@/features/pwa/sw-source";

const ORIGIN = "https://identiti.example";
const CACHE = `${SW_CACHE_PREFIX}7-test`;

const OFFLINE_HTML = `<!DOCTYPE html><html><head>
<link rel="stylesheet" href="/_next/static/css/app-1a2b.css" data-precedence="next"/>
<link rel="preload" href="/_next/static/media/manrope-s.p.woff2" as="font" type="font/woff2" crossorigin=""/>
<script src="/_next/static/chunks/webpack-9f.js" async=""></script>
<script src="/_next/static/chunks/main-app-3c.js?dpl=dpl_1&amp;v=2" async=""></script>
</head><body><main>card</main>
<script>self.__next_f.push([1,"3:I[\\"123\\",[\\"static/chunks/app/offline/page-77.js\\",\\"/_next/static/chunks/webpack-9f.js\\"],\\"OfflineCardScreen\\"]"])</script>
<img src="/_next/image?url=x&amp;w=64"/><a href="/passport">x</a>
</body></html>`;

type Handler = (event: unknown) => void;
type FakeRequest = { url: string; method: string; mode: string };
type Network = (request: string | FakeRequest | Request, init?: RequestInit) => Promise<Response>;

function absolute(key: string | FakeRequest | Request): string {
  return new URL(typeof key === "string" ? key : key.url, ORIGIN).toString();
}

function html(body: string) {
  return new Response(body, { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
}

/** Runs the worker source against a fake service worker global, a fake Cache Storage and a scripted network. */
function loadWorker(source: string, network: Network, existingCaches: string[] = []) {
  const handlers: Record<string, Handler> = {};
  const store = new Map<string, Map<string, Response>>();
  for (const name of existingCaches) store.set(name, new Map([[`${ORIGIN}/old`, new Response("old")]]));
  const state = { skipped: false, claimed: false, preloadEnabled: false, unregistered: false, fetches: [] as { url: string; init?: RequestInit }[] };
  const recordingNetwork: Network = (request, init) => {
    state.fetches.push({ url: absolute(request), init });
    return network(request, init);
  };
  const caches = {
    async open(name: string) {
      if (!store.has(name)) store.set(name, new Map());
      const entries = store.get(name)!;
      return {
        async put(key: string | Request, response: Response) {
          entries.set(absolute(key), response);
        },
        async match(key: string | FakeRequest | Request, options?: { ignoreSearch?: boolean }) {
          const wanted = new URL(absolute(key));
          for (const [url, response] of entries) {
            const candidate = new URL(url);
            const same = options?.ignoreSearch
              ? candidate.origin + candidate.pathname === wanted.origin + wanted.pathname
              : candidate.toString() === wanted.toString();
            if (same) return response.clone();
          }
          return undefined;
        },
      };
    },
    async keys() {
      return [...store.keys()];
    },
    async delete(name: string) {
      return store.delete(name);
    },
  };
  const self = {
    location: new URL(`${ORIGIN}/sw.js`),
    addEventListener(type: string, handler: Handler) {
      handlers[type] = handler;
    },
    async skipWaiting() {
      state.skipped = true;
    },
    clients: {
      async claim() {
        state.claimed = true;
      },
    },
    registration: {
      navigationPreload: {
        async enable() {
          state.preloadEnabled = true;
        },
      },
      async unregister() {
        state.unregistered = true;
        return true;
      },
    },
  };
  new Function("self", "caches", "fetch", source)(self, caches, recordingNetwork);
  return { handlers, store, state };
}

async function lifecycle(worker: ReturnType<typeof loadWorker>, type: "install" | "activate") {
  const waits: Promise<unknown>[] = [];
  worker.handlers[type]!({ waitUntil: (promise: Promise<unknown>) => waits.push(promise) });
  await Promise.all(waits);
}

/** Dispatches a fetch event; resolves to the response the worker gave, or null when it let the browser handle it. */
async function dispatchFetch(
  worker: ReturnType<typeof loadWorker>,
  request: FakeRequest | Request,
  preloadResponse: Promise<Response | undefined> = Promise.resolve(undefined),
): Promise<Response | null> {
  const answer: { response: Promise<Response> | null } = { response: null };
  const waits: Promise<unknown>[] = [];
  worker.handlers.fetch!({
    request,
    preloadResponse,
    respondWith: (promise: Promise<Response>) => {
      answer.response = promise;
    },
    waitUntil: (promise: Promise<unknown>) => waits.push(promise),
  });
  await Promise.all(waits);
  return answer.response ? await answer.response : null;
}

function navigation(path: string): FakeRequest {
  return { url: `${ORIGIN}${path}`, method: "GET", mode: "navigate" };
}

const online: Network = async (request) => {
  const url = new URL(absolute(request));
  if (url.pathname === "/offline") return html(OFFLINE_HTML);
  if (url.pathname.startsWith("/_next/static/")) return new Response(`asset ${url.pathname}`, { status: 200 });
  return html(`<p>live ${url.pathname}</p>`);
};

const offline: Network = async () => {
  throw new TypeError("Failed to fetch");
};

async function installedWorker(network: Network = online) {
  const worker = loadWorker(serviceWorkerSource({ version: "7-test", offlinePath: "/offline" }), network);
  await lifecycle(worker, "install");
  return worker;
}

describe("offline asset extraction", () => {
  it("finds every /_next/static file the offline page loads, once, with the prefix", () => {
    assert.deepEqual(offlineAssetPaths(OFFLINE_HTML), [
      "/_next/static/css/app-1a2b.css",
      "/_next/static/media/manrope-s.p.woff2",
      "/_next/static/chunks/webpack-9f.js",
      "/_next/static/chunks/main-app-3c.js?dpl=dpl_1&v=2",
      "/_next/static/chunks/app/offline/page-77.js",
    ]);
  });

  it("stops at the cap", () => {
    const many = Array.from({ length: MAX_OFFLINE_ASSETS + 20 }, (_, index) => `<script src="/_next/static/chunks/${index}.js"></script>`).join("");
    assert.equal(offlineAssetPaths(many).length, MAX_OFFLINE_ASSETS);
  });
});

describe("serviceWorkerVersion", () => {
  it("adds the deployment, else the commit, made safe for a cache name", () => {
    assert.equal(serviceWorkerVersion({}), "1");
    assert.equal(serviceWorkerVersion({ VERCEL_GIT_COMMIT_SHA: "abc123" }), "1-abc123");
    assert.equal(serviceWorkerVersion({ VERCEL_DEPLOYMENT_ID: "dpl_9x", VERCEL_GIT_COMMIT_SHA: "abc123" }), "1-dpl_9x");
    assert.equal(serviceWorkerVersion({ VERCEL_DEPLOYMENT_ID: `dpl"; alert(1); //` }), "1-dplalert1");
  });

  it("never lets the version break out of the script", () => {
    const source = serviceWorkerSource({ version: `x"; self.evil = true; "`, offlinePath: "/offline" });
    assert.match(source, /var CACHE_NAME = CACHE_PREFIX \+ "xselfeviltrue";/);
  });
});

describe("service worker install and activate", () => {
  it("saves the anonymous offline page and its static files, then takes over", async () => {
    const worker = await installedWorker();
    const offlineFetch = worker.state.fetches.find((entry) => entry.url === `${ORIGIN}/offline`);
    assert.equal(offlineFetch?.init?.credentials, "omit");
    assert.equal(offlineFetch?.init?.redirect, "error");
    const saved = [...worker.store.get(CACHE)!.keys()].sort();
    assert.deepEqual(saved, [
      `${ORIGIN}/_next/static/chunks/app/offline/page-77.js`,
      `${ORIGIN}/_next/static/chunks/main-app-3c.js?dpl=dpl_1&v=2`,
      `${ORIGIN}/_next/static/chunks/webpack-9f.js`,
      `${ORIGIN}/_next/static/css/app-1a2b.css`,
      `${ORIGIN}/_next/static/media/manrope-s.p.woff2`,
      `${ORIGIN}/offline`,
    ]);
    assert.equal(worker.state.skipped, true);
  });

  it("fails to install when the offline page is missing or is not a page", async () => {
    for (const answer of [new Response("Not found", { status: 404 }), new Response("{}", { headers: { "content-type": "application/json" } })]) {
      const worker = loadWorker(serviceWorkerSource({ version: "7-test", offlinePath: "/offline" }), async () => answer.clone());
      await assert.rejects(lifecycle(worker, "install"));
      assert.equal(worker.state.skipped, false);
    }
  });

  it("removes only its own older caches on activate", async () => {
    const worker = loadWorker(serviceWorkerSource({ version: "7-test", offlinePath: "/offline" }), online, [
      `${SW_CACHE_PREFIX}6-old`,
      CACHE,
      "someone-else",
    ]);
    await lifecycle(worker, "activate");
    assert.deepEqual([...worker.store.keys()].sort(), [CACHE, "someone-else"]);
    assert.equal(worker.state.preloadEnabled, true);
    assert.equal(worker.state.claimed, true);
  });
});

describe("service worker fetch handling", () => {
  it("leaves server actions, API calls, RSC payloads and other origins to the browser", async () => {
    const worker = await installedWorker();
    const ignored: (FakeRequest | Request)[] = [
      new Request(`${ORIGIN}/passport`, { method: "POST", body: "action" }),
      { url: `${ORIGIN}/api/search/discover?q=mason`, method: "GET", mode: "cors" },
      { url: `${ORIGIN}/jobs?_rsc=abc`, method: "GET", mode: "cors" },
      { url: "https://project.supabase.co/rest/v1/public_profiles", method: "GET", mode: "cors" },
      { url: "https://project.supabase.co/auth/v1/user", method: "GET", mode: "navigate" },
      { url: `${ORIGIN}/_next/image?url=x&w=64`, method: "GET", mode: "no-cors" },
    ];
    for (const request of ignored) assert.equal(await dispatchFetch(worker, request), null, request.url);
  });

  it("loads pages from the network and never stores them", async () => {
    const worker = await installedWorker();
    const before = [...worker.store.get(CACHE)!.keys()];
    const response = await dispatchFetch(worker, navigation("/passport"));
    assert.equal(await response?.text(), "<p>live /passport</p>");
    assert.deepEqual([...worker.store.get(CACHE)!.keys()], before);
    assert.deepEqual([...worker.store.keys()], [CACHE]);
  });

  it("uses the navigation preload when the browser made one", async () => {
    const worker = await installedWorker();
    const fetchesBefore = worker.state.fetches.length;
    const response = await dispatchFetch(worker, navigation("/jobs"), Promise.resolve(html("preloaded")));
    assert.equal(await response?.text(), "preloaded");
    assert.equal(worker.state.fetches.length, fetchesBefore);
  });

  it("shows the saved offline page when the network fails", async () => {
    let up = true;
    const worker = await installedWorker((request, init) => (up ? online(request, init) : offline(request, init)));
    up = false;
    const response = await dispatchFetch(worker, navigation("/jobs"));
    assert.equal(await response?.text(), OFFLINE_HTML);
    const failedPreload = await dispatchFetch(worker, navigation("/jobs"), Promise.reject(new TypeError("offline")));
    assert.equal(await failedPreload?.text(), OFFLINE_HTML);
  });

  it("opens /offline from the saved copy without waiting for the network", async () => {
    const worker = await installedWorker();
    const fetchesBefore = worker.state.fetches.length;
    const response = await dispatchFetch(worker, navigation("/offline"));
    assert.equal(await response?.text(), OFFLINE_HTML);
    assert.equal(worker.state.fetches.length, fetchesBefore);
  });

  it("serves the offline page's static files from the saved copies only when the network fails", async () => {
    let up = true;
    const worker = await installedWorker((request, init) => (up ? online(request, init) : offline(request, init)));
    const asset: FakeRequest = { url: `${ORIGIN}/_next/static/chunks/webpack-9f.js`, method: "GET", mode: "no-cors" };
    assert.equal(await (await dispatchFetch(worker, asset))?.text(), "asset /_next/static/chunks/webpack-9f.js");
    up = false;
    assert.equal(await (await dispatchFetch(worker, asset))?.text(), "asset /_next/static/chunks/webpack-9f.js");
    const withQuery: FakeRequest = { ...asset, url: `${asset.url}?dpl=dpl_2` };
    assert.equal(await (await dispatchFetch(worker, withQuery))?.text(), "asset /_next/static/chunks/webpack-9f.js");
    const unknown: FakeRequest = { ...asset, url: `${ORIGIN}/_next/static/chunks/other.js` };
    await assert.rejects(dispatchFetch(worker, unknown));
  });

  it("gives a plain network error when there is no saved offline page", async () => {
    const worker = loadWorker(serviceWorkerSource({ version: "7-test", offlinePath: "/offline" }), offline);
    await assert.rejects(dispatchFetch(worker, navigation("/jobs")));
  });
});

describe("removal worker", () => {
  it("deletes its caches, unregisters, and intercepts nothing", async () => {
    const worker = loadWorker(removalServiceWorkerSource(), online, [CACHE, `${SW_CACHE_PREFIX}6-old`, "someone-else"]);
    assert.equal(worker.handlers.fetch, undefined);
    await lifecycle(worker, "activate");
    assert.deepEqual([...worker.store.keys()], ["someone-else"]);
    assert.equal(worker.state.unregistered, true);
  });
});
