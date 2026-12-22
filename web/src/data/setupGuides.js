export const roles = {
  ops: 'Revenue operations', executive: 'Executive / senior leader', manager: 'Frontline sales manager',
  seller: 'Seller', cs: 'Customer success', admin: 'Admin or developer',
};
export const goals = {
  benchmark: 'Benchmark reps', engagement: 'Check account engagement', alert: 'Send an email alert',
  trends: 'Compare activity trends', deals: 'Understand a deal or account',
  risk: 'Spot pipeline risk', connect: 'Connect an AI assistant',
  integrate: 'Build an integration', deliver: 'Send updates to my team',
};

function guide(id, type, title, description, tasks, audience, to = '/guides/' + id) {
  return { id, type, title, description, tasks: tasks.split(' '), audience: audience?.split(' '), to };
}

export const guides = [
  guide('benchmark', 'Reporting + API', 'Benchmark top reps', 'Use Backstory reporting to compare rep activity. Use the API for a custom breakdown by rep and week.', 'benchmark', 'executive ops manager admin', '/guides/insights?case=benchmark'),
  guide('engagement', 'Engagement dashboards', 'Check account engagement', 'Open an Engagement dashboard to see how customer activity has changed over time.', 'engagement', undefined, '/guides/insights?case=engagement'),
  guide('executive-engagement', 'MCP or API alerts', 'Monitor quiet accounts as an executive', 'Ask about a key account through MCP or set up an API alert for a drop in activity.', 'engagement', 'executive', '/guides/insights?case=engagement&role=executive'),
  guide('alert', 'API + MCP', 'Send an email alert', 'Use the API to detect a change, MCP to add deal context and an email workflow to send the alert.', 'alert deliver', undefined, '/guides/insights?case=alert'),
  guide('activities', 'API', 'Compare activity by team', 'Use the List activities endpoint to build a recurring report on meetings, calls and emails.', 'trends integrate', 'ops admin', '/api-docs/get-v0-public-activities'),
  guide('mcp', 'MCP', 'Connect your AI assistant', 'Connect Backstory, verify access and ask who joined a deal, what buyers discussed and what changed.', 'deals connect risk', undefined, '/mcp'),
  guide('insights', 'Glass', 'Review pipeline risk in Glass', 'Use a SalesAI signal to spot at-risk deals closing this quarter. Compare Glass with MCP and the API.', 'risk deals', 'manager executive seller cs ops', '/guides/insights?case=insights'),
  guide('api', 'API', 'Get started with the API', 'Find authentication steps, data models and endpoints for your reporting or integration project.', 'integrate trends', 'ops admin', '/api-docs'),
  guide('backstory-mcp', 'MCP', 'Backstory MCP setup guide', 'Review authentication, available tools and setup instructions for your AI client.', 'connect integrate deals', undefined),
  guide('opp-insights', 'Platform', 'Deploy Opportunity Insights', 'Set up tables and dashboards for opportunity reviews and plan your rollout.', 'risk integrate trends', 'manager ops admin'),
  guide('tokens', 'API', 'Generate an access token', 'Exchange API credentials for the bearer token your integration needs.', 'integrate trends', 'ops admin', '/api-docs/post-auth-v1-tokens'),
  guide('cross-tool-templates', 'Automation', 'Cross-tool workflow templates', 'Adapt a workflow for different CRM systems, automation tools and delivery channels.', 'integrate deliver', 'ops admin'),
  guide('slack-bot-setup', 'Delivery', 'Slack', 'Configure bot permissions and send updates to a channel or direct message.', 'deliver'),
  guide('teams-setup', 'Delivery', 'Microsoft Teams', 'Deliver updates to the Teams channels your team uses.', 'deliver'),
  guide('google-chat-setup', 'Delivery', 'Google Chat', 'Set up notifications in a Google Chat space.', 'deliver'),
  guide('email-setup', 'Delivery', 'Email', 'Configure email delivery for scheduled reports and briefs.', 'deliver'),
];

export function matchesType(g, type) {
  if (g.id === 'executive-engagement' && ['API', 'MCP'].includes(type)) return true;
  return !type || type === g.type || g.type.split(' + ').includes(type);
}

export function filterGuides({ role, goal, type }) {
  const preferred = { benchmark: 'benchmark', engagement: role === 'executive' ? 'executive-engagement' : 'engagement', alert: 'alert', trends: 'activities', deals: 'mcp', risk: 'insights', connect: 'mcp', integrate: 'api' }[goal]
    || (!goal && { manager: 'insights', executive: 'mcp', ops: 'activities', admin: 'api' }[role]);
  return guides.filter(g => matchesType(g, type)
    && !(role === 'executive' && g.id === 'engagement' && !type)
    && (!role || !g.audience || g.audience.includes(role))
    && (!goal || g.tasks.includes(goal)))
    .sort((a, b) => Number(b.id === preferred) - Number(a.id === preferred));
}

export function readRole(params) {
  const role = params.get('role');
  return Object.hasOwn(roles, role) ? role : '';
}

export function withRole(path, role) {
  if (!role || !Object.hasOwn(roles, role)) return path;
  const [base, search] = path.split('?');
  const params = new URLSearchParams(search);
  if (!params.has('role')) params.set('role', role);
  return base + '?' + params;
}
