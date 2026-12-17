/** Facts about the service that legal pages, footers and emails must state the same way everywhere. */
export const SITE = {
  name: "LearnOpto",
  url: "https://learnopto.site",
  /** The person responsible for LearnOpto and for the personal data it processes. */
  operator: "Ronit Mexson",
  /** Where "About the creator" points visitors for more of the creator's work. */
  creatorUrl: "https://github.com/ronitmexson2924",
  sourceUrl: "https://github.com/ronitmexson2924/LearnOpto",
  supportEmail: "support@learnopto.site",
  privacyEmail: "privacy@learnopto.site",
  /** Shown as "Last updated" on the Privacy Policy, Terms and Cookie Policy. */
  legalUpdated: "14 December 2026",
  legalUpdatedIso: "2026-12-14",
} as const;

/** Opens the visitor's email app with a feedback message ready to write. */
export const FEEDBACK_MAILTO = `mailto:${SITE.supportEmail}?subject=${encodeURIComponent("LearnOpto feedback")}&body=${encodeURIComponent("What I was trying to do:\n\nWhat happened:\n\nIdeas:\n")}`;
