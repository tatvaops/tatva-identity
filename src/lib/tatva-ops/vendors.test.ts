import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseTatvaCatalogService } from "@/lib/tatva-ops/services";
import { parseTatvaVendorImageGroup } from "@/lib/tatva-ops/images";
import { lastTenDigits, publicTatvaImageUrl, tatvaPageWalkDone } from "@/lib/tatva-ops/parse";
import { parseTatvaVendorProfile, summarizeTatvaVendor, vendorConnectedToService } from "@/lib/tatva-ops/vendors";
import { tatvaServiceToken, tatvaVendorApiKey } from "@/lib/tatva-ops/http";

const VENDOR_ID = "6b2a0cc1fe37be10d798397f";
const SERVICE_ID = "6926b7865c6d9f597ae41693";
const DEV_MEDIA = "https://d187u6mpwmtl08.cloudfront.net";

describe("summarizeTatvaVendor", () => {
  it("reads a vendor list entry", () => {
    const summary = summarizeTatvaVendor({
      vendor: { _id: VENDOR_ID, companyName: "Aurum", phoneNumber: "9876543210", isArchived: false },
      services: [],
    });
    assert.deepEqual(summary, { id: VENDOR_ID, name: "Aurum", phone: "9876543210", archived: false });
  });

  it("reads a vendor detail body, where the vendor sits under data", () => {
    const summary = summarizeTatvaVendor({
      success: true,
      data: { vendor: { _id: VENDOR_ID, fullName: "Ravi Kumar", phoneNumber: "+91 98765 43210", isArchived: true }, services: [] },
    });
    assert.deepEqual(summary, { id: VENDOR_ID, name: "Ravi Kumar", phone: "+91 98765 43210", archived: true });
  });

  it("returns null without an id, or with an id that is not a 24-hex TatvaOps ObjectId", () => {
    assert.equal(summarizeTatvaVendor({ vendor: { companyName: "No id" } }), null);
    assert.equal(summarizeTatvaVendor({ vendor: { _id: "v1", companyName: "Made up" } }), null);
  });
});

describe("parseTatvaVendorProfile", () => {
  it("reads services as ObjectId or populated objects and skips bank fields", () => {
    const profile = parseTatvaVendorProfile({
      data: {
        vendor: {
          _id: VENDOR_ID,
          companyName: "Aurum",
          phoneNumber: "+91 98765 43210",
          accountNumber: "should-not-surface",
          gstNo: "should-not-surface",
        },
        services: [{ serviceId: { _id: SERVICE_ID, name: "Residential Construction", serviceCode: "RESCON14" } }],
      },
    });
    assert.equal(profile?.id, VENDOR_ID);
    assert.equal(profile?.services[0]?.id, SERVICE_ID);
    assert.equal(profile?.services[0]?.name, "Residential Construction");
    assert.equal(vendorConnectedToService(profile!, SERVICE_ID), true);
    assert.equal("accountNumber" in (profile as object), false);
  });

  it("keeps vendor pictures only from an approved media host, and never a private bucket link", () => {
    const profile = parseTatvaVendorProfile({
      vendor: {
        _id: VENDOR_ID,
        vendorLogo: "https://elsewhere.example/logo.png",
        bannerImage: { url: `${DEV_MEDIA}/tatvavendor/banner.png` },
        profileImage: "https://tatvaops-local.s3.amazonaws.com/tatvavendor/face.png",
      },
    });
    assert.equal(profile?.vendorLogo, null);
    assert.equal(profile?.bannerImage, `${DEV_MEDIA}/tatvavendor/banner.png`);
    assert.equal(profile?.profileImage, null);
  });
});

describe("catalog, images, and pagination", () => {
  it("keeps an active named catalog row and drops deleted ones", () => {
    assert.equal(
      parseTatvaCatalogService({ _id: SERVICE_ID, name: "Interiors", isActive: true, isDeleted: false })?.name,
      "Interiors",
    );
    assert.equal(parseTatvaCatalogService({ _id: SERVICE_ID, name: "Interiors", isDeleted: true }), null);
    assert.equal(parseTatvaCatalogService({ _id: SERVICE_ID, isActive: true }), null);
  });

  it("keeps CloudFront image URLs and drops private bucket URLs", () => {
    const group = parseTatvaVendorImageGroup({
      _id: "6b251939edaa295f3b018fc4",
      vendorId: VENDOR_ID,
      serviceId: SERVICE_ID,
      images: [
        {
          key: `tatvavendor/${VENDOR_ID}/service-images/${SERVICE_ID}/a.png`,
          url: `${DEV_MEDIA}/tatvavendor/${VENDOR_ID}/service-images/${SERVICE_ID}/a.png`,
        },
        {
          key: "private",
          url: "https://tatvaops-local.s3.amazonaws.com/tatvavendor/x.png",
        },
      ],
    });
    assert.equal(group?.images.length, 1);
    assert.equal(publicTatvaImageUrl("https://s3.ap-south-1.amazonaws.com/tatvaops-local/x.png"), null);
  });

  it("shows a picture link only over https, on an approved host", () => {
    assert.equal(publicTatvaImageUrl(`${DEV_MEDIA}/tatvavendor/a.png`), `${DEV_MEDIA}/tatvavendor/a.png`);
    assert.equal(publicTatvaImageUrl("http://d187u6mpwmtl08.cloudfront.net/tatvavendor/a.png"), null);
    assert.equal(publicTatvaImageUrl("https://elsewhere.example/a.png"), null);
    assert.equal(publicTatvaImageUrl("tatvavendor/a.png"), null);
  });

  it("walks until pagination.pages is done", () => {
    assert.equal(
      tatvaPageWalkDone({ page: 1, received: 100, limit: 100, pagination: { page: 1, limit: 100, total: 21, pages: 1 } }),
      true,
    );
    assert.equal(
      tatvaPageWalkDone({
        page: 1,
        received: 1,
        limit: 1,
        pagination: { page: 1, limit: 1, total: 17, pages: 17 },
      }),
      false,
    );
  });

  it("matches phones by the last 10 digits", () => {
    assert.equal(lastTenDigits("+91 98765 43210"), "9876543210");
  });
});

describe("TatvaOps env names stay separate", () => {
  it("does not treat the service token as the vendor API key", () => {
    const env = { TATVA_SERVICE_TOKEN: "service-token", TATVA_VENDOR_API_KEY: "vendor-key" };
    assert.equal(tatvaServiceToken(env), "service-token");
    assert.equal(tatvaVendorApiKey(env), "vendor-key");
    assert.equal(tatvaVendorApiKey({ TATVA_SERVICE_TOKEN: "service-token" }), "");
  });
});
