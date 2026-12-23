"use client";

import { memo, useCallback, useEffect, useId, useMemo, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  MiniMap,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { Maximize2, Search, X } from "lucide-react";
import { InitialsAvatar, orgInitials } from "@/components/identity/visuals";
import {
  GRAPH_NODE_KINDS,
  countByKind,
  dedupeGraphItems,
  matchesGraphQuery,
  radialLayout,
  type GraphItem,
  type GraphNodeKind,
} from "@/lib/domain/graph-ui-layout";
import { brandPublicHref, personPublicHref } from "@/lib/domain/identiti-routes";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import type { NetworkProject, Organisation, PublicProfile } from "@/lib/types/identity";
import { cn } from "@/lib/utils";

/** Restrained, token-aligned colours: brand, slate, verify green, warning amber. */
const KIND_STYLE: Record<GraphNodeKind, { label: string; edgeLabel: string; color: string }> = {
  worked_with: { label: "Worked with", edgeLabel: "worked with", color: "#1f35d8" },
  colleague: { label: "Shared organisation", edgeLabel: "shared organisation", color: "#64748b" },
  organisation: { label: "Organisations", edgeLabel: "member", color: "#0f7a56" },
  project: { label: "Projects", edgeLabel: "contributor", color: "#b45309" },
};

type EntityData = {
  label: string;
  kind: GraphNodeKind | "self";
  image: string | null;
  href: string;
  dimmed: boolean;
  matched: boolean;
};

type EntityNode = Node<EntityData, "entity">;

/** Both handles sit invisibly at the node centre, so straight edges run centre to centre. */
const HIDDEN_HANDLE = "pointer-events-none! top-1/2! left-1/2! size-px! min-h-0! min-w-0! border-0! opacity-0!";

const EntityNodeView = memo(function EntityNodeView({ id, data }: NodeProps<EntityNode>) {
  const self = data.kind === "self";
  const color = self ? "#0b1224" : KIND_STYLE[data.kind as GraphNodeKind].color;
  const square = data.kind === "organisation" || data.kind === "project";
  return (
    <div
      className={cn(
        "flex max-w-[13rem] cursor-pointer items-center gap-2 rounded-full border bg-white py-1 pl-1 pr-3 shadow-[0_1px_2px_rgba(15,23,42,0.06)] transition-[opacity,box-shadow] duration-200",
        self && "border-transparent bg-ink py-1.5 pl-1.5 pr-4 text-white shadow-md",
        data.dimmed && "opacity-30",
        data.matched && "ring-2 ring-brand ring-offset-2",
      )}
      style={self ? undefined : { borderColor: `color-mix(in srgb, ${color} 35%, white)` }}
      title={data.label}
    >
      <Handle type="target" position={Position.Top} className={HIDDEN_HANDLE} isConnectable={false} />
      <Handle type="source" position={Position.Bottom} className={HIDDEN_HANDLE} isConnectable={false} />
      <InitialsAvatar
        // The same letters as the organisation's tile everywhere else.
        initials={data.kind === "organisation" ? orgInitials(data.label) : initialsFromName(data.label)}
        hue={hueFromId(id)}
        src={data.image}
        size={self ? 34 : 28}
        className={cn("ring-0", square && "rounded-md")}
      />
      <span className="min-w-0">
        <span className={cn("block truncate text-xs font-semibold", self ? "text-white" : "text-foreground")}>{data.label}</span>
        <span className={cn("block truncate text-[10px] leading-3", self ? "text-white/70" : "text-muted-foreground")}>
          {self ? "You" : KIND_STYLE[data.kind as GraphNodeKind].edgeLabel}
        </span>
      </span>
    </div>
  );
});

const NODE_TYPES = { entity: EntityNodeView };

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

type Entity = GraphItem & { image: string | null; href: string };

function buildEntities({
  workedWith,
  colleagues,
  organisations,
  projects,
}: {
  workedWith: PublicProfile[];
  colleagues: PublicProfile[];
  organisations: Organisation[];
  projects: NetworkProject[];
}): Entity[] {
  const raw: Entity[] = [
    ...workedWith.map((person) => ({
      id: person.id,
      kind: "worked_with" as const,
      label: person.fullName,
      image: person.avatarPath,
      href: personPublicHref(person.handle, person.occupationMode),
    })),
    ...colleagues.map((person) => ({
      id: person.id,
      kind: "colleague" as const,
      label: person.fullName,
      image: person.avatarPath,
      href: personPublicHref(person.handle, person.occupationMode),
    })),
    ...organisations.map((org) => ({
      id: org.id,
      kind: "organisation" as const,
      label: org.name,
      image: org.logoPath,
      href: brandPublicHref(org.passportKind ?? "other", org.slug),
    })),
    ...projects.map((project) => ({
      id: project.id,
      kind: "project" as const,
      label: project.name,
      image: project.coverImageUrl,
      href: `/projects/${project.slug}`,
    })),
  ];
  const keep = new Set(dedupeGraphItems(raw));
  return raw.filter((item) => keep.has(item));
}

/** Starting size of a node: the overview map draws a node only when it has one. */
const NODE_SIZE = { initialWidth: 150, initialHeight: 36 };
/** Smaller graphs fit the view, so an overview map would only repeat it. */
const MINIMAP_FROM = 16;
/**
 * Below Tailwind's `sm` breakpoint, written as Tailwind writes `max-sm:` (`sm:` is `width >= 40rem`), so
 * usePhone() and those classes switch at the same width. A media query sizes rem from the browser's default
 * font size, so a px value would disagree with them whenever that default is not 16px.
 */
const PHONE_QUERY = "(width < 40rem)";
const FIT_PADDING = 0.15;
/** One object for the prop, so a re-render never swaps out the options of a fit still in progress. */
const FIT_VIEW_OPTIONS = { padding: FIT_PADDING };
/**
 * The least zoom of the opening view on a phone. Fitting every node there zooms to about 0.6 and
 * names render at 6 to 7px; at 0.8 they render at about 10px. "Fit to view" still shows every node.
 */
const READABLE_PHONE_ZOOM = 0.8;

function subscribePhone(onChange: () => void) {
  const media = window.matchMedia(PHONE_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

/** True below `sm`. False on the server and during hydration, so the first render matches the server's. */
function usePhone() {
  return useSyncExternalStore(subscribePhone, () => window.matchMedia(PHONE_QUERY).matches, () => false);
}

function Explorer({
  self,
  entities,
}: Readonly<{
  self: PublicProfile;
  entities: Entity[];
}>) {
  const router = useRouter();
  const flow = useReactFlow();
  const searchId = useId();
  const [query, setQuery] = useState("");
  const [hiddenKinds, setHiddenKinds] = useState<GraphNodeKind[]>([]);
  // On a phone the lists below hold every link, so the map waits until it is asked for. It mounts
  // only then: React Flow cannot measure a hidden canvas, and would fit the nodes to a 0 by 0 box.
  const [mapOpen, setMapOpen] = useState(false);
  const phone = usePhone();
  const showMap = mapOpen || !phone;
  const counts = useMemo(() => countByKind(entities), [entities]);
  const positions = useMemo(() => radialLayout(entities), [entities]);
  const selfHref = personPublicHref(self.handle, self.occupationMode);
  const hrefById = useMemo(() => {
    const map = new Map<string, string>([[self.id, selfHref]]);
    for (const entity of entities) map.set(entity.id, entity.href);
    return map;
  }, [entities, self.id, selfHref]);

  const searching = query.trim().length > 0;
  const matches = useMemo(
    () => new Set(entities.filter((entity) => matchesGraphQuery(entity.label, query)).map((entity) => entity.id)),
    [entities, query],
  );

  const nodes = useMemo<EntityNode[]>(
    () => [
      {
        id: self.id,
        type: "entity",
        position: { x: 0, y: 0 },
        ...NODE_SIZE,
        origin: [0.5, 0.5],
        data: { label: self.fullName, kind: "self", image: self.avatarPath, href: selfHref, dimmed: searching, matched: false },
      },
      ...entities.map((entity) => ({
        id: entity.id,
        type: "entity" as const,
        position: positions.get(entity.id) ?? { x: 0, y: 0 },
        ...NODE_SIZE,
        origin: [0.5, 0.5] as [number, number],
        hidden: hiddenKinds.includes(entity.kind),
        ariaLabel: `${entity.label}, ${KIND_STYLE[entity.kind].edgeLabel}. Press Enter to open.`,
        data: {
          label: entity.label,
          kind: entity.kind,
          image: entity.image,
          href: entity.href,
          dimmed: searching && !matches.has(entity.id),
          matched: searching && matches.has(entity.id),
        },
      })),
    ],
    [entities, hiddenKinds, matches, positions, searching, self, selfHref],
  );

  const edges = useMemo<Edge[]>(
    () =>
      entities.map((entity) => ({
        id: `${entity.kind}-${entity.id}`,
        source: self.id,
        target: entity.id,
        type: "straight",
        hidden: hiddenKinds.includes(entity.kind),
        style: {
          stroke: KIND_STYLE[entity.kind].color,
          strokeOpacity: searching && !matches.has(entity.id) ? 0.12 : 0.4,
          strokeWidth: 1.25,
        },
        ariaLabel: `${self.fullName} to ${entity.label}: ${KIND_STYLE[entity.kind].edgeLabel}`,
      })),
    [entities, hiddenKinds, matches, searching, self.fullName, self.id],
  );

  const fit = useCallback(
    (ids?: string[], { readable = false }: { readable?: boolean } = {}) => {
      const duration = prefersReducedMotion() ? 0 : 400;
      // The minimum goes in this call: fitView(options) replaces the <ReactFlow fitViewOptions>.
      void flow.fitView({
        padding: FIT_PADDING,
        duration,
        minZoom: readable && window.matchMedia(PHONE_QUERY).matches ? READABLE_PHONE_ZOOM : undefined,
        nodes: ids && ids.length > 0 ? ids.map((id) => ({ id })) : undefined,
      });
    },
    [flow],
  );

  // Refit when the map opens or a filter changes the visible set (after React Flow has measured it).
  // On a phone this view keeps names readable; "Fit to view" still shows every node.
  useEffect(() => {
    if (!showMap) return;
    const frame = window.requestAnimationFrame(() => fit(undefined, { readable: true }));
    return () => window.cancelAnimationFrame(frame);
  }, [hiddenKinds, fit, showMap]);

  const open = (id: string) => {
    const href = hrefById.get(id);
    if (href) router.push(href);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const node = (event.target as HTMLElement).closest<HTMLElement>(".react-flow__node");
    const id = node?.dataset.id;
    if (!id) return;
    event.preventDefault();
    open(id);
  };

  const visibleKinds = GRAPH_NODE_KINDS.filter((kind) => counts[kind] > 0);
  const matchCount = [...matches].filter((id) => {
    const entity = entities.find((item) => item.id === id);
    return entity && !hiddenKinds.includes(entity.kind);
  }).length;

  return (
    <section
      aria-labelledby={`${searchId}-title`}
      className="overflow-hidden rounded-lg border border-border bg-white shadow-[var(--shadow-xs)]"
    >
      <div className={cn("space-y-3 border-b border-border p-3 sm:p-4", !mapOpen && "max-sm:space-y-0 max-sm:border-b-0")}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id={`${searchId}-title`} className="type-section">
            Map
          </h2>
          <div className="flex items-center gap-3">
            <p className="type-meta tabular-nums">
              {entities.length} {entities.length === 1 ? "link" : "links"}
            </p>
            <button
              type="button"
              aria-expanded={mapOpen}
              aria-controls={`${searchId}-map`}
              onClick={() => setMapOpen((current) => !current)}
              className="inline-flex h-11 shrink-0 items-center justify-center rounded-full border border-border bg-white px-4 text-sm font-medium text-foreground hover:border-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:hidden"
            >
              {mapOpen ? "Hide map" : "Show map"}
            </button>
          </div>
        </div>
        <div className={cn("flex flex-col gap-2 sm:flex-row sm:items-center", !mapOpen && "max-sm:hidden")}>
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <label htmlFor={searchId} className="sr-only">
              Find on the map
            </label>
            <input
              id={searchId}
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  fit([...matches]);
                } else if (event.key === "Escape" && query) {
                  event.preventDefault();
                  setQuery("");
                  fit();
                }
              }}
              placeholder="Search the map"
              autoComplete="off"
              aria-describedby={`${searchId}-status`}
              className="h-11 w-full rounded-md border border-input bg-white pl-9 pr-10 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring sm:h-10 [&::-webkit-search-cancel-button]:hidden"
            />
            {query ? (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  fit();
                }}
                className="absolute right-0.5 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="size-4" aria-hidden />
                <span className="sr-only">Clear search</span>
              </button>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => fit(searching && matches.size > 0 ? [...matches] : undefined)}
            className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full border border-border bg-white px-4 text-sm font-medium text-foreground hover:border-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-10"
          >
            <Maximize2 className="size-4" aria-hidden />
            {searching && matches.size > 0 ? "Fit matches" : "Fit to view"}
          </button>
        </div>
        <p id={`${searchId}-status`} className="sr-only" aria-live="polite">
          {searching ? `${matchCount} ${matchCount === 1 ? "match" : "matches"} highlighted. Press Enter to zoom to them.` : ""}
        </p>
        <div role="group" aria-label="Show link types" className={cn("flex flex-wrap gap-1.5", !mapOpen && "max-sm:hidden")}>
          {visibleKinds.map((kind) => {
            const shown = !hiddenKinds.includes(kind);
            return (
              <button
                key={kind}
                type="button"
                aria-pressed={shown}
                onClick={() =>
                  setHiddenKinds((current) => (shown ? [...current, kind] : current.filter((item) => item !== kind)))
                }
                className={cn(
                  "inline-flex min-h-11 items-center gap-2 rounded-full border px-3 text-xs font-medium transition-colors duration-[var(--duration-fast)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-8",
                  shown
                    ? "border-border bg-white text-foreground hover:border-border-strong"
                    : "border-dashed border-border bg-surface-muted text-muted-foreground line-through decoration-muted-foreground/50",
                )}
              >
                <span
                  className="size-2.5 rounded-full"
                  style={{ background: shown ? KIND_STYLE[kind].color : "transparent", boxShadow: `inset 0 0 0 1.5px ${KIND_STYLE[kind].color}` }}
                  aria-hidden
                />
                {KIND_STYLE[kind].label}
                <span className="tabular-nums text-muted-foreground">{counts[kind]}</span>
              </button>
            );
          })}
        </div>
      </div>
      <div
        id={`${searchId}-map`}
        className={cn(
          "relative h-[440px] bg-[color-mix(in_srgb,var(--surface-muted)_45%,white)] sm:h-[540px]",
          !mapOpen && "max-sm:hidden",
        )}
        onKeyDown={onKeyDown}
        role="group"
        aria-label="Work graph map. Tab to a node and press Enter to open it; the lists below hold the same links as text."
      >
        {showMap ? (
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={NODE_TYPES}
            onNodeClick={(_, node) => open(node.id)}
            nodesDraggable={false}
            nodesConnectable={false}
            elementsSelectable
            fitView
            fitViewOptions={FIT_VIEW_OPTIONS}
            minZoom={0.25}
            maxZoom={2}
          >
            <Background variant={BackgroundVariant.Dots} gap={22} size={1} color="#d4d8e2" />
            <Controls showInteractive={false} position="bottom-left" />
            {entities.length >= MINIMAP_FROM ? <MiniMap
              pannable
              zoomable
              position="bottom-right"
              className="hidden! sm:block!"
              ariaLabel="Overview of the work graph"
              nodeColor={(node) => {
                const kind = (node.data as EntityData).kind;
                return kind === "self" ? "#0b1224" : KIND_STYLE[kind].color;
              }}
              maskColor="rgba(243, 239, 233, 0.6)"
            /> : null}
          </ReactFlow>
        ) : null}
      </div>
    </section>
  );
}

/**
 * Feature: projects-graph-explorer.
 * The member at the centre, each kind of link in its own sector, real
 * avatars, logos and project covers (initials when there is no image).
 * Legend chips filter by link type; search highlights and zooms to matches.
 */
export function WorkGraphExplorer({
  self,
  workedWith,
  colleagues,
  organisations,
  projects,
}: Readonly<{
  self: PublicProfile;
  workedWith: PublicProfile[];
  colleagues: PublicProfile[];
  organisations: Organisation[];
  projects: NetworkProject[];
}>) {
  const entities = useMemo(
    () => buildEntities({ workedWith, colleagues, organisations, projects }).filter((entity) => entity.id !== self.id),
    [workedWith, colleagues, organisations, projects, self.id],
  );
  return (
    <ReactFlowProvider>
      <Explorer self={self} entities={entities} />
    </ReactFlowProvider>
  );
}
