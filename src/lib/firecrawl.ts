import Firecrawl from "@mendable/firecrawl-js";

const MAX_MARKDOWN_CHARS = 60_000;

export interface ScrapedDeliverable {
  url: string;
  title: string | null;
  markdown: string;
  characterCount: number;
  truncated: boolean;
  scrapedAt: string;
}

function isDisallowedHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === "localhost" ||
    lower.endsWith(".localhost") ||
    lower.endsWith(".local") ||
    lower === "0.0.0.0" ||
    lower === "::1" ||
    lower === "[::1]"
  ) {
    return true;
  }

  // Reject private/loopback/link-local IPv4 ranges to avoid SSRF against internal hosts
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(lower);
  if (ipv4Match) {
    const [, aStr, bStr] = ipv4Match;
    const a = Number(aStr);
    const b = Number(bStr);
    if (
      a === 127 ||
      a === 10 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 192 && b === 168) ||
      (a === 172 && b >= 16 && b <= 31)
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Validates that a deliverable URL is a public HTTP/HTTPS endpoint before
 * sending it to Firecrawl.
 */
export function validatePublicDeliverableUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error("Deliverable URL must be a valid absolute URL.");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Deliverable URL must start with http:// or https://.");
  }

  if (isDisallowedHostname(parsed.hostname)) {
    throw new Error(
      "Deliverable URL must point to a public website or repository, not a local/private host."
    );
  }

  return parsed.toString();
}

/**
 * Scrapes a submitted GitHub repository or live web deliverable into clean
 * Markdown via Firecrawl.
 */
export async function scrapeDeliverableUrl(
  submissionUrl: string
): Promise<ScrapedDeliverable> {
  const apiKey = process.env.FIRECRAWL_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "FIRECRAWL_API_KEY is not configured. Add it to .env.local to scrape deliverables."
    );
  }

  const safeUrl = validatePublicDeliverableUrl(submissionUrl);
  const firecrawl = new Firecrawl({ apiKey });

  const doc = await firecrawl.scrape(safeUrl, {
    formats: ["markdown"],
    onlyMainContent: true,
  });

  const rawMarkdown = doc.markdown?.trim() ?? "";
  if (!rawMarkdown) {
    throw new Error(
      `Firecrawl returned empty markdown content for ${safeUrl}. Ensure the URL is publicly accessible.`
    );
  }

  const truncated = rawMarkdown.length > MAX_MARKDOWN_CHARS;
  const markdown = truncated
    ? `${rawMarkdown.slice(0, MAX_MARKDOWN_CHARS)}\n\n[Content truncated at ${MAX_MARKDOWN_CHARS} characters for audit context limits]`
    : rawMarkdown;

  return {
    url: safeUrl,
    title: doc.metadata?.title ?? null,
    markdown,
    characterCount: rawMarkdown.length,
    truncated,
    scrapedAt: new Date().toISOString(),
  };
}
