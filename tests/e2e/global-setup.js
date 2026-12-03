const { execFileSync } = require('node:child_process');
const { existsSync } = require('node:fs');
const path = require('node:path');

/**
 * Foundry serves the system from `$FOUNDRY_DATA_DIR/Data/systems/sla-industries`, a copy of `dist/`
 * made by `scripts/cloud-foundry.sh prepare|sync` — not the working tree. Without a re-sync, specs
 * silently run against whatever was built at session start, so source edits look like "no effect".
 *
 * Runs only in a cloud session (CLAUDE_CODE_REMOTE) outside CI, where Foundry is local and
 * installed by that script. Opt out with SLA_SKIP_FOUNDRY_SYNC=1.
 */
module.exports = async function globalSetup() {
    if (process.env.CI || process.env.SLA_SKIP_FOUNDRY_SYNC) return;
    if (process.env.CLAUDE_CODE_REMOTE !== 'true') return;
    const dataDir = process.env.FOUNDRY_DATA_DIR || '/root/foundry-data';
    if (!existsSync(path.join(dataDir, 'Data', 'systems', 'sla-industries'))) return;
    const root = path.resolve(__dirname, '..', '..');
    console.log('Syncing working tree into Foundry data (set SLA_SKIP_FOUNDRY_SYNC=1 to skip)...');
    execFileSync('bash', [path.join(root, 'scripts', 'cloud-foundry.sh'), 'sync'], {
        stdio: 'inherit',
        env: { ...process.env, FOUNDRY_DATA_DIR: dataDir }
    });
};
