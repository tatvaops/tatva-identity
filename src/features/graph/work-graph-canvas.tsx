"use client";

import { useMemo } from "react";
import { Background, Controls, ReactFlow, type Edge, type Node } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useFeature } from "@/components/providers/feature-flags-provider";
import { WorkGraphExplorer } from "@/features/graph/work-graph-explorer";
import { PROJECT_FLAGS } from "@/lib/features/registry/projects";
import type { NetworkProject, Organisation, PublicProfile } from "@/lib/types/identity";

type CanvasProps = {
  self: PublicProfile;
  workedWith: PublicProfile[];
  colleagues: PublicProfile[];
  organisations: Organisation[];
  projects: NetworkProject[];
};

/** The explorer while projects-graph-explorer is on; the basic map otherwise. */
export function WorkGraphCanvas(props: CanvasProps) {
  const explorer = useFeature(PROJECT_FLAGS.graphExplorer);
  return explorer ? <WorkGraphExplorer {...props} /> : <BasicWorkGraphCanvas {...props} />;
}

function BasicWorkGraphCanvas({ self, workedWith: direct, colleagues, organisations, projects }: CanvasProps) {
  const workedWith = useMemo(() => {
    const people = [...direct];
    for (const person of colleagues) {
      if (!people.some((row) => row.id === person.id)) people.push(person);
    }
    return people;
  }, [direct, colleagues]);
  const { nodes, edges } = useMemo(() => {
    const nextNodes: Node[] = [
      {
        id: self.id,
        position: { x: 280, y: 180 },
        data: { label: self.fullName },
        style: { borderRadius: 8, padding: 8, fontSize: 12, border: "1px solid #e5e7eb", background: "#fff" },
      },
    ];
    const nextEdges: Edge[] = [];
    workedWith.forEach((person, index) => {
      nextNodes.push({
        id: person.id,
        position: { x: 40 + (index % 3) * 180, y: 20 + Math.floor(index / 3) * 80 },
        data: { label: person.fullName },
        style: { borderRadius: 8, padding: 8, fontSize: 12, border: "1px solid #e5e7eb", background: "#fff" },
      });
      nextEdges.push({ id: `ww-${person.id}`, source: self.id, target: person.id, label: "worked with" });
    });
    organisations.forEach((org, index) => {
      nextNodes.push({
        id: org.id,
        position: { x: 40 + (index % 3) * 180, y: 320 + Math.floor(index / 3) * 80 },
        data: { label: org.name },
        style: { borderRadius: 8, padding: 8, fontSize: 12, border: "1px solid #d7dbe8", background: "#f1f3f7" },
      });
      nextEdges.push({ id: `org-${org.id}`, source: self.id, target: org.id, label: "organisation" });
    });
    projects.forEach((project, index) => {
      nextNodes.push({
        id: project.id,
        position: { x: 560, y: 40 + index * 80 },
        data: { label: project.name },
        style: { borderRadius: 8, padding: 8, fontSize: 12, border: "1px solid #dde1ea", background: "#f6f7fa" },
      });
      nextEdges.push({ id: `proj-${project.id}`, source: self.id, target: project.id, label: "project" });
    });
    return { nodes: nextNodes, edges: nextEdges };
  }, [self, workedWith, organisations, projects]);

  return (
    <div className="h-[420px] overflow-hidden rounded-lg border border-border bg-white sm:h-[460px]">
      <ReactFlow nodes={nodes} edges={edges} fitView>
        <Background />
        <Controls />
      </ReactFlow>
    </div>
  );
}
