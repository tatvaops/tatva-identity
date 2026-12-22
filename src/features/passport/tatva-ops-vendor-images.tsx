"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { deleteLinkedVendorImage, uploadLinkedVendorImages } from "@/lib/actions/tatva-vendor-images";
import type { TatvaVendorImageGroup } from "@/lib/tatva-ops/images";
import type { TatvaVendorService } from "@/lib/tatva-ops/vendors";

export function TatvaOpsVendorImages({
  services,
  groups,
  writesAllowed,
}: Readonly<{
  services: TatvaVendorService[];
  groups: TatvaVendorImageGroup[];
  writesAllowed: boolean;
}>) {
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const namedServices = services.filter((service) => service.name);

  return (
    <div className="mt-4 space-y-4">
      {groups.length === 0 ? (
        <p className="text-sm text-muted-foreground">No portfolio images on this TatvaOps vendor yet.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {groups.flatMap((group) =>
            group.images.map((image) => (
              <li key={image.key} className="overflow-hidden rounded-lg border border-border bg-white">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={image.url} alt={image.caption || "Vendor portfolio"} className="h-28 w-full object-cover" />
                {writesAllowed ? (
                  <form
                    className="p-2"
                    action={() => {
                      startTransition(async () => {
                        const result = await deleteLinkedVendorImage(image.key);
                        setMessage(result.ok ? "Image deleted." : result.error);
                      });
                    }}
                  >
                    <Button type="submit" variant="ghost" size="sm" disabled={pending} className="w-full">
                      Delete
                    </Button>
                  </form>
                ) : null}
              </li>
            )),
          )}
        </ul>
      )}

      {writesAllowed && namedServices.length > 0 ? (
        <form
          className="space-y-2 rounded-lg border border-border p-3"
          action={(formData) => {
            startTransition(async () => {
              const result = await uploadLinkedVendorImages(formData);
              setMessage(result.ok ? "Images uploaded." : result.error);
            });
          }}
        >
          <p className="text-sm font-medium">Add portfolio images</p>
          <label className="block text-xs text-muted-foreground" htmlFor="tatva-vendor-service">
            Service on this vendor profile
          </label>
          <select
            id="tatva-vendor-service"
            name="serviceId"
            required
            className="h-10 w-full rounded-md border border-border bg-white px-3 text-sm"
            defaultValue={namedServices[0]?.id}
          >
            {namedServices.map((service) => (
              <option key={service.id} value={service.id}>
                {service.name}
              </option>
            ))}
          </select>
          <input
            type="file"
            name="images"
            accept="image/jpeg,image/png,image/webp,image/gif"
            multiple
            required
            className="block w-full text-sm"
          />
          <Button type="submit" disabled={pending}>
            Upload to TatvaOps
          </Button>
        </form>
      ) : writesAllowed ? (
        <p className="text-sm text-muted-foreground">Connect a service on TatvaOps before filing portfolio images.</p>
      ) : (
        <p className="text-sm text-muted-foreground">
          Production image upload stays off until the production CloudFront host is confirmed.
        </p>
      )}
      {message ? <p className="text-sm text-muted-foreground">{message}</p> : null}
    </div>
  );
}
