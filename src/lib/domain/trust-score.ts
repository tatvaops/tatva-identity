export type TrustEvidence = {
  gstVerified: boolean;
  kycVerified: boolean;
  verifiedProjects: number;
  verifiedReviews: number;
  hasQcNotes: boolean;
};

export type TrustBreakdown = {
  label: string;
  ok: boolean;
};

export type TrustChecks = {
  breakdown: TrustBreakdown[];
  insufficient: boolean;
};

function counted(count: number, singular: string, plural: string) {
  return `${count} ${count === 1 ? singular : plural}`;
}

/** The labelled checks of a trust panel. Each is on file or not yet: nothing is added up into a score. */
export function trustEvidenceChecks(input: TrustEvidence, minReviews = 2): TrustChecks {
  const reviewsOk = input.verifiedReviews >= minReviews;
  const reviews =
    input.verifiedReviews <= 0
      ? "Verified reviews"
      : reviewsOk
        ? counted(input.verifiedReviews, "verified review", "verified reviews")
        : `${counted(input.verifiedReviews, "verified review", "verified reviews")}, ${minReviews} needed`;
  const breakdown: TrustBreakdown[] = [
    { label: "GST verified", ok: input.gstVerified },
    { label: "KYC verified", ok: input.kycVerified },
    {
      label:
        input.verifiedProjects > 0
          ? counted(input.verifiedProjects, "project call checked", "project calls checked")
          : "Project calls checked",
      ok: input.verifiedProjects > 0,
    },
    { label: "QC records available", ok: input.hasQcNotes },
    { label: reviews, ok: reviewsOk },
  ];
  return { breakdown, insufficient: !reviewsOk && input.verifiedProjects === 0 };
}
