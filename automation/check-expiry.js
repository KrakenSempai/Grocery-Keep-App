#!/usr/bin/env node
/**
 * FreshKeep — Daily 10:00 AM IST Expiry Notification Scheduler
 *
 * Supports two data sources:
 *   1. Supabase Cloud (recommended for GitHub Actions / phone+laptop sync):
 *      SUPABASE_URL=https://xxx.supabase.co SUPABASE_KEY=your-key NTFY_TOPIC=your-topic node automation/check-expiry.js
 *   2. Local JSON export:
 *      NTFY_TOPIC=your-topic node automation/check-expiry.js ./groceries.json
 *
 * Implements the exact 1/4 shelf-life repeating reminder rule:
 *   - Item expiring in 4 days  -> notifies every 1 day  at 10:00 AM IST
 *   - Item expiring in 16 days -> notifies every 4 days at 10:00 AM IST
 *
 * Cron schedule for 10:00 AM IST (04:30 UTC):
 *   30 4 * * *
 */

'use strict';

const fs = require('fs');
const path = require('path');

const IST_TZ = 'Asia/Kolkata';

function getTodayIST() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());
}

function parseUTC(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function addDays(dateStr, days) {
  const d = parseUTC(dateStr);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function diffDays(startStr, endStr) {
  return Math.round((parseUTC(endStr).getTime() - parseUTC(startStr).getTime()) / 86400000);
}

function computeReminderDates(item) {
  const start = item.startDate || item.addedDate;
  const expiry = item.expiryDate;
  const totalDays = Math.max(1, diffDays(start, expiry));
  const intervalDays = Math.max(1, Math.round(totalDays / 4));

  const dates = [];
  for (let offset = intervalDays; offset <= totalDays; offset += intervalDays) {
    dates.push(addDays(start, offset));
  }
  if (!dates.length || dates[dates.length - 1] !== expiry) {
    dates.push(expiry);
  }
  return { totalDays, intervalDays, dates };
}

async function fetchItemsFromSupabase(url, key) {
  const baseUrl = url.trim().replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '');
  const endpoint = `${baseUrl}/rest/v1/groceries?select=*&reminder_enabled=eq.true&disposition=eq.active`;
  const res = await fetch(endpoint, {
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      Accept: 'application/json'
    }
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Supabase REST error HTTP ${res.status}: ${body}`);
  }
  const rows = await res.json();
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    addedDate: r.added_date,
    startDate: r.start_date || r.added_date,
    expiryDate: r.expiry_date,
    reminderEnabled: r.reminder_enabled !== false
  }));
}

async function sendNtfy(topic, title, message) {
  const res = await fetch(`https://ntfy.sh/${encodeURIComponent(topic)}`, {
    method: 'POST',
    headers: {
      Title: title,
      Priority: 'default',
      Tags: 'leafy_green,alarm_clock'
    },
    body: message
  });
  if (!res.ok) {
    throw new Error(`ntfy returned HTTP ${res.status}`);
  }
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const fileArg = args.find((a) => !a.startsWith('--'));
  const supabaseUrl = (process.env.SUPABASE_URL || '').trim();
  const supabaseKey = (process.env.SUPABASE_KEY || process.env.SUPABASE_ANON_KEY || '').trim();
  const topic = (process.env.NTFY_TOPIC || '').trim();

  let items;
  if (supabaseUrl && supabaseKey && !fileArg) {
    console.log('[FreshKeep] Loading live items from Supabase...');
    items = await fetchItemsFromSupabase(supabaseUrl, supabaseKey);
  } else {
    const targetFile = fileArg || path.join(__dirname, '..', 'groceries.json');
    if (!fs.existsSync(targetFile)) {
      console.error(`File not found: ${targetFile}`);
      console.error('Either set SUPABASE_URL + SUPABASE_KEY env vars or pass a groceries.json path.');
      process.exit(1);
    }
    items = JSON.parse(fs.readFileSync(targetFile, 'utf8'));
  }

  const today = getTodayIST();
  console.log(`[FreshKeep] Checking ${items.length} item(s) for ${today} (10:00 AM IST)...`);

  const due = [];
  for (const item of items) {
    if (item.reminderEnabled === false) continue;
    const { totalDays, intervalDays, dates } = computeReminderDates(item);
    const daysLeft = diffDays(today, item.expiryDate);
    if (daysLeft < 0) continue;

    if (dates.includes(today)) {
      due.push({
        name: item.name,
        expiryDate: item.expiryDate,
        daysLeft,
        totalDays,
        intervalDays
      });
    }
  }

  if (due.length === 0) {
    console.log('[FreshKeep] No alerts scheduled for today.');
    return;
  }

  for (const entry of due) {
    const when = entry.daysLeft === 0 ? 'today!' : `in ${entry.daysLeft} day(s)`;
    const msg = `${entry.name} expires ${when} (${entry.expiryDate}). Rule: every ${entry.intervalDays}d (${entry.totalDays}d ÷ 4) at 10:00 AM IST.`;
    console.log(` -> ${msg}`);

    if (!dryRun && topic) {
      await sendNtfy(topic, `FreshKeep: ${entry.name}`, msg);
      console.log(`    Sent push notification to ntfy.sh/${topic}`);
    }
  }

  if (!dryRun && !topic) {
    console.log('\nTip: set NTFY_TOPIC=your-topic-name to receive push notifications on your phone at 10:00 AM IST.');
  }
}

main().catch((err) => {
  console.error('[FreshKeep] Error:', err);
  process.exit(1);
});
