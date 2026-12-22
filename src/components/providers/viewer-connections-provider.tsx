"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { ViewerConnections } from "@/lib/data/network";

const ViewerConnectionsContext = createContext<ViewerConnections>({});

export function ViewerConnectionsProvider({ value, children }: Readonly<{ value: ViewerConnections; children: ReactNode }>) {
  return <ViewerConnectionsContext.Provider value={value}>{children}</ViewerConnectionsContext.Provider>;
}

/** Who the signed-in person is connected to or has a request with. Empty when signed out. */
export function useViewerConnections() {
  return useContext(ViewerConnectionsContext);
}
