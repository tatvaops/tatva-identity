"use client";

import * as TabsPrimitive from "@radix-ui/react-tabs";
import { cn } from "@/lib/utils";

export const Tabs = TabsPrimitive.Root;

export function TabsList({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.List>) {
  return (
    <TabsPrimitive.List
      className={cn("flex gap-0 overflow-x-auto border-b border-border", className)}
      {...props}
    />
  );
}

export function TabsTrigger({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      className={cn(
        // Inset ring: the list scrolls horizontally, which would clip an offset focus ring.
        "min-h-11 shrink-0 border-b-2 border-transparent px-2.5 py-2 text-sm font-medium text-muted-foreground transition-colors focus-visible:ring-inset focus-visible:ring-offset-0 data-[state=active]:border-brand data-[state=active]:text-foreground sm:min-h-10 sm:px-3 sm:py-2.5",
        className,
      )}
      {...props}
    />
  );
}

export function TabsContent({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return <TabsPrimitive.Content className={cn("pt-3.5 sm:pt-4", className)} {...props} />;
}
