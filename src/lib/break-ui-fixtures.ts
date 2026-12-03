import type { MarketplaceProfile, ReciprocalMatch } from "@/types/database";

/**
 * Dev-only worst-case fixtures for the break-ui audit.
 *
 * Never reachable in a production build: every consumer guards on
 * NODE_ENV !== "production". Values are either the longest the UI or DB
 * accepts (profile name 80, headline 120, bio 500, skill 60, proposal 300)
 * or a realistic-but-awkward value a real member could save.
 */

export type BreakDataset = "worst" | "empty" | "one" | "many" | "demo";

export function isBreakDataset(value: string | null): value is BreakDataset {
  return value === "worst" || value === "empty" || value === "one" || value === "many";
}

/** The URL part of the fixture is only read in development. */
export function breakDataEnabled(): boolean {
  return process.env.NODE_ENV !== "production";
}

const LONG_URL =
  "https://www.example-university.edu/departments/computational-linguistics/people/maria-de-los-angeles-fernandez-de-la-vega-y-montenegro/research";

const HEADLINE_120 =
  "Comparative literature, computational linguistics, and the poetics of machine translation across Iberian and Latin American traditions.";

const BIO_500 =
  "I teach the parts of language technology that survive contact with real text: corpus annotation, evaluation, and translation memory. " +
  "Most of my work starts with a messy archive and ends with a pipeline someone else can run. I am happy to walk through the boring " +
  "middle — licensing, alignment, annotation guidelines — because that is where most projects quietly fail. My current reading list lives at " +
  LONG_URL +
  " and I keep a public notebook of failure cases. Ask me about low-resource languages, OCR cleanup, or why your embeddings look great in a " +
  "demo and useless in production.";

export const WORST_PROFILES: MarketplaceProfile[] = [
  {
    profile_id: "worst-1",
    name: "María de los Ángeles Fernández de la Vega y Montenegro",
    headline: HEADLINE_120,
    bio: BIO_500.slice(0, 500),
    avatar_url: null,
    offered: [
      "Computational linguistics and natural language processing",
      "C++20CoroutinesAndTemplateMetaprogrammingDeepDive",
      "Corpus annotation",
      "Evaluation design",
      "Python",
      "Spanish",
      "Portuguese",
      "Translation memory maintenance",
      "OCR cleanup",
      "Annotation guidelines",
      "Low-resource languages",
      "Digital archives",
      "Metadata",
      "Peer review",
    ],
    wanted: [
      "Guitar",
      "Music theory",
      "Rust",
      "Bookbinding",
      "Letterpress printing",
      "Catalan",
    ],
    session_format: "EITHER",
    is_direct_match: true,
  },
  {
    profile_id: "worst-2",
    name: "🎸 Guitar Guru",
    headline:
      "Session guitarist and arranger — I can teach you to hear chord changes instead of guessing at them.",
    bio: "Fifteen years of wedding bands, two years of conservatory, one very patient neighbour.",
    avatar_url: null,
    offered: ["Guitar", "Ear training"],
    wanted: [],
    session_format: "IN_PERSON",
    is_direct_match: false,
  },
  {
    profile_id: "worst-3",
    name: "BartholomewFitzgeraldMontgomeryNorthwind",
    headline: null,
    bio: null,
    avatar_url: null,
    offered: ["Statistics", "R"],
    wanted: ["Python", "Data visualisation"],
    session_format: "ONLINE",
    is_direct_match: true,
  },
  {
    profile_id: "worst-4",
    name: null,
    headline: null,
    bio: null,
    avatar_url: null,
    offered: [],
    wanted: [],
    session_format: "EITHER",
    is_direct_match: false,
  },
  {
    profile_id: "worst-5",
    name: "Jo",
    headline: "I fix bikes and build wheels.",
    bio: "Bring your own spokes.",
    avatar_url: "https://example.invalid/avatars/jo.png",
    offered: ["Bicycle maintenance", "Wheel building"],
    wanted: ["Welding"],
    session_format: "IN_PERSON",
    is_direct_match: false,
  },
  {
    profile_id: "worst-6",
    name: "Nguyễn Thị Thu Hà",
    headline: "Vietnamese, Thai, and the tones in between.",
    bio: "Tones are not decoration; they are the sentence. I teach them with your own recordings.",
    avatar_url: null,
    offered: ["Vietnamese", "Thai", "Phonetics"],
    wanted: ["Mandarin", "Japanese"],
    session_format: "ONLINE",
    is_direct_match: false,
  },
];

export const WORST_MATCHES: ReciprocalMatch[] = [
  {
    partner_id: "worst-1",
    partner_name: "María de los Ángeles Fernández de la Vega y Montenegro",
    partner_bio: BIO_500.slice(0, 500),
    partner_avatar_url: null,
    skills_you_teach: [
      "Computational linguistics and natural language processing",
    ],
    skills_you_gain: ["Guitar", "Music theory"],
  },
  {
    partner_id: "worst-2",
    partner_name: "🎸 Guitar Guru",
    partner_bio:
      "Session guitarist and arranger — I can teach you to hear chord changes instead of guessing at them.",
    partner_avatar_url: null,
    skills_you_teach: ["Guitar"],
    skills_you_gain: ["Ear training", "Arranging"],
  },
  {
    partner_id: "worst-3",
    partner_name: "BartholomewFitzgeraldMontgomeryNorthwind",
    partner_bio: null,
    partner_avatar_url: null,
    skills_you_teach: ["Statistics"],
    skills_you_gain: ["R"],
  },
  {
    partner_id: "worst-4",
    partner_name: null,
    partner_bio: null,
    partner_avatar_url: null,
    skills_you_teach: [],
    skills_you_gain: ["Python"],
  },
  {
    partner_id: "worst-5",
    partner_name: "Jo",
    partner_bio: "Bring your own spokes.",
    partner_avatar_url: "https://example.invalid/avatars/jo.png",
    skills_you_teach: ["Bicycle maintenance"],
    skills_you_gain: ["Welding"],
  },
  {
    partner_id: "worst-6",
    partner_name: "Nguyễn Thị Thu Hà",
    partner_bio:
      "Tones are not decoration; they are the sentence. I teach them with your own recordings.",
    partner_avatar_url: null,
    skills_you_teach: ["Vietnamese", "Phonetics"],
    skills_you_gain: ["Mandarin"],
  },
];

function many<T extends { profile_id?: string; partner_id?: string }>(
  rows: T[],
  count: number,
): T[] {
  const out: T[] = [];
  for (let i = 0; i < count; i += 1) {
    const row = rows[i % rows.length]!;
    const name = `Member ${String(i + 1).padStart(4, "0")} ${row.profile_id ?? row.partner_id}`;
    out.push({
      ...row,
      ...(row.profile_id ? { profile_id: `many-${i}` } : { partner_id: `many-${i}` }),
      ...(row.profile_id ? { name } : { partner_name: name }),
    });
  }
  return out;
}

export function fixtureProfiles(dataset: BreakDataset): MarketplaceProfile[] {
  if (dataset === "empty") return [];
  if (dataset === "one") return WORST_PROFILES.slice(0, 1);
  if (dataset === "many") return many(WORST_PROFILES, 1000);
  return WORST_PROFILES;
}

export function fixtureMatches(dataset: BreakDataset): ReciprocalMatch[] {
  if (dataset === "empty") return [];
  if (dataset === "one") return WORST_MATCHES.slice(0, 1);
  if (dataset === "many") return many(WORST_MATCHES, 1000);
  return WORST_MATCHES;
}
