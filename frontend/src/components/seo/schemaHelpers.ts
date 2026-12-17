export const SITE_URL = "https://learnopto.site";
const CREATOR_URL = "https://github.com/ronitmexson2924";
const SOURCE_URL = "https://github.com/ronitmexson2924/LearnOpto";

export const buildWebSiteSchema = () => ({
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "LearnOpto",
  alternateName: "LearnOpto AI Study Assistant",
  url: SITE_URL,
  description: "AI-powered educational search platform that curates top YouTube videos, podcasts, technical documentation, and courses into structured study paths.",
  publisher: {
    "@type": "Organization",
    name: "LearnOpto",
    url: SITE_URL,
    logo: `${SITE_URL}/logo.svg`,
  },
});

export const buildOrganizationSchema = () => ({
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "LearnOpto",
  url: SITE_URL,
  logo: `${SITE_URL}/logo.svg`,
  description: "LearnOpto is an AI-powered educational discovery engine eliminating search fatigue for self-directed learners and developers worldwide.",
  founder: {
    "@type": "Person",
    name: "Ronit Mexson",
    url: CREATOR_URL,
    sameAs: [CREATOR_URL],
    jobTitle: "Founder & Lead Architect",
  },
  sameAs: [CREATOR_URL, SOURCE_URL],
});

export const buildSoftwareApplicationSchema = () => ({
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "LearnOpto",
  operatingSystem: "All (Web App)",
  applicationCategory: "EducationalApplication",
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "USD",
    availability: "https://schema.org/InStock",
  },
  description: "LearnOpto is an AI-driven learning platform that aggregates YouTube tutorials, technical documentation, podcasts, and courses into personalized roadmaps with real-time URL reachability verification.",
  featureList: [
    "AI Multi-Source Curation across Videos, Podcasts, Docs & Courses",
    "Every Link Checked Before It's Shown",
    "Personalized Learning Library & Bookmarks",
    "Adaptable Media Preference Weighting",
    "Google & GitHub OAuth 2.0 Sign-in",
    "Activity Analytics & Progress Tracking",
  ],
  author: {
    "@type": "Person",
    name: "Ronit Mexson",
    url: "https://github.com/ronitmexson2924",
  },
});

export const buildFAQSchema = (faqs: Array<{ question: string; answer: string }>) => ({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faqs.map((faq) => ({
    "@type": "Question",
    name: faq.question,
    acceptedAnswer: {
      "@type": "Answer",
      text: faq.answer,
    },
  })),
});

export const buildBreadcrumbSchema = (items: Array<{ name: string; url: string }>) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: items.map((item, index) => ({
    "@type": "ListItem",
    position: index + 1,
    name: item.name,
    item: item.url.startsWith("http") ? item.url : `${SITE_URL}${item.url}`,
  })),
});

/** A topic page: what it helps you learn. LearnOpto runs no courses and issues no certificates. */
export const buildLearningResourceSchema = (resource: {
  name: string;
  description: string;
  url: string;
  teaches: string[];
  category: string;
}) => ({
  "@context": "https://schema.org",
  "@type": "LearningResource",
  name: resource.name,
  description: resource.description,
  url: resource.url,
  teaches: resource.teaches,
  about: resource.category,
  isAccessibleForFree: true,
  inLanguage: "en",
  provider: { "@type": "Organization", name: "LearnOpto", url: SITE_URL },
});

/** A list of real resources (the sample searches), in ranked order. */
export const buildItemListSchema = (name: string, items: Array<{ name: string; url: string }>) => ({
  "@context": "https://schema.org",
  "@type": "ItemList",
  name,
  itemListOrder: "https://schema.org/ItemListOrderDescending",
  numberOfItems: items.length,
  itemListElement: items.map((item, index) => ({ "@type": "ListItem", position: index + 1, name: item.name, url: item.url })),
});

/** The About page: the person behind LearnOpto. */
export const buildPersonSchema = () => ({
  "@context": "https://schema.org",
  "@type": "ProfilePage",
  url: `${SITE_URL}/about`,
  mainEntity: {
    "@type": "Person",
    name: "Ronit Mexson",
    url: `${SITE_URL}/about`,
    image: `${SITE_URL}/creator.jpg`,
    jobTitle: "Creator of LearnOpto",
    sameAs: [CREATOR_URL],
    knowsAbout: ["Web development", "React", "TypeScript", "Cloudflare Workers", "Generative AI"],
  },
});

export const buildHowToSchema = (howTo: {
  name: string;
  description: string;
  steps: Array<{ title: string; text: string }>;
}) => ({
  "@context": "https://schema.org",
  "@type": "HowTo",
  name: howTo.name,
  description: howTo.description,
  step: howTo.steps.map((s, idx) => ({
    "@type": "HowToStep",
    position: idx + 1,
    name: s.title,
    text: s.text,
  })),
});
