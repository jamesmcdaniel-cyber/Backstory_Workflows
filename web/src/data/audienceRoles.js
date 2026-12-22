export const AUDIENCE_ROLES = [
  { id: 'sales', label: 'Sales', description: 'Deal impact and next actions' },
  { id: 'csm', label: 'CSM', description: 'Customer health and outcomes' },
  { id: 'marketing', label: 'Marketing', description: 'Campaigns, audiences, and handoffs' },
  { id: 'it', label: 'IT', description: 'Systems, security, and implementation' },
  { id: 'ops', label: 'RevOps', description: 'Activity trends and reporting' },
  { id: 'executive', label: 'Senior leader', description: 'Key deals and buyer conversations' },
  { id: 'manager', label: 'Manager', description: 'Frontline pipeline risk and coaching' },
];

export const isAudienceRole = value => AUDIENCE_ROLES.some(role => role.id === value);
