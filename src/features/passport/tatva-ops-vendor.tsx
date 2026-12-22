import { Card } from "@/components/ui/card";
import { TatvaOpsVendorImages } from "@/features/passport/tatva-ops-vendor-images";
import type { LinkedTatvaVendorWorkspace, NearbyTatvaVendor } from "@/lib/tatva-ops/linked-vendor";
import type { TatvaCatalogService } from "@/lib/tatva-ops/services";

export function TatvaOpsVendorPanel({
  workspace,
}: Readonly<{
  workspace: LinkedTatvaVendorWorkspace | null;
}>) {
  if (!workspace) return null;
  const { vendor, address, images, catalog, writesAllowed, openDisputes } = workspace;
  const catalogById = new Map(catalog.map((row) => [row.id, row]));
  const title = vendor.companyName || vendor.fullName || "TatvaOps vendor";
  return (
    <Card className="p-4 sm:p-5">
      <p className="text-sm font-semibold">TatvaOps vendor profile</p>
      <p className="mt-1 text-sm text-muted-foreground">
        Matched to this WhatsApp number on the same TatvaOps stack that issued the sign-in. This is not an IDENTITI
        brand page and not Vertex quote.
      </p>
      <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs text-muted-foreground">Name</dt>
          <dd className="font-medium">{title}</dd>
        </div>
        {vendor.vendorCode ? (
          <div>
            <dt className="text-xs text-muted-foreground">Vendor code</dt>
            <dd>{vendor.vendorCode}</dd>
          </div>
        ) : null}
        {vendor.companyType ? (
          <div>
            <dt className="text-xs text-muted-foreground">Company type</dt>
            <dd>{vendor.companyType}</dd>
          </div>
        ) : null}
        <div>
          <dt className="text-xs text-muted-foreground">Verified</dt>
          <dd>{vendor.isVerified ? "Yes" : "No"}</dd>
        </div>
        {address?.formattedAddress || vendor.businessAddress ? (
          <div className="sm:col-span-2">
            <dt className="text-xs text-muted-foreground">Address</dt>
            <dd>{address?.formattedAddress || vendor.businessAddress}</dd>
          </div>
        ) : null}
      </dl>
      {vendor.services.length > 0 ? (
        <div className="mt-4">
          <p className="text-sm font-medium">Connected services</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {vendor.services.map((service) => {
              const catalogRow = catalogById.get(service.id);
              return (
                <li key={service.id} className="rounded-full border border-border px-3 py-1 text-xs">
                  {service.name || catalogRow?.name || service.serviceCode || service.id}
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">No services are connected on this vendor profile.</p>
      )}
      {openDisputes > 0 ? (
        <p className="mt-3 text-sm text-amber-800">{openDisputes} open image dispute{openDisputes === 1 ? "" : "s"}.</p>
      ) : null}
      <TatvaOpsVendorImages services={vendor.services} groups={images} writesAllowed={writesAllowed} />
    </Card>
  );
}

export function TatvaOpsNearbyVendors({ vendors }: Readonly<{ vendors: NearbyTatvaVendor[] }>) {
  if (vendors.length === 0) return null;
  return (
    <Card className="p-4 sm:p-5">
      <p className="text-sm font-semibold">Nearby TatvaOps vendors</p>
      <p className="mt-1 text-sm text-muted-foreground">
        Matched from your TatvaOps address on this stack. Phone numbers and bank details stay off this list.
      </p>
      <ul className="mt-3 divide-y divide-border">
        {vendors.map((vendor) => (
          <li key={vendor.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2.5">
            <span className="text-sm font-medium">
              {vendor.name}
              {vendor.verified ? " · verified" : ""}
            </span>
            <span className="text-xs text-muted-foreground">
              {vendor.distanceKm} km
              {vendor.services[0] ? ` · ${vendor.services.slice(0, 2).join(", ")}` : ""}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function TatvaOpsServiceFilters({ services }: Readonly<{ services: TatvaCatalogService[] }>) {
  if (services.length === 0) return null;
  return (
    <Card className="p-4 sm:p-5">
      <p className="text-sm font-semibold">TatvaOps services</p>
      <p className="mt-1 text-sm text-muted-foreground">Active catalog rows from this TatvaOps stack, used for filters.</p>
      <ul className="mt-3 flex flex-wrap gap-2">
        {services.map((service) => (
          <li key={service.id} className="rounded-full border border-border px-3 py-1 text-xs">
            {service.name}
          </li>
        ))}
      </ul>
    </Card>
  );
}
