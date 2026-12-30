// Budget messages arrive several times a day, whatever was spent. At or over the budget, billing is disconnected
// from the project; under it, we only check that we would be allowed to, so a broken setup shows in the logs.
const TOKEN_URL =
  'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token';
const PERMISSION = 'resourcemanager.projects.deleteBillingAssignment';

function log(severity, message) {
  console.log(JSON.stringify({ severity, message }));
}

function parseBudget(data) {
  try {
    const budget = JSON.parse(Buffer.from(data ?? '', 'base64').toString('utf8'));
    const { costAmount, budgetAmount } = budget;
    if (!Number.isFinite(costAmount) || !Number.isFinite(budgetAmount) || budgetAmount <= 0) {
      return null;
    }
    return { name: budget.budgetDisplayName ?? '', costAmount, budgetAmount };
  } catch {
    return null;
  }
}

async function request(fetchFn, url, options) {
  const response = await fetchFn(url, { ...options, signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`${response.status} from ${url}: ${await response.text()}`);
  return response.json();
}

/** Returns 'invalid', 'armed', 'not-allowed' or 'disabled'. Throws when Google refuses, so the run shows as failed. */
async function handleBudgetMessage(data, { project, fetchFn = fetch }) {
  if (!project) throw new Error('SHUTOFF_PROJECT is not set');
  const budget = parseBudget(data);
  if (!budget) {
    log('ERROR', 'Ignored a message that is not a budget update');
    return 'invalid';
  }
  const spent = `${budget.name}: spent ${budget.costAmount} of ${budget.budgetAmount}`;

  const token = await request(fetchFn, TOKEN_URL, { headers: { 'Metadata-Flavor': 'Google' } });
  const headers = {
    Authorization: `Bearer ${token.access_token}`,
    'Content-Type': 'application/json',
  };

  if (budget.costAmount < budget.budgetAmount) {
    const { permissions = [] } = await request(
      fetchFn,
      `https://cloudresourcemanager.googleapis.com/v1/projects/${project}:testIamPermissions`,
      { method: 'POST', headers, body: JSON.stringify({ permissions: [PERMISSION] }) },
    );
    if (!permissions.includes(PERMISSION)) {
      log('ERROR', `NOT ALLOWED to turn billing off. ${spent}`);
      return 'not-allowed';
    }
    log('INFO', `Shutoff armed. ${spent}`);
    return 'armed';
  }

  await request(fetchFn, `https://cloudbilling.googleapis.com/v1/projects/${project}/billingInfo`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({ billingAccountName: '' }),
  });
  log('WARNING', `Billing turned OFF for ${project}. ${spent}`);
  return 'disabled';
}

module.exports = { handleBudgetMessage };
