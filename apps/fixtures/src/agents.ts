/** The logins that are a coding agent's or a bot's rather than a person's. */
const AGENTS: ReadonlySet<string> = new Set(["bot-one", "ci", "claude-agent"]);

export const isAgent = (login: string): boolean => AGENTS.has(login);
