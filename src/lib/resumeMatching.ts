// Local, deterministic resume matching (no network or raw text storage).
interface ParsedResume {
  skills: string[];
  titles: string[];
  keywords: string[];
  seniority: string | null;
  summary: string | null;
  mode: "ai" | "heuristic";
}

// ---------------------------------------------------------------------------
// Heuristic extraction — the no-API-key path
// ---------------------------------------------------------------------------

/** Terms worth matching a job description against. */
const SKILL_DICTIONARY = [
  // languages
  "javascript",
  "typescript",
  "python",
  "java",
  "kotlin",
  "swift",
  "go",
  "golang",
  "rust",
  "ruby",
  "php",
  "c++",
  "c#",
  "scala",
  "elixir",
  "dart",
  "r",
  "matlab",
  "solidity",
  // frontend
  "react",
  "react native",
  "next.js",
  "nextjs",
  "vue",
  "nuxt",
  "angular",
  "svelte",
  "tailwind",
  "css",
  "html",
  "sass",
  "redux",
  "zustand",
  "webpack",
  "vite",
  "accessibility",
  "responsive design",
  "figma",
  "storybook",
  // backend / data
  "node.js",
  "nodejs",
  "express",
  "nestjs",
  "django",
  "flask",
  "fastapi",
  "rails",
  "spring",
  "spring boot",
  "laravel",
  ".net",
  "graphql",
  "rest api",
  "grpc",
  "postgresql",
  "postgres",
  "mysql",
  "mongodb",
  "redis",
  "elasticsearch",
  "sqlite",
  "supabase",
  "firebase",
  "prisma",
  "sql",
  "nosql",
  "dbt",
  "airflow",
  "spark",
  "kafka",
  "rabbitmq",
  "snowflake",
  "bigquery",
  "etl",
  "data pipeline",
  "data warehouse",
  // cloud / devops
  "aws",
  "azure",
  "gcp",
  "google cloud",
  "docker",
  "kubernetes",
  "terraform",
  "ansible",
  "jenkins",
  "github actions",
  "gitlab ci",
  "ci/cd",
  "linux",
  "nginx",
  "observability",
  "prometheus",
  "grafana",
  "datadog",
  "sre",
  "devops",
  // mobile
  "ios",
  "android",
  "flutter",
  "expo",
  "swiftui",
  "jetpack compose",
  // ai / ml
  "machine learning",
  "deep learning",
  "pytorch",
  "tensorflow",
  "scikit-learn",
  "nlp",
  "computer vision",
  "llm",
  "langchain",
  "pandas",
  "numpy",
  // design
  "ui design",
  "ux design",
  "user research",
  "wireframing",
  "prototyping",
  "design system",
  "interaction design",
  "usability testing",
  "adobe xd",
  "sketch",
  // product / business
  "product management",
  "roadmap",
  "stakeholder management",
  "agile",
  "scrum",
  "kanban",
  "jira",
  "okrs",
  "a/b testing",
  "analytics",
  "sql reporting",
  "project management",
  "business analysis",
  "requirements gathering",
  // finance / ops
  "accounting",
  "financial modelling",
  "financial modeling",
  "forecasting",
  "budgeting",
  "audit",
  "tax",
  "payroll",
  "excel",
  "power bi",
  "tableau",
  "supply chain",
  "logistics",
  "procurement",
  "inventory management",
  // marketing / sales
  "seo",
  "sem",
  "content marketing",
  "copywriting",
  "social media",
  "crm",
  "salesforce",
  "hubspot",
  "lead generation",
  "email marketing",
  "brand strategy",
  // soft / general
  "team leadership",
  "mentoring",
  "stakeholder communication",
  "public speaking",
  "customer support",
  "technical writing",
  "documentation",
];

const TITLE_PATTERNS = [
  "software engineer",
  "senior software engineer",
  "frontend engineer",
  "front-end engineer",
  "backend engineer",
  "back-end engineer",
  "full stack engineer",
  "fullstack engineer",
  "mobile engineer",
  "react native developer",
  "ios developer",
  "android developer",
  "data engineer",
  "data scientist",
  "data analyst",
  "analytics engineer",
  "machine learning engineer",
  "ml engineer",
  "ai engineer",
  "devops engineer",
  "site reliability engineer",
  "platform engineer",
  "cloud engineer",
  "security engineer",
  "qa engineer",
  "test engineer",
  "embedded engineer",
  "product manager",
  "product owner",
  "project manager",
  "program manager",
  "product designer",
  "ux designer",
  "ui designer",
  "ux researcher",
  "graphic designer",
  "business analyst",
  "financial analyst",
  "accountant",
  "auditor",
  "controller",
  "marketing manager",
  "digital marketer",
  "content writer",
  "copywriter",
  "sales executive",
  "account manager",
  "customer success manager",
  "operations manager",
  "supply chain analyst",
  "logistics coordinator",
  "engineering manager",
  "technical lead",
  "tech lead",
  "architect",
  "consultant",
  "teacher",
  "lecturer",
  "nurse",
  "administrator",
  "human resources",
  "recruiter",
];

function detectSeniority(text: string): string | null {
  const lower = text.toLowerCase();
  if (/\b(head of|vp of|vice president|director|chief)\b/.test(lower))
    return "leadership";
  if (/\b(principal|staff engineer|architect)\b/.test(lower))
    return "principal";
  if (/\b(lead|manager|managed a team|team lead)\b/.test(lower)) return "lead";
  if (/\b(senior|sr\.)\b/.test(lower)) return "senior";
  if (/\b(junior|jr\.|graduate|intern|entry[- ]level|fresh grad)\b/.test(lower))
    return "junior";

  // Fall back to years of experience if it's stated.
  const years = lower.match(/(\d{1,2})\+?\s*years?\s+(of\s+)?experience/);
  if (years?.[1]) {
    const n = Number.parseInt(years[1], 10);
    if (n >= 8) return "senior";
    if (n >= 4) return "mid";
    return "junior";
  }
  return null;
}

export function heuristicParse(resumeText: string): ParsedResume {
  const lower = resumeText.toLowerCase();

  const skills = SKILL_DICTIONARY.filter((term) => {
    // Word-boundary match so "r" doesn't match every word containing r, and
    // "go" doesn't match "going".
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(^|[^a-z0-9+#.])${escaped}($|[^a-z0-9+#.])`, "i").test(
      lower,
    );
  });

  const titles = TITLE_PATTERNS.filter((title) => lower.includes(title));

  // Keywords = skills plus the distinctive words from any matched titles.
  const titleWords = titles
    .flatMap((title) => title.split(/\s+/))
    .filter(
      (word) => word.length > 3 && !["engineer", "manager"].includes(word),
    );

  const keywords = Array.from(new Set([...skills, ...titles, ...titleWords]));

  return {
    skills: skills.slice(0, 40),
    titles: titles.slice(0, 10),
    keywords: keywords.slice(0, 60),
    seniority: detectSeniority(resumeText),
    summary: null,
    mode: "heuristic",
  };
}
