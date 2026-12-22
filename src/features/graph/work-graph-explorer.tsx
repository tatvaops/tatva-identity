"use client";

import { memo, useCallback, useEffect, useId, useMemo, useState, type KeyboardEvent } from "react";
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
    (ids?: string[]) => {
      const duration = prefersReducedMotion() ? 0 : 400;
      void flow.fitView({
        padding: 0.2,
        duration,
        nodes: ids && ids.length > 0 ? ids.map((id) => ({ id })) : undefined,
      });
    },
    [flow],
  );

  // Refit when a filter changes the visible set (after React Flow has measured it).
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => fit());
    return () => window.cancelAnimationFrame(frame);
  }, [hiddenKinds, fit]);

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
      <div className="space-y-3 border-b border-border p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id={`${searchId}-title`} className="type-section">
            Map
          </h2>
          <p className="type-meta tabular-nums">
            {entities.length} {entities.length === 1 ? "link" : "links"}
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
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
              placeholder="Find a person, organisation or project"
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
        <div role="group" aria-label="Show link types" className="flex flex-wrap gap-1.5">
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
        className="relative h-[440px] bg-[color-mix(in_srgb,var(--surface-muted)_45%,white)] sm:h-[540px]"
        onKeyDown={onKeyDown}
        role="group"
        aria-label="Work graph map. Tab to a node and press Enter to open it; the lists below hold the same links as text."
      >
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={NODE_TYPES}
          onNodeClick={(_, node) => open(node.id)}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable
          fitView
          fitViewOptions={{ padding: 0.2 }}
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
