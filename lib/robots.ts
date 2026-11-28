export type RobotRule = {
  type: "allow" | "disallow";
  pattern: string;
};

export type RobotsRules = {
  sitemaps: string[];
  allows(url: URL): boolean;
};

function patternToRegExp(pattern: string): RegExp {
  let source = "";
  for (let index = 0; index < pattern.length; index += 1) {
    const char = pattern[index];
    if (char === "*") {
      source += ".*";
      continue;
    }
    if (char === "$" && index === pattern.length - 1) {
      source += "$";
      continue;
    }
    source += char.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${source}`);
}

function agentMatches(groupAgent: string, userAgent: string): boolean {
  if (groupAgent === "*") return false;
  return userAgent.toLowerCase().startsWith(groupAgent);
}

export function allowAllRobots(sitemaps: string[] = []): RobotsRules {
  return {
    sitemaps,
    allows: () => true,
  };
}

export function parseRobots(text: string, userAgent: string): RobotsRules {
  const groups: { agents: string[]; rules: RobotRule[] }[] = [];
  const sitemaps: string[] = [];
  let current: { agents: string[]; rules: RobotRule[] } | null = null;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    if (!line) {
      current = null;
      continue;
    }
    const separator = line.indexOf(":");
    if (separator === -1) continue;
    const field = line.slice(0, separator).trim().toLowerCase();
    const value = line.slice(separator + 1).trim();

    if (field === "sitemap" && value) {
      sitemaps.push(value);
      continue;
    }
    if (field === "user-agent") {
      if (!current || current.rules.length > 0) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      continue;
    }
    if ((field === "allow" || field === "disallow") && current) {
      current.rules.push({ type: field, pattern: value });
    }
  }

  const specific = groups.filter((group) =>
    group.agents.some((agent) => agentMatches(agent, userAgent)),
  );
  const fallback = groups.filter((group) => group.agents.includes("*"));
  const chosen = specific.length > 0 ? specific : fallback;
  const rules = chosen.flatMap((group) => group.rules);

  return {
    sitemaps,
    allows(url: URL) {
      const path = `${url.pathname}${url.search}` || "/";
      let bestLength = -1;
      let allowed = true;
      for (const rule of rules) {
        if (!rule.pattern) continue;
        if (!patternToRegExp(rule.pattern).test(path)) continue;
        const length = rule.pattern.length;
        if (length > bestLength || (length === bestLength && rule.type === "allow")) {
          bestLength = length;
          allowed = rule.type === "allow";
        }
      }
      return allowed;
    },
  };
}
