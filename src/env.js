const fs = require('fs');
const path = require('path');

const managedEnvKeys = new Set();
let lastLoadedMtimeMs = -1;

function parseEnvContent(raw) {
  const entries = [];
  for (const line of String(raw || '').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    entries.push([key, value]);
  }
  return entries;
}

/**
 * Loads key=value pairs from a .env file into process.env without
 * overriding variables already defined in the outer environment.
 * @param {string} envPath
 */
function loadEnv(envPath = path.join(process.cwd(), '.env')) {
  if (!fs.existsSync(envPath)) return false;
  const stat = fs.statSync(envPath);
  lastLoadedMtimeMs = stat.mtimeMs;
  const raw = fs.readFileSync(envPath, 'utf8');
  for (const [key, value] of parseEnvContent(raw)) {
    if (process.env[key] === undefined || managedEnvKeys.has(key)) {
      process.env[key] = value;
      managedEnvKeys.add(key);
    }
  }
  return true;
}

/**
 * Reloads .env-managed keys automatically if the .env file was edited on disk.
 * Never overwrites variables inherited from the host process environment.
 * @param {string} envPath
 */
function reloadEnvIfChanged(envPath = path.join(process.cwd(), '.env')) {
  try {
    if (!fs.existsSync(envPath)) return false;
    const stat = fs.statSync(envPath);
    if (stat.mtimeMs === lastLoadedMtimeMs) return false;
    const raw = fs.readFileSync(envPath, 'utf8');
    const seen = new Set();
    for (const [key, value] of parseEnvContent(raw)) {
      seen.add(key);
      if (process.env[key] === undefined || managedEnvKeys.has(key)) {
        process.env[key] = value;
        managedEnvKeys.add(key);
      }
    }
    for (const key of Array.from(managedEnvKeys)) {
      if (!seen.has(key)) {
        delete process.env[key];
        managedEnvKeys.delete(key);
      }
    }
    lastLoadedMtimeMs = stat.mtimeMs;
    return true;
  } catch (_) {
    return false;
  }
}

module.exports = { loadEnv, reloadEnvIfChanged };
