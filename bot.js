const fs = require("fs");
const http = require("http");
const https = require("https");
const dns = require("dns");
const path = require("path");
require("dotenv").config();
const {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelSelectMenuBuilder,
  ChannelType,
  Client,
  Colors,
  EmbedBuilder,
  GatewayIntentBits,
  ContainerBuilder,
  MessageFlags,
  ModalBuilder,
  Partials,
  PermissionFlagsBits,
  REST,
  Routes,
  SectionBuilder,
  SeparatorBuilder,
  SlashCommandBuilder,
  TextDisplayBuilder,
  TextInputBuilder,
  TextInputStyle,
  ThumbnailBuilder,
  StringSelectMenuBuilder,
  MediaGalleryBuilder,
  MediaGalleryItemBuilder,
} = require("discord.js");

if (typeof dns.setDefaultResultOrder === "function") {
  dns.setDefaultResultOrder("ipv4first");
}

function normalizeBotToken(value) {
  return String(value || "")
    .trim()
    .replace(/^Bot\s+/i, "")
    .replace(/^['"]|['"]$/g, "");
}

const TOKEN = normalizeBotToken(process.env.DISCORD_TOKEN || process.env.DISCORD_BOT_TOKEN || process.env.TOKEN || "PASTE_NEW_DISCORD_BOT_TOKEN_HERE");
const PROFILE_SYNC_AUTH = String(process.env.PROFILE_SYNC_SECRET || TOKEN).trim();
const CLIENT_ID = process.env.DISCORD_CLIENT_ID || process.env.CLIENT_ID || "1529195963787251784";
const DEV_GUILD_ID = process.env.DEV_GUILD_ID || "";
const STATS_SECRET = process.env.STATS_SECRET || "";
const DASHBOARD_URL = process.env.DASHBOARD_URL || "https://beacon-bot.site";
const BADGES_URL = process.env.BADGES_URL || "https://badges.beacon-bot.site/";
const BADGE_GRANT_ENDPOINT = process.env.BADGE_GRANT_ENDPOINT || "https://beacon-bot.site/api/badges/grant";
const BOOSTER_GUILD_ID = "1542826914652233779";
const BOOSTER_ROLE_ID = "1546531489192218644";
const STATS_SYNC_ENDPOINT = process.env.STATS_SYNC_ENDPOINT || process.env.SYNC_ENDPOINT || "https://beacon-bot.site/api/discord-stats";
const STATS_SYNC_INTERVAL_MS = Number(process.env.STATS_SYNC_INTERVAL_MS || process.env.SYNC_INTERVAL_MS || 5_000);
const STATUS_CHANNEL_ID = "1543574239389417604";
const STARTUP_STATUS_CHANNEL_ID = "1545090628893806622";
const STATUS_PAGE_URL = "https://status.beacon-bot.site/";
const TICKET_CONFIG_SYNC_ENDPOINT = process.env.TICKET_CONFIG_SYNC_ENDPOINT || "https://beacon-bot.site/api/ticket-config";
const TICKET_CONFIG_SYNC_INTERVAL_MS = Number(process.env.TICKET_CONFIG_SYNC_INTERVAL_MS || 15_000);
const BOT_STATUS = process.env.BOT_STATUS || "Community health";
const BOT_STATUS_TYPE = Number(process.env.BOT_STATUS_TYPE || 3); // 0 = Playing, 2 = Listening, 3 = Watching, 5 = Competing
const PROFILE_SYNC_SECRET = String(process.env.PROFILE_SYNC_SECRET || "").trim();
const PROFILE_SYNC_PORT = Number(process.env.PORT || 3000);
const STATS_AUTH_TOKEN = STATS_SECRET || process.env.DISCORD_BOT_TOKEN || TOKEN;
const BADGE_CATALOG = {
  "beacon-member": { name: "Beacon Member", description: "You connected your Discord account to Beacon." },
  pioneer: { name: "Pioneer", description: "You were here during Beacon's early days." },
  "beacon-developer": { name: "Beacon Developer", description: "You helped build Beacon." },
  verified: { name: "Verified", description: "Beacon recognizes you as a trusted creator or partner." },
  donator: { name: "Donator", description: "You supported Beacon directly." },
  prestige: { name: "Prestige", description: "You unlocked Beacon Prestige." },
  staff: { name: "Staff", description: "You are part of the Beacon team." },
  helper: { name: "Helper", description: "Your help made a real difference to the community." },
  "bug-hunter": { name: "Bug Hunter", description: "You reported a confirmed Beacon bug." },
  "golden-bug-hunter": { name: "Golden Bug Hunter", description: "You found multiple confirmed Beacon bugs and helped improve Beacon." },
  "server-booster": { name: "Server Booster", description: "You boosted the official Beacon server." },
  witness: { name: "Witness", description: "You were present for a special Beacon moment." },
  "the-beacon": { name: "The Beacon", description: "You helped Beacon stand out." },
  "beacons-princess": { name: "Beacon's Princess", description: "A rare Beacon badge was unlocked." },
  "found-the-light": { name: "Found the Light", description: "You found a hidden Beacon interaction." },
  "not-found": { name: "404", description: "You found something that should not be there." },
  "night-owl": { name: "Night Owl", description: "You kept building while everyone else was asleep." },
  "command-relic": { name: "Command Relic", description: "Your long-term command pattern unlocked this relic." },
  "prismatic-key": { name: "Prismatic Key", description: "Different Beacon systems lined up for you." },
  "lucky-signal": { name: "Lucky Signal", description: "A very rare Beacon drop found you." },
};
const BOT_STARTED_AT = new Date().toISOString();
const BOT_SESSION_ID = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const DATA_FILE = path.join(__dirname, "beacon-data.json");
const LOGO_FILE = path.join(__dirname, "beacon-logo.png");
const LOGO_ATTACHMENT_NAME = "beacon-logo.png";
const BRAND_THUMBNAIL_URL = `attachment://${LOGO_ATTACHMENT_NAME}`;
const BRAND_COLOR = 0xff9c1b;
const HONEYPOT_COLOR = 0xb238ff;
const XP_COOLDOWN_MS = 60_000;
const XP_MIN_PER_MESSAGE = 15;
const XP_MAX_PER_MESSAGE = 25;
const PRESTIGE_LEVEL_REQUIREMENT = 25;
const HONEYPOT_DESCRIPTION = "This channel is used to catch spam bots. Any messages sent here will result in a ban.";
const xpCooldowns = new Map();
const honeypotSetupDrafts = new Map();
const pendingModerationActions = new Map();
const stickyRefreshLocks = new Map();

if (!TOKEN || TOKEN.startsWith("PASTE_")) {
  console.error("Missing Discord bot token. Set DISCORD_TOKEN in your .env file or in your hosting environment.");
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMessageReactions,
  ],
  partials: [Partials.Channel, Partials.Message, Partials.Reaction, Partials.User],
});

const defaultGuildData = () => ({
  settings: {
    welcomeChannelId: null,
    welcomeTitle: "Welcome to {server}",
    welcomeMessage: "Hey {user}, glad you're here. Start with onboarding, pick your interests, and say hello.",
    welcomeThumbnail: null,
    welcomeButtonLabel: "Start here",
    welcomeButtonUrl: null,
    welcomeButton2Label: null,
    welcomeButton2Url: null,
    logChannelId: null,
    logChannelEnabled: false,
    memberRoleId: null,
    onboardingChannelId: null,
    dmWelcomeEnabled: false,
    dmWelcomeMessage: "Hey {user}, welcome to {server}. Glad you're here. Start by checking the onboarding channel and picking your roles.",
    ticketCategoryId: null,
    ticketSupportRoleId: null,
    ticketPanelTitle: "Need help?",
    ticketPanelMessage: "Open a private ticket and the team will pick it up as soon as possible.",
    ticketPanelRules: "Use tickets for support, reports, orders or private questions. Please do not open duplicate tickets.",
    ticketButtonLabel: "Open Ticket",
    ticketClaimButtonLabel: "Claim",
    ticketCloseButtonLabel: "Close",
    ticketWelcomeTitle: "Ticket opened",
    ticketWelcomeMessage: "Thanks {user}. Tell us what you need and include screenshots, order IDs or context if it helps.",
    ticketCloseMessage: "This ticket was closed by {user}.",
    ticketNameFormat: "ticket-{username}",
    ticketSubjectLabel: "What is this about?",
    ticketDetailsLabel: "Explain what you need",
    ticketDetailsPlaceholder: "Describe the issue, request, order ID, screenshots, links, or anything the team should know.",
    ticketMaxOpenPerUser: 1,
    ticketDmTranscript: true,
    ticketLogChannelId: null,
    ticketReviewChannelId: null,
    ticketArchiveCategoryId: null,
    ticketArchiveOnClose: false,
    ticketRatingEnabled: true,
    ticketPanelLayout: "buttons",
    ticketButtonCount: 1,
    ticketPanelOptions: [],
    ticketButtonOptions: [],
    honeypotChannelId: null,
    honeypotEnabled: false,
    honeypotAction: "ban",
    honeypotBanEnabled: true,
    honeypotDeleteMessage: true,
    honeypotBanCount: 0,
    honeypotMessageId: null,
    dmModerationNotifications: true,
    automodEnabled: false,
    automodChannels: [],
    automodAction: "delete",
    automodDuration: 600,
    automodSpam: true,
    automodLinks: true,
    automodImages: false,
    automodMentions: true,
    automodWarningTimeout: 10,
    accentColor: "#32d6a0",
  },
  stats: {
    messagesToday: 0,
    messagesWeek: 0,
    joinsWeek: 0,
    leavesWeek: 0,
    lastResetDay: todayKey(),
    channelActivity: {},
    userActivity: {},
  },
  members: {},
  events: [],
  rolePanels: {},
  tickets: {},
  botLogs: [],
  polls: {},
});

let db = loadData();

function loadData() {
  if (!fs.existsSync(DATA_FILE)) return { guilds: {} };
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
  } catch {
    return { guilds: {} };
  }
}

function saveData() {
  fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2), "utf8");
}

function normalizeInteractionPayload(payload) {
  if (!payload?.ephemeral) return payload;
  const { ephemeral, flags, ...rest } = payload;
  return { ...rest, flags: flags || MessageFlags.Ephemeral };
}

function withBrandFiles(payload) {
  const responsePayload = normalizeInteractionPayload(payload);
  if (!fs.existsSync(LOGO_FILE)) return responsePayload;
  const files = responsePayload.files ? [...responsePayload.files] : [];
  files.push(new AttachmentBuilder(LOGO_FILE, { name: LOGO_ATTACHMENT_NAME }));
  return { ...responsePayload, files };
}

async function getFetch() {
  if (typeof globalThis.fetch === "function") return globalThis.fetch.bind(globalThis);
  const nodeFetch = await import("node-fetch");
  return nodeFetch.default;
}

function badgeAssetUrl(badgeId) {
  const assetId = badgeId;
  return `${BADGES_URL.replace(/\/$/, "")}/assets/badges/${assetId}.png?v=2`;
}

async function grantBadge(userId, badgeId, source, reason) {
  if (!/^\d{17,22}$/.test(String(userId)) || !BADGE_CATALOG[badgeId]) return false;
  if (!STATS_AUTH_TOKEN || STATS_AUTH_TOKEN.startsWith("PASTE_")) return false;
  try {
    const fetchImpl = await getFetch();
    const response = await fetchImpl(BADGE_GRANT_ENDPOINT, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        Authorization: `Bearer ${STATS_AUTH_TOKEN}`,
        "X-Stats-Secret": STATS_AUTH_TOKEN,
      },
      body: JSON.stringify({ userId: String(userId), badgeId, source, reason, notify: false }),
    });
    if (!response.ok) return false;
    const payload = await response.json().catch(() => null);
    return Boolean(payload?.awarded);
  } catch (error) {
    console.error(`[badge-grant] ${error?.message || String(error)}`);
    return false;
  }
}

function badgeAwardContainer(badgeId, reason) {
  const badge = BADGE_CATALOG[badgeId] || { name: badgeId, description: "A new Beacon badge was unlocked." };
  return new ContainerBuilder()
    .setAccentColor(BRAND_COLOR)
    .addSectionComponents(
      new SectionBuilder()
        .addTextDisplayComponents(
          new TextDisplayBuilder().setContent(`## Badge unlocked\n### ${badge.name}\n${badge.description}\n\n*${reason || "You earned this badge through Beacon."}*`)
        )
        .setThumbnailAccessory(new ThumbnailBuilder().setURL(badgeAssetUrl(badgeId)).setDescription(badge.name))
    )
    .addSeparatorComponents(new SeparatorBuilder().setDivider(true))
    .addActionRowComponents(new ActionRowBuilder().addComponents(
      new ButtonBuilder().setLabel("View dashboard").setStyle(ButtonStyle.Link).setURL(`${DASHBOARD_URL}/dashboard`),
      new ButtonBuilder().setLabel("View all badges").setStyle(ButtonStyle.Link).setURL(BADGES_URL)
    ))
    .addTextDisplayComponents(new TextDisplayBuilder().setContent("-# Good looking badge. Beacon noticed you."));
}

async function notifyBadgeAward(user, badgeId, reason) {
  try {
    await user.send({ components: [badgeAwardContainer(badgeId, reason)], flags: MessageFlags.IsComponentsV2 });
    return true;
  } catch (error) {
    console.warn(`[badge-dm] Could not DM ${user?.id || "user"}: ${error?.message || String(error)}`);
    return false;
  }
}

async function awardBadge(user, badgeId, source, reason) {
  const awarded = await grantBadge(user.id, badgeId, source, reason);
  if (awarded) await notifyBadgeAward(user, badgeId, reason);
  return awarded;
}

function buildStatsPayload() {
  const totalUsers = client.guilds.cache.reduce((sum, guild) => {
    return sum + (guild.memberCount || guild.members.cache.size || 0);
  }, 0);
  const servers = client.guilds.cache
    .map((guild) => ({
      id: guild.id,
      name: guild.name,
      members: guild.memberCount || guild.members.cache.size || 0,
      bots: guild.members.cache.filter((member) => member.user.bot).size,
      channels: guild.channels.cache.size,
      roles: guild.roles.cache.size,
      categories: guild.channels.cache.filter((channel) => channel.type === ChannelType.GuildCategory).size,
      shardId: guild.shardId ?? 0,
      iconUrl: guild.iconURL({ extension: "png", size: 64 }) || null,
      botLogs: guildData(guild.id).botLogs || [],
    }))
    .sort((left, right) => right.members - left.members);

  return {
    guilds: client.guilds.cache.size,
    users: totalUsers,
    commands: commands.length,
    ping: Math.round(client.ws.ping),
    uptime: Math.floor(process.uptime()),
    status: "online",
    startedAt: BOT_STARTED_AT,
    sessionId: BOT_SESSION_ID,
    servers,
  };
}

let warnedMissingStatsAuth = false;
let statsSyncInterval = null;
let lastStatsSyncLogAt = 0;
let lastStatsSyncErrorLogAt = 0;
let warnedStatsFetchFallback = false;

function summarizeNetworkError(err) {
  const code = err?.code || err?.cause?.code;
  const message = err?.message || "unknown error";
  return code ? `${message} (${code})` : message;
}

function postJsonWithNode(urlString, payload, headers = {}) {
  return new Promise((resolve, reject) => {
    const target = new URL(urlString);
    const body = JSON.stringify(payload);
    const transport = target.protocol === "https:" ? https : http;
    const request = transport.request({
      protocol: target.protocol,
      hostname: target.hostname,
      port: target.port || (target.protocol === "https:" ? 443 : 80),
      path: `${target.pathname}${target.search}`,
      method: "POST",
      family: 4,
      timeout: 12_000,
      headers: {
        "Content-Type": "application/json",
        "Content-Length": Buffer.byteLength(body),
        ...headers,
      },
    }, (response) => {
      let text = "";
      response.setEncoding("utf8");
      response.on("data", (chunk) => {
        text += chunk;
        if (text.length > 4096) text = text.slice(0, 4096);
      });
      response.on("end", () => {
        resolve({
          ok: response.statusCode >= 200 && response.statusCode < 300,
          status: response.statusCode || 0,
          statusText: response.statusMessage || "",
          text: async () => text,
        });
      });
    });

    request.on("timeout", () => request.destroy(new Error("Stats sync request timed out")));
    request.on("error", reject);
    request.write(body);
    request.end();
  });
}

async function postStatsPayload(payload) {
  const headers = {
    Authorization: `Bearer ${STATS_AUTH_TOKEN}`,
    "X-Stats-Secret": STATS_AUTH_TOKEN,
  };
  try {
    const fetchImpl = await getFetch();
    return await fetchImpl(STATS_SYNC_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...headers,
      },
      body: JSON.stringify(payload),
    });
  } catch (err) {
    if (!warnedStatsFetchFallback) {
      warnedStatsFetchFallback = true;
      console.warn(`[stats-sync] fetch failed (${summarizeNetworkError(err)}); retrying with node https.`);
    }
    return postJsonWithNode(STATS_SYNC_ENDPOINT, payload, headers);
  }
}

async function syncDiscordStats() {
  if (!STATS_AUTH_TOKEN || STATS_AUTH_TOKEN.startsWith("PASTE_")) {
    if (!warnedMissingStatsAuth) {
      console.warn("[stats-sync] No stats authentication token is available. Discord stats sync is disabled.");
      warnedMissingStatsAuth = true;
    }
    return;
  }

  try {
    const response = await postStatsPayload(buildStatsPayload());

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      throw new Error(`HTTP ${response.status} ${response.statusText}${text ? ` - ${text.slice(0, 200)}` : ""}`);
    }

    await response.json().catch(() => null);

    const now = Date.now();
    if (!lastStatsSyncLogAt || now - lastStatsSyncLogAt > 5 * 60_000) {
      lastStatsSyncLogAt = now;
      lastStatsSyncErrorLogAt = 0;
      console.log(`[stats-sync] Synced ${client.guilds.cache.size} server(s) to ${STATS_SYNC_ENDPOINT}`);
    }
  } catch (err) {
    const now = Date.now();
    if (!lastStatsSyncErrorLogAt || now - lastStatsSyncErrorLogAt > 60_000) {
      lastStatsSyncErrorLogAt = now;
      console.error(`[stats-sync] Failed to sync Discord stats: ${summarizeNetworkError(err)}`);
    }
  }
}

function startStatsSync() {
  const authSource = STATS_SECRET ? "STATS_SECRET" : process.env.DISCORD_BOT_TOKEN ? "DISCORD_BOT_TOKEN" : "DISCORD_TOKEN/TOKEN";
  console.log(`[stats-sync] Enabled via ${authSource}; endpoint ${STATS_SYNC_ENDPOINT}; interval ${STATS_SYNC_INTERVAL_MS}ms`);
  syncDiscordStats();
  [2_000, 10_000, 30_000].forEach((delay) => {
    const timeout = setTimeout(syncDiscordStats, delay);
    if (typeof timeout.unref === "function") timeout.unref();
  });

  if (statsSyncInterval) clearInterval(statsSyncInterval);
  statsSyncInterval = setInterval(syncDiscordStats, STATS_SYNC_INTERVAL_MS);
  if (typeof statsSyncInterval.unref === "function") statsSyncInterval.unref();
}

function guildData(guildId) {
  if (!db.guilds[guildId]) db.guilds[guildId] = defaultGuildData();
  const defaults = defaultGuildData();
  db.guilds[guildId].settings = { ...defaults.settings, ...db.guilds[guildId].settings };
  db.guilds[guildId].stats = { ...defaults.stats, ...db.guilds[guildId].stats };
  db.guilds[guildId].members = db.guilds[guildId].members || {};
  db.guilds[guildId].events = db.guilds[guildId].events || [];
  db.guilds[guildId].rolePanels = db.guilds[guildId].rolePanels || {};
  db.guilds[guildId].tickets = db.guilds[guildId].tickets || {};
  db.guilds[guildId].botLogs = Array.isArray(db.guilds[guildId].botLogs) ? db.guilds[guildId].botLogs : [];
  db.guilds[guildId].polls = db.guilds[guildId].polls || {};
  db.guilds[guildId].stickies = db.guilds[guildId].stickies || {};
  db.guilds[guildId].automodRecent = db.guilds[guildId].automodRecent || {};
  db.guilds[guildId].giveaways = db.guilds[guildId].giveaways || {};
  db.guilds[guildId].warnings = db.guilds[guildId].warnings || {};
  for (const key of ["tempbans", "reminders", "afk", "suggestions", "starboardPosts"]) db.guilds[guildId][key] = db.guilds[guildId][key] || {};
  return db.guilds[guildId];
}

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function resetDailyIfNeeded(data) {
  const key = todayKey();
  if (data.stats.lastResetDay !== key) {
    data.stats.messagesToday = 0;
    data.stats.lastResetDay = key;
  }
}

function brandEmbed(title, description) {
  return new EmbedBuilder()
    .setColor(BRAND_COLOR)
    .setAuthor({ name: "Beacon", iconURL: BRAND_THUMBNAIL_URL })
    .setTitle(title)
    .setDescription(description)
    .setThumbnail(BRAND_THUMBNAIL_URL)
    .setFooter({ text: "Beacon · Community OS" })
    .setTimestamp();
}

function errorEmbed(message) {
  return new EmbedBuilder()
    .setColor(Colors.Red)
    .setAuthor({ name: "Beacon", iconURL: BRAND_THUMBNAIL_URL })
    .setTitle("Action blocked")
    .setDescription(message)
    .setFooter({ text: "Beacon · Community OS" });
}

function successEmbed(title, description) {
  return new EmbedBuilder()
    .setColor(BRAND_COLOR)
    .setAuthor({ name: "Beacon", iconURL: BRAND_THUMBNAIL_URL })
    .setTitle(title)
    .setDescription(description)
    .setFooter({ text: "Beacon · Community OS" });
}

function beaconUi() {
  return { brandEmbed, errorEmbed, successEmbed, withBrandFiles, saveData };
}

function percent(value) {
  return `${Math.max(0, Math.min(100, Math.round(value)))}%`;
}

function progressBar(value, size = 12) {
  const filled = Math.round((Math.max(0, Math.min(100, value)) / 100) * size);
  return "`" + "#".repeat(filled) + "-".repeat(size - filled) + "`";
}

function randomXpAmount() {
  return Math.floor(Math.random() * (XP_MAX_PER_MESSAGE - XP_MIN_PER_MESSAGE + 1)) + XP_MIN_PER_MESSAGE;
}

function xpForNextLevel(level, prestige = 0) {
  return 100 + Math.max(1, level) * 50 + Math.max(0, prestige) * 25;
}

function prestigeTitle(prestige) {
  if (prestige >= 10) return "Beacon Legend";
  if (prestige >= 7) return "Beacon Mythic";
  if (prestige >= 5) return "Beacon Elite";
  if (prestige >= 3) return "Beacon Veteran";
  if (prestige >= 1) return "Beacon Prestige";
  return "Beacon Member";
}

function ensureMemberProfile(data, userId) {
  if (!data.members[userId]) {
    data.members[userId] = {
      joinedAt: null,
      messages: 0,
      warnings: 0,
      notes: [],
      xp: 0,
      totalXp: 0,
      level: 1,
      prestige: 0,
    };
  }

  const profile = data.members[userId];
  profile.messages = profile.messages || 0;
  profile.warnings = profile.warnings || 0;
  profile.notes = profile.notes || [];
  profile.xp = profile.xp || 0;
  profile.totalXp = profile.totalXp || 0;
  profile.level = profile.level || 1;
  profile.prestige = profile.prestige || 0;
  return profile;
}

function rankMembers(data) {
  return Object.entries(data.members || {})
    .map(([userId, profile]) => ({
      userId,
      level: profile.level || 1,
      prestige: profile.prestige || 0,
      xp: profile.xp || 0,
      totalXp: profile.totalXp || 0,
      messages: profile.messages || 0,
    }))
    .sort((a, b) =>
      b.prestige - a.prestige ||
      b.level - a.level ||
      b.xp - a.xp ||
      b.totalXp - a.totalXp ||
      b.messages - a.messages
    );
}

function rankPosition(data, userId) {
  const index = rankMembers(data).findIndex((item) => item.userId === userId);
  return index === -1 ? null : index + 1;
}

function scoreLabel(value) {
  if (value >= 85) return "Excellent";
  if (value >= 70) return "Healthy";
  if (value >= 50) return "Needs work";
  return "At risk";
}

function calculateHealth(guild, data) {
  resetDailyIfNeeded(data);

  const memberCount = guild.memberCount || 0;
  const messages = data.stats.messagesWeek || 0;
  const joins = data.stats.joinsWeek || 0;
  const leaves = data.stats.leavesWeek || 0;
  const activeChannels = Object.values(data.stats.channelActivity).filter((x) => x.week > 0).length;
  const totalTextChannels = guild.channels.cache.filter((c) => c.type === ChannelType.GuildText).size || 1;

  const activityScore = Math.min(100, (messages / Math.max(20, memberCount * 3)) * 100);
  const retentionScore = joins === 0 ? 70 : Math.max(0, 100 - (leaves / Math.max(1, joins)) * 100);
  const channelScore = Math.min(100, (activeChannels / totalTextChannels) * 100);
  const setupScore =
    (data.settings.welcomeChannelId ? 25 : 0) +
    (data.settings.logChannelId ? 25 : 0) +
    (data.settings.memberRoleId ? 25 : 0) +
    (data.settings.onboardingChannelId ? 25 : 0);

  const overall = activityScore * 0.35 + retentionScore * 0.25 + channelScore * 0.2 + setupScore * 0.2;

  return {
    overall,
    activityScore,
    retentionScore,
    channelScore,
    setupScore,
    messages,
    joins,
    leaves,
    activeChannels,
    totalTextChannels,
  };
}

function topChannels(guild, data, limit = 5) {
  return Object.entries(data.stats.channelActivity)
    .map(([channelId, stats]) => ({
      channel: guild.channels.cache.get(channelId),
      week: stats.week || 0,
    }))
    .filter((item) => item.channel)
    .sort((a, b) => b.week - a.week)
    .slice(0, limit);
}

function topMembers(guild, data, limit = 5) {
  return Object.entries(data.stats.userActivity)
    .map(([userId, stats]) => ({
      userId,
      week: stats.week || 0,
    }))
    .sort((a, b) => b.week - a.week)
    .slice(0, limit);
}

function recommendationList(guild, data, health) {
  const items = [];

  if (!data.settings.welcomeChannelId) {
    items.push("Run `/setup` and add a welcome channel so new members land somewhere clear.");
  }
  if (!data.settings.onboardingChannelId) {
    items.push("Post `/onboarding` so new members know where to start.");
  }
  if (health.activityScore < 45) {
    items.push("Start a quick question or poll in your most active channel today.");
  }
  if (health.channelScore < 35) {
    items.push("Some channels look quiet. Archive dead channels or merge overlapping topics.");
  }
  if (health.retentionScore < 60) {
    items.push("New members are dropping too fast. Make the first welcome more direct and personal.");
  }
  if (items.length === 0) {
    items.push("The server looks steady. Schedule an event around your next activity peak.");
  }

  return items.slice(0, 5);
}

function renderTemplate(template, context) {
  return String(template || "")
    .replaceAll("{user}", `<@${context.user.id}>`)
    .replaceAll("{username}", context.user.username)
    .replaceAll("{server}", context.guild.name)
    .replaceAll("{memberCount}", `${context.guild.memberCount || 0}`);
}

function buildJoinDm(member, data) {
  const description = renderTemplate(data.settings.dmWelcomeMessage, {
    user: member.user,
    guild: member.guild,
  });

  const embed = brandEmbed(`Welcome to ${member.guild.name}`, description)
    .addFields(
      { name: "Start", value: data.settings.onboardingChannelId ? `Head to <#${data.settings.onboardingChannelId}> first.` : "Take a quick look through the main channels.", inline: true },
      { name: "Tip", value: "Pick your roles early so the server feels less noisy.", inline: true }
    );

  const buttons = [];

  if (data.settings.onboardingChannelId) {
    buttons.push(
      new ButtonBuilder()
        .setLabel("Open Onboarding")
        .setStyle(ButtonStyle.Link)
        .setURL(`https://discord.com/channels/${member.guild.id}/${data.settings.onboardingChannelId}`)
    );
  }

  buttons.push(
    new ButtonBuilder()
      .setLabel("Beacon Dashboard")
      .setStyle(ButtonStyle.Link)
      .setURL(DASHBOARD_URL)
  );

  return {
    embeds: [embed],
    components: [new ActionRowBuilder().addComponents(buttons.slice(0, 5))],
  };
}

async function sendJoinDm(member, data) {
  const payload = buildJoinDm(member, data);

  try {
    await member.send(withBrandFiles(payload));
    await log(member.guild, "Join DM sent", `Sent a welcome DM to ${member.user.tag}.`);
    return true;
  } catch {
    await log(member.guild, "Join DM blocked", `${member.user.tag} has DMs closed or blocked the bot.`);
    return false;
  }
}

/* Inlined command modules: kept in one deployable bot file. */

function cleanChannelName(value) {
  return String(value || "ticket")
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 90) || "ticket";
}

function shortText(value, fallback = "Not provided", maxLength = 1024) {
  const text = String(value || "").trim() || fallback;
  return text.length > maxLength ? `${text.slice(0, Math.max(0, maxLength - 3))}...` : text;
}

function ticketRenderTemplate(template, context) {
  return String(template || "")
    .replaceAll("{user}", `<@${context.user.id}>`)
    .replaceAll("{username}", context.user.username)
    .replaceAll("{server}", context.guild.name)
    .replaceAll("{memberCount}", `${context.guild.memberCount || 0}`);
}

function ticketForChannel(data, channelId) {
  return Object.values(data.tickets || {}).find((ticket) => ticket.channelId === channelId && ticket.status === "open");
}

function isTicketStaff(member, data) {
  return member.permissions.has(PermissionFlagsBits.ManageGuild) ||
    (data.settings.ticketSupportRoleId && member.roles.cache.has(data.settings.ticketSupportRoleId));
}

function ticketChannelName(member, data) {
  const count = Object.keys(data.tickets || {}).length + 1;
  return cleanChannelName(data.settings.ticketNameFormat
    .replaceAll("{username}", member.user.username)
    .replaceAll("{userId}", member.user.id)
    .replaceAll("{count}", String(count).padStart(3, "0")));
}

function memberLabel(guild, userId, fallback = "member") {
  const member = guild.members.cache.get(userId);
  return member?.displayName || member?.user?.username || fallback;
}

function supportTeamLabel(guild, data) {
  if (!data.settings.ticketSupportRoleId) return "staff";
  return guild.roles.cache.get(data.settings.ticketSupportRoleId)?.name || "staff";
}

let ticketConfigSyncInterval = null;
async function syncTicketConfigs() {
  if (!STATS_AUTH_TOKEN || STATS_AUTH_TOKEN.startsWith("PASTE_")) return;
  for (const guild of client.guilds.cache.values()) {
    try {
      const fetchImpl = await getFetch();
      const response = await fetchImpl(`${TICKET_CONFIG_SYNC_ENDPOINT}?guildId=${encodeURIComponent(guild.id)}`, {
        headers: { Authorization: `Bearer ${STATS_AUTH_TOKEN}`, "X-Stats-Secret": STATS_AUTH_TOKEN },
      });
      if (!response.ok) continue;
      const payload = await response.json().catch(() => null);
      const config = payload?.config;
      if (!config || typeof config !== "object") continue;
      const data = guildData(guild.id);
      const draft = config;
      if (typeof draft.message === "string") data.settings.ticketPanelMessage = draft.message.slice(0, 2000);
      if (draft.layout === "buttons" || draft.layout === "dropdown") data.settings.ticketPanelLayout = draft.layout;
      const count = Math.max(1, Math.min(5, Number(draft.buttonCount) || 1));
      data.settings.ticketButtonCount = count;
      if (draft.channels && typeof draft.channels === "object") {
        for (const [key, setting] of [["category", "ticketCategoryId"], ["log", "ticketLogChannelId"], ["review", "ticketReviewChannelId"], ["archive", "ticketArchiveCategoryId"]]) {
          if (typeof draft.channels[key] === "string") data.settings[setting] = draft.channels[key] || null;
        }
      }
      const options = Array.isArray(draft.options) ? draft.options : [];
      data.settings.ticketPanelOptions = Array.from({ length: 5 }, (_, index) => ({
        label: String(options.find((item) => item.kind === "optionLabel" && String(item.index) === String(index + 1))?.value || `Option ${index + 1}`).slice(0, 100),
        description: String(options.find((item) => item.kind === "optionDescription" && String(item.index) === String(index + 1))?.value || "Open a private ticket").slice(0, 100),
      }));
      data.settings.ticketButtonOptions = Array.from({ length: count }, (_, index) => ({
        label: String(options.find((item) => item.kind === "buttonLabel" && String(item.index) === String(index + 1))?.value || (index === 0 ? data.settings.ticketButtonLabel : `Open Ticket ${index + 1}`)).slice(0, 80),
        emojiId: String(options.find((item) => item.kind === "buttonEmoji" && String(item.index) === String(index + 1))?.value || "").match(/\d{17,22}/)?.[0] || null,
      }));
      saveData();
    } catch (_) {
    }
  }
}

function startTicketConfigSync() {
  syncTicketConfigs();
  if (ticketConfigSyncInterval) clearInterval(ticketConfigSyncInterval);
  ticketConfigSyncInterval = setInterval(syncTicketConfigs, TICKET_CONFIG_SYNC_INTERVAL_MS);
  ticketConfigSyncInterval.unref?.();
}

async function fetchPublicStatusStats() {
  try {
    const fetchImpl = await getFetch();
    const response = await fetchImpl(`${STATS_SYNC_ENDPOINT}?status-embed=${Date.now()}`, { headers: { accept: "application/json", Authorization: `Bearer ${STATS_AUTH_TOKEN}`, "X-Stats-Secret": STATS_AUTH_TOKEN } });
    return response.ok ? await response.json().catch(() => null) : null;
  } catch (_) {
    return null;
  }
}

function statusV2Container(guild, stats, includeRefresh = true) {
  const guildCount = Number(stats?.guilds) || client.guilds.cache.size;
  const memberCount = Number(stats?.users) || client.guilds.cache.reduce((sum, item) => sum + (item.memberCount || 0), 0);
  const ping = Number(stats?.ping) || Math.max(0, Math.round(client.ws.ping));
  const uptime = formatUptime(Number(stats?.uptime) || Math.floor(process.uptime()));
  const serverName = guild?.name || "Beacon Community";
  const serverMembers = guild?.memberCount || 0;
  const serverChannels = guild?.channels?.cache?.size || 0;
  const serverRoles = guild?.roles?.cache?.size || 0;

  const header = new SectionBuilder()
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent("## Beacon Bot Status"),
      new TextDisplayBuilder().setContent("Live service information and community statistics for Beacon Bot.")
    );
  if (includeRefresh) {
    header.setButtonAccessory(
      new ButtonBuilder().setCustomId("beacon_status_refresh").setLabel("Refresh Stats").setStyle(ButtonStyle.Secondary)
    );
  }

  return new ContainerBuilder()
    .setAccentColor(0x35d982)
    .addSectionComponents(header)
    .addSeparatorComponents(new SeparatorBuilder().setDivider(true))
    .addTextDisplayComponents(new TextDisplayBuilder().setContent("### Status\n🟢 **Online and operational**"))
    .addSeparatorComponents(new SeparatorBuilder().setDivider(true))
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(
      `### Your Server\nMembers: **${serverMembers}**\nServer: **${serverName}**\n\n` +
      `### Community\nServers: **${guildCount}**\nMembers: **${memberCount}**\nChannels: **${serverChannels}**\nRoles: **${serverRoles}**\n\n` +
      "### System\nTotal: **1**\nActive: 🟢 **1**\nDisabled: 🔴 **0**\nWarning: 🟠 **0**"
    ))
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(
      `### Live Status\nLatency: **${ping} ms**\nUptime: **${uptime}**\nHosting: **Infrahost (NxtByte)**\n\n` +
      "Beacon monitors connected servers and automatically synchronizes the latest community statistics."
    ))
    .addSeparatorComponents(new SeparatorBuilder().setDivider(true))
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(
      `**Status page:** [status.beacon-bot.site](${STATUS_PAGE_URL})\n**Dashboard:** [beacon-bot.site](${DASHBOARD_URL})`
    ))
    .addActionRowComponents(new ActionRowBuilder().addComponents(
      new ButtonBuilder().setLabel("Status Website").setStyle(ButtonStyle.Link).setURL(STATUS_PAGE_URL),
      new ButtonBuilder().setLabel("Dashboard").setStyle(ButtonStyle.Link).setURL(DASHBOARD_URL)
    ))
    .addTextDisplayComponents(new TextDisplayBuilder().setContent("-# Powered by Beacon Bot"));
}

async function postStartupStatus() {
  const stats = await fetchPublicStatusStats();
  const targetIds = [STATUS_CHANNEL_ID, STARTUP_STATUS_CHANNEL_ID];
  for (const channelId of targetIds) {
    const channel = await client.channels.fetch(channelId).catch(() => null);
    if (!channel?.isTextBased()) continue;
    const guild = channel.guild || null;
    await channel.send(withBrandFiles({
      components: [statusV2Container(guild, stats, true)],
      flags: MessageFlags.IsComponentsV2,
    })).catch((error) => {
      console.error(`[status-embed] Could not post to ${channelId}: ${error.message}`);
    });
  }
}

function ticketPriorityLabel(priority) {
  return {
    low: "Low",
    medium: "Medium",
    high: "High",
    urgent: "Urgent",
  }[priority] || "Medium";
}

async function sendTicketLog(guild, data, title, description, ui) {
  const channel = guild.channels.cache.get(data.settings.ticketLogChannelId);
  if (channel) await channel.send(ui.withBrandFiles({ embeds: [ui.brandEmbed(title, description)] })).catch(() => null);
  await sendAuditLog(guild, `Ticket: ${title}`, description, `ticket-${String(title || "event").toLowerCase().replace(/[^a-z0-9]+/g, "-") || "event"}.txt`).catch(() => null);
}

function ticketRatingContainer(guildId, ticketId, rating = null) {
  const buttons = [1, 2, 3, 4, 5].map((value) =>
    new ButtonBuilder()
      .setCustomId(`ticket_rating:${guildId}:${ticketId}:${value}`)
      .setLabel("⭐".repeat(value))
      .setStyle(rating === value ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setDisabled(Boolean(rating))
  );

  return new ContainerBuilder()
    .setAccentColor(BRAND_COLOR)
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(
      rating
        ? `## Thank you for your rating\nYou rated this support ticket **${rating}/5**.`
        : "## How was your support?\nPlease rate your ticket experience."
    ))
    .addActionRowComponents(new ActionRowBuilder().addComponents(buttons))
    .addTextDisplayComponents(new TextDisplayBuilder().setContent("-# Your feedback helps the staff team improve support."));
}

async function sendTicketRatingRequest(clientRef, guild, data, ticket) {
  if (!data.settings.ticketRatingEnabled) return;
  const owner = await clientRef.users.fetch(ticket.ownerId).catch(() => null);
  if (!owner) return;
  await owner.send({
    components: [ticketRatingContainer(guild.id, ticket.channelId)],
    flags: MessageFlags.IsComponentsV2,
  }).catch(() => null);
}

async function handleTicketRatingButton(interaction) {
  const [, guildId, ticketId, ratingText] = interaction.customId.split(":");
  const rating = Number(ratingText);
  const data = db.guilds?.[guildId];
  const ticket = data?.tickets?.[ticketId];
  const replyFlags = MessageFlags.IsComponentsV2 | (interaction.guildId ? MessageFlags.Ephemeral : 0);

  if (!ticket || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    await interaction.reply({
      components: [moderationResultContainer("Rating unavailable", "This ticket rating request is no longer valid.", false)],
      flags: replyFlags,
    });
    return;
  }
  if (ticket.ownerId !== interaction.user.id) {
    await interaction.reply({
      components: [moderationResultContainer("Not your ticket", "Only the ticket owner can rate this support ticket.", false)],
      flags: replyFlags,
    });
    return;
  }
  if (ticket.rating) {
    await interaction.reply({
      components: [moderationResultContainer("Already rated", `This ticket was already rated **${ticket.rating}/5**.`, false)],
      flags: replyFlags,
    });
    return;
  }

  ticket.rating = rating;
  ticket.ratedBy = interaction.user.id;
  ticket.ratedAt = new Date().toISOString();
  saveData();

  await interaction.update({
    components: [ticketRatingContainer(guildId, ticketId, rating)],
    flags: MessageFlags.IsComponentsV2,
  });

  if (data.settings.ticketReviewChannelId) {
    const guild = client.guilds.cache.get(guildId) || await client.guilds.fetch(guildId).catch(() => null);
    const channel = guild ? await guild.channels.fetch(data.settings.ticketReviewChannelId).catch(() => null) : null;
    await channel?.send(withBrandFiles({
      embeds: [successEmbed("Ticket rated", `<@${ticket.ownerId}> rated ticket \`${ticket.name || ticket.channelId}\` **${rating}/5**.`)
        .addFields(
          { name: "Ticket ID", value: `\`${ticket.channelId}\``, inline: true },
          { name: "Subject", value: shortText(ticket.subject, "No subject", 1024), inline: false }
        )],
    })).catch(() => null);
  }
}

function ticketControlRow(data, ticket) {
  const claimed = Boolean(ticket?.claimedBy);
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("ticket_claim")
      .setLabel(claimed ? "Claimed" : shortText(data.settings.ticketClaimButtonLabel, "Claim", 80))
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(claimed),
    new ButtonBuilder()
      .setCustomId("ticket_close")
      .setLabel(shortText(data.settings.ticketCloseButtonLabel, "Close", 80))
      .setStyle(ButtonStyle.Danger)
  );
}

function ticketOpenedEmbed(data, ticket, guild, description, ui) {
  const claimedBy = ticket.claimedBy ? memberLabel(guild, ticket.claimedBy, "staff") : null;
  return ui.brandEmbed(data.settings.ticketWelcomeTitle, shortText(description, "Tell us what you need and include screenshots, order IDs or context if it helps.", 800))
    .setThumbnail(null)
    .addFields(
      { name: "Owner", value: memberLabel(guild, ticket.ownerId, "member"), inline: true },
      { name: "Status", value: claimedBy ? "Claimed" : "Open", inline: true },
      { name: "Priority", value: ticketPriorityLabel(ticket.priority), inline: true },
      { name: "Team", value: claimedBy || supportTeamLabel(guild, data), inline: true },
      { name: "Subject", value: shortText(ticket.subject, "No subject", 1024), inline: false },
      { name: "Details", value: shortText(ticket.details, "No details added yet.", 1024), inline: false },
      {
        name: "Controls",
        value: claimedBy
          ? `Claimed by ${claimedBy}. Close creates the transcript and removes the ticket channel.`
          : "Claim marks ownership for staff. Close creates the transcript and removes the ticket channel.",
        inline: false,
      }
    );
}

async function buildTranscript(channel) {
  const messages = await channel.messages.fetch({ limit: 100 }).catch(() => null);
  if (!messages) return Buffer.from("Transcript unavailable.", "utf8");

  const lines = [...messages.values()]
    .reverse()
    .map((msg) => {
      const time = msg.createdAt.toISOString();
      const content = msg.content || "[embed/attachment]";
      return `[${time}] ${msg.author.tag}: ${content}`;
    });

  return Buffer.from(lines.join("\n"), "utf8");
}

async function ticketSetup(interaction, data, ui) {
  const category = interaction.options.getChannel("category");
  const supportRole = interaction.options.getRole("support_role");
  const panelTitle = interaction.options.getString("panel_title");
  const panelMessage = interaction.options.getString("panel_message");
  const panelRules = interaction.options.getString("panel_rules");
  const buttonLabel = interaction.options.getString("button_label");
  const claimLabel = interaction.options.getString("claim_label");
  const closeLabel = interaction.options.getString("close_label");
  const welcomeTitle = interaction.options.getString("welcome_title");
  const welcomeMessage = interaction.options.getString("welcome_message");
  const nameFormat = interaction.options.getString("name_format");
  const closeMessage = interaction.options.getString("close_message");
  const subjectLabel = interaction.options.getString("subject_label");
  const detailsLabel = interaction.options.getString("details_label");
  const detailsPlaceholder = interaction.options.getString("details_placeholder");
  const maxOpen = interaction.options.getInteger("max_open");
  const dmTranscript = interaction.options.getBoolean("dm_transcript");
  const logChannel = interaction.options.getChannel("log_channel");
  const reviewChannel = interaction.options.getChannel("review_channel");
  const archiveCategory = interaction.options.getChannel("archive_category");
  const archiveOnClose = interaction.options.getBoolean("archive_on_close");
  const ratingEnabled = interaction.options.getBoolean("rating_enabled");

  if (category) data.settings.ticketCategoryId = category.id;
  if (supportRole) data.settings.ticketSupportRoleId = supportRole.id;
  if (panelTitle) data.settings.ticketPanelTitle = panelTitle;
  if (panelMessage) data.settings.ticketPanelMessage = panelMessage;
  if (panelRules) data.settings.ticketPanelRules = panelRules;
  if (buttonLabel) data.settings.ticketButtonLabel = buttonLabel;
  if (claimLabel) data.settings.ticketClaimButtonLabel = claimLabel;
  if (closeLabel) data.settings.ticketCloseButtonLabel = closeLabel;
  if (welcomeTitle) data.settings.ticketWelcomeTitle = welcomeTitle;
  if (welcomeMessage) data.settings.ticketWelcomeMessage = welcomeMessage;
  if (nameFormat) data.settings.ticketNameFormat = nameFormat;
  if (closeMessage) data.settings.ticketCloseMessage = closeMessage;
  if (subjectLabel) data.settings.ticketSubjectLabel = subjectLabel.slice(0, 45);
  if (detailsLabel) data.settings.ticketDetailsLabel = detailsLabel.slice(0, 45);
  if (detailsPlaceholder) data.settings.ticketDetailsPlaceholder = detailsPlaceholder.slice(0, 100);
  if (maxOpen) data.settings.ticketMaxOpenPerUser = maxOpen;
  if (dmTranscript !== null) data.settings.ticketDmTranscript = dmTranscript;
  if (logChannel) data.settings.ticketLogChannelId = logChannel.id;
  if (reviewChannel) data.settings.ticketReviewChannelId = reviewChannel.id;
  if (archiveCategory) data.settings.ticketArchiveCategoryId = archiveCategory.id;
  if (archiveOnClose !== null) data.settings.ticketArchiveOnClose = archiveOnClose;
  if (ratingEnabled !== null) data.settings.ticketRatingEnabled = ratingEnabled;
  ui.saveData();

  const embed = ui.successEmbed("Ticket setup saved", "Beacon tickets are ready. Optional channels can be left empty.")
    .addFields(
      { name: "Category", value: data.settings.ticketCategoryId ? `<#${data.settings.ticketCategoryId}>` : "Not set", inline: true },
      { name: "Support role", value: data.settings.ticketSupportRoleId ? `<@&${data.settings.ticketSupportRoleId}>` : "Not set", inline: true },
      { name: "Log channel", value: data.settings.ticketLogChannelId ? `<#${data.settings.ticketLogChannelId}>` : "Not set", inline: true },
      { name: "Review channel", value: data.settings.ticketReviewChannelId ? `<#${data.settings.ticketReviewChannelId}>` : "Not set", inline: true },
      { name: "Archive category", value: data.settings.ticketArchiveCategoryId ? `<#${data.settings.ticketArchiveCategoryId}>` : "Not set", inline: true },
      { name: "Archive on close", value: data.settings.ticketArchiveOnClose ? "Enabled" : "Disabled", inline: true },
      { name: "Max open", value: `${data.settings.ticketMaxOpenPerUser} per member`, inline: true },
      { name: "Transcript DM", value: data.settings.ticketDmTranscript ? "Enabled" : "Disabled", inline: true },
      { name: "Ratings", value: data.settings.ticketRatingEnabled ? "Enabled" : "Disabled", inline: true },
      { name: "Panel title", value: data.settings.ticketPanelTitle, inline: false },
      { name: "Panel message", value: data.settings.ticketPanelMessage.slice(0, 1024), inline: false },
      { name: "Panel rules", value: data.settings.ticketPanelRules.slice(0, 1024), inline: false },
      { name: "Open button", value: data.settings.ticketButtonLabel, inline: true },
      { name: "Claim button", value: data.settings.ticketClaimButtonLabel, inline: true },
      { name: "Close button", value: data.settings.ticketCloseButtonLabel, inline: true },
      { name: "Modal", value: `${data.settings.ticketSubjectLabel}\n${data.settings.ticketDetailsLabel}`, inline: true },
      { name: "Name format", value: `\`${data.settings.ticketNameFormat}\``, inline: true }
    );

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("beacon_refresh_settings").setLabel("Settings").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId("ticket_open").setLabel(data.settings.ticketButtonLabel.slice(0, 80)).setStyle(ButtonStyle.Secondary)
  );

  const panelSelect = new StringSelectMenuBuilder()
    .setCustomId("ticket_setup_panel_select")
    .setPlaceholder("Choose the ticket panel to use")
    .addOptions({
      label: "Ticket Panel",
      value: "default",
      description: "Use the current Beacon ticket panel",
      default: true,
    });

  await interaction.reply({
    components: [
      new ContainerBuilder()
        .setAccentColor(BRAND_COLOR)
        .addTextDisplayComponents(
          new TextDisplayBuilder().setContent("## Ticket setup saved"),
          new TextDisplayBuilder().setContent("Choose which ticket panel should be used when you run /ticketpanel. Optional channels can stay empty.")
        )
        .addSeparatorComponents(new SeparatorBuilder().setDivider(true))
        .addActionRowComponents(new ActionRowBuilder().addComponents(panelSelect))
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(
          "**Category:** " + (data.settings.ticketCategoryId ? "<#" + data.settings.ticketCategoryId + ">" : "Not set") + "\n" +
          "**Log:** " + (data.settings.ticketLogChannelId ? "<#" + data.settings.ticketLogChannelId + ">" : "Not set") + "\n" +
          "**Review:** " + (data.settings.ticketReviewChannelId ? "<#" + data.settings.ticketReviewChannelId + ">" : "Not set") + "\n" +
          "**Archive:** " + (data.settings.ticketArchiveCategoryId ? "<#" + data.settings.ticketArchiveCategoryId + ">" : "Not set")
        )),
    ],
    flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
  });
}

async function ticketPanel(interaction, data, ui) {
  const channel = interaction.options.getChannel("channel");
  const embed = ui.brandEmbed(data.settings.ticketPanelTitle, data.settings.ticketPanelMessage)
    .addFields(
      { name: "Before you open one", value: data.settings.ticketPanelRules.slice(0, 1024), inline: false },
      { name: "What happens next", value: "Beacon asks for a short subject and details, then creates a private channel for you and the team.", inline: false },
      { name: "Current setup", value: `Support: ${data.settings.ticketSupportRoleId ? `<@&${data.settings.ticketSupportRoleId}>` : "staff only"}\nLimit: ${data.settings.ticketMaxOpenPerUser} open ticket(s) per member`, inline: false }
    );

  const configuredButtons = Array.isArray(data.settings.ticketButtonOptions) && data.settings.ticketButtonOptions.length
    ? data.settings.ticketButtonOptions.slice(0, Math.max(1, Math.min(5, Number(data.settings.ticketButtonCount) || 1)))
    : [{ label: data.settings.ticketButtonLabel, emojiId: null }];
  const components = data.settings.ticketPanelLayout === "dropdown"
    ? [new ActionRowBuilder().addComponents(new StringSelectMenuBuilder()
      .setCustomId("ticket_open_dropdown")
      .setPlaceholder("Choose a ticket type")
      .addOptions((data.settings.ticketPanelOptions || []).slice(0, 5).map((option, index) => ({
        label: shortText(option.label, `Option ${index + 1}`, 100),
        value: `ticket_${index + 1}`,
        description: shortText(option.description, "Open a private ticket", 100),
      })).length ? (data.settings.ticketPanelOptions || []).slice(0, 5).map((option, index) => ({
        label: shortText(option.label, `Option ${index + 1}`, 100), value: `ticket_${index + 1}`, description: shortText(option.description, "Open a private ticket", 100),
      })) : [{ label: "Open Ticket", value: "ticket_1", description: "Open a private ticket" }]))]
    : [new ActionRowBuilder().addComponents(configuredButtons.map((button, index) => {
      const builder = new ButtonBuilder().setCustomId(`ticket_open:${index + 1}`).setLabel(shortText(button.label, "Open Ticket", 80)).setStyle(index === 0 ? ButtonStyle.Primary : ButtonStyle.Secondary);
      if (button.emojiId) builder.setEmoji({ id: button.emojiId });
      return builder;
    }))];

  const sent = await channel.send(ui.withBrandFiles({ embeds: [embed], components }));
  await interaction.reply(ui.withBrandFiles({ embeds: [ui.successEmbed("Ticket panel posted", `Panel is live in ${channel}.\n[Open message](${sent.url})`)], ephemeral: true }));
}

async function ticketClose(interaction, data, ui) {
  const ticket = ticketForChannel(data, interaction.channel.id);
  if (!ticket) {
    await interaction.reply(ui.withBrandFiles({ embeds: [ui.errorEmbed("This command only works inside an open ticket.")], ephemeral: true }));
    return;
  }
  if (!isTicketStaff(interaction.member, data) && ticket.ownerId !== interaction.user.id) {
    await interaction.reply(ui.withBrandFiles({ embeds: [ui.errorEmbed("Only the ticket owner or support team can close this ticket.")], ephemeral: true }));
    return;
  }

  await closeTicket(interaction, data, interaction.options.getString("reason") || "No reason provided.", ui);
}

async function ticketAdd(interaction, data, ui) {
  const ticket = ticketForChannel(data, interaction.channel.id);
  const user = interaction.options.getUser("user");
  if (!ticket) {
    await interaction.reply(ui.withBrandFiles({ embeds: [ui.errorEmbed("This command only works inside an open ticket.")], ephemeral: true }));
    return;
  }
  if (!isTicketStaff(interaction.member, data)) {
    await interaction.reply(ui.withBrandFiles({ embeds: [ui.errorEmbed("Only the support team can add members to tickets.")], ephemeral: true }));
    return;
  }

  await interaction.channel.permissionOverwrites.edit(user.id, {
    ViewChannel: true,
    SendMessages: true,
    ReadMessageHistory: true,
  });
  await interaction.reply(ui.withBrandFiles({ embeds: [ui.successEmbed("Member added", `${user} can now see this ticket.`)] }));
}

async function ticketRemove(interaction, data, ui) {
  const ticket = ticketForChannel(data, interaction.channel.id);
  const user = interaction.options.getUser("user");
  if (!ticket) {
    await interaction.reply(ui.withBrandFiles({ embeds: [ui.errorEmbed("This command only works inside an open ticket.")], ephemeral: true }));
    return;
  }
  if (!isTicketStaff(interaction.member, data)) {
    await interaction.reply(ui.withBrandFiles({ embeds: [ui.errorEmbed("Only the support team can remove members from tickets.")], ephemeral: true }));
    return;
  }

  await interaction.channel.permissionOverwrites.edit(user.id, {
    ViewChannel: false,
    SendMessages: false,
  });
  await interaction.reply(ui.withBrandFiles({ embeds: [ui.successEmbed("Member removed", `${user} can no longer see this ticket.`)] }));
}

async function ticketRename(interaction, data, ui) {
  const ticket = ticketForChannel(data, interaction.channel.id);
  const name = cleanChannelName(interaction.options.getString("name"));
  if (!ticket) {
    await interaction.reply(ui.withBrandFiles({ embeds: [ui.errorEmbed("This command only works inside an open ticket.")], ephemeral: true }));
    return;
  }
  if (!isTicketStaff(interaction.member, data)) {
    await interaction.reply(ui.withBrandFiles({ embeds: [ui.errorEmbed("Only the support team can rename tickets.")], ephemeral: true }));
    return;
  }

  await interaction.channel.setName(name);
  ticket.name = name;
  ui.saveData();
  await interaction.reply(ui.withBrandFiles({ embeds: [ui.successEmbed("Ticket renamed", `This ticket is now \`${name}\`.`)] }));
}

async function ticketPriority(interaction, data, ui) {
  const ticket = ticketForChannel(data, interaction.channel.id);
  const priority = interaction.options.getString("level", true);
  if (!ticket) {
    await interaction.reply(ui.withBrandFiles({ embeds: [ui.errorEmbed("This command only works inside an open ticket.")], ephemeral: true }));
    return;
  }
  if (!isTicketStaff(interaction.member, data)) {
    await interaction.reply(ui.withBrandFiles({ embeds: [ui.errorEmbed("Only the support team can change ticket priority.")], ephemeral: true }));
    return;
  }

  ticket.priority = priority;
  ui.saveData();
  await interaction.channel.send(ui.withBrandFiles({ embeds: [ui.successEmbed("Ticket priority updated", `Priority is now **${ticketPriorityLabel(priority)}**.`)] })).catch(() => null);
  await interaction.reply(ui.withBrandFiles({ embeds: [ui.successEmbed("Priority saved", `This ticket is now **${ticketPriorityLabel(priority)}**.`)], ephemeral: true }));
  await sendTicketLog(interaction.guild, data, "Ticket priority updated", `${interaction.user.tag} set <#${ticket.channelId}> to ${ticketPriorityLabel(priority)}.`, ui);
}

async function ticketTransfer(interaction, data, ui) {
  const ticket = ticketForChannel(data, interaction.channel.id);
  const user = interaction.options.getUser("user", true);
  if (!ticket) {
    await interaction.reply(ui.withBrandFiles({ embeds: [ui.errorEmbed("This command only works inside an open ticket.")], ephemeral: true }));
    return;
  }
  if (!isTicketStaff(interaction.member, data)) {
    await interaction.reply(ui.withBrandFiles({ embeds: [ui.errorEmbed("Only the support team can transfer tickets.")], ephemeral: true }));
    return;
  }

  const member = await interaction.guild.members.fetch(user.id).catch(() => null);
  if (!member || !isTicketStaff(member, data)) {
    await interaction.reply(ui.withBrandFiles({ embeds: [ui.errorEmbed("Transfer target must be a staff member.")], ephemeral: true }));
    return;
  }

  ticket.claimedBy = user.id;
  ui.saveData();
  await interaction.channel.permissionOverwrites.edit(user.id, {
    ViewChannel: true,
    SendMessages: true,
    ReadMessageHistory: true,
  }).catch(() => null);
  await interaction.reply(ui.withBrandFiles({ embeds: [ui.successEmbed("Ticket transferred", `This ticket was transferred to ${user}.`)] }));
  await sendTicketLog(interaction.guild, data, "Ticket transferred", `${interaction.user.tag} transferred <#${ticket.channelId}> to ${user.tag}.`, ui);
}

async function ticketRating(interaction, data, ui) {
  const ticket = ticketForChannel(data, interaction.channel.id) || Object.values(data.tickets || {}).find((item) => item.channelId === interaction.channel.id);
  if (!ticket) {
    await interaction.reply(ui.withBrandFiles({ embeds: [ui.errorEmbed("This command only works inside a ticket channel.")], ephemeral: true }));
    return;
  }
  if (!isTicketStaff(interaction.member, data)) {
    await interaction.reply(ui.withBrandFiles({ embeds: [ui.errorEmbed("Only the support team can request ticket ratings.")], ephemeral: true }));
    return;
  }

  await sendTicketRatingRequest(interaction.client, interaction.guild, data, ticket);
  await interaction.reply(ui.withBrandFiles({ embeds: [ui.successEmbed("Rating requested", `A rating request was sent to <@${ticket.ownerId}>.`)], ephemeral: true }));
}

async function archiveTicketChannel(interaction, data, ticket, ui, reason = "Archived by staff") {
  ticket.status = "archived";
  ticket.archivedBy = interaction.user.id;
  ticket.archivedAt = new Date().toISOString();
  ticket.closeReason = reason;
  ui.saveData();

  const archiveCategory = data.settings.ticketArchiveCategoryId ? interaction.guild.channels.cache.get(data.settings.ticketArchiveCategoryId) : null;
  if (archiveCategory) await interaction.channel.setParent(archiveCategory.id, { lockPermissions: false }).catch(() => null);
  await interaction.channel.permissionOverwrites.edit(ticket.ownerId, {
    ViewChannel: false,
    SendMessages: false,
  }).catch(() => null);
  await interaction.channel.setName(cleanChannelName(`archived-${interaction.channel.name}`)).catch(() => null);
  await interaction.channel.setTopic(`Archived Beacon ticket for ${ticket.ownerId}`).catch(() => null);

  await sendTicketLog(interaction.guild, data, "Ticket archived", `${interaction.user.tag} archived <#${ticket.channelId}>. Reason: ${reason}`, ui);
}

async function ticketArchive(interaction, data, ui) {
  const ticket = ticketForChannel(data, interaction.channel.id);
  if (!ticket) {
    await interaction.reply(ui.withBrandFiles({ embeds: [ui.errorEmbed("This command only works inside an open ticket.")], ephemeral: true }));
    return;
  }
  if (!isTicketStaff(interaction.member, data)) {
    await interaction.reply(ui.withBrandFiles({ embeds: [ui.errorEmbed("Only the support team can archive tickets.")], ephemeral: true }));
    return;
  }

  const reason = interaction.options.getString("reason") || "Archived by staff";
  await archiveTicketChannel(interaction, data, ticket, ui, reason);
  await sendTicketRatingRequest(interaction.client, interaction.guild, data, ticket);
  await interaction.reply(ui.withBrandFiles({ embeds: [ui.successEmbed("Ticket archived", "This ticket was archived and will not be deleted.")] }));
}

async function ticketInfo(interaction, data, ui) {
  const ticket = ticketForChannel(data, interaction.channel.id) || Object.values(data.tickets || {}).find((item) => item.channelId === interaction.channel.id);
  if (!ticket) {
    await interaction.reply(ui.withBrandFiles({ embeds: [ui.errorEmbed("This command only works inside a ticket channel.")], ephemeral: true }));
    return;
  }

  const created = Math.floor(new Date(ticket.createdAt).getTime() / 1000);
  const embed = ui.brandEmbed("Ticket Info", ticket.subject || "No subject saved.")
    .addFields(
      { name: "Owner", value: `<@${ticket.ownerId}>`, inline: true },
      { name: "Status", value: ticket.status, inline: true },
      { name: "Priority", value: ticketPriorityLabel(ticket.priority), inline: true },
      { name: "Opened", value: `<t:${created}:R>`, inline: true },
      { name: "Claimed by", value: ticket.claimedBy ? `<@${ticket.claimedBy}>` : "Unclaimed", inline: true },
      { name: "Rating", value: ticket.rating ? `${ticket.rating}/5 ⭐` : "Not rated", inline: true },
      { name: "Channel", value: `${interaction.channel}`, inline: true },
      { name: "Details", value: (ticket.details || "No details saved.").slice(0, 1024), inline: false }
    );

  await interaction.reply(ui.withBrandFiles({ embeds: [embed], ephemeral: true }));
}

async function ticketStats(interaction, data, ui) {
  const tickets = Object.values(data.tickets || {});
  const open = tickets.filter((ticket) => ticket.status === "open");
  const closed = tickets.filter((ticket) => ticket.status === "closed");
  const archived = tickets.filter((ticket) => ticket.status === "archived");
  const claimed = open.filter((ticket) => ticket.claimedBy);
  const unclaimed = open.filter((ticket) => !ticket.claimedBy);
  const rated = tickets.filter((ticket) => ticket.rating);
  const averageRating = rated.length
    ? (rated.reduce((sum, ticket) => sum + Number(ticket.rating || 0), 0) / rated.length).toFixed(1)
    : "No ratings";
  const newest = open
    .slice()
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 5);

  const embed = ui.brandEmbed("Ticket Stats", "Current ticket workload, archives and support ratings.")
    .addFields(
      { name: "Open", value: `${open.length}`, inline: true },
      { name: "Closed", value: `${closed.length}`, inline: true },
      { name: "Archived", value: `${archived.length}`, inline: true },
      { name: "Claimed / Unclaimed", value: `${claimed.length} / ${unclaimed.length}`, inline: true },
      { name: "Support role", value: data.settings.ticketSupportRoleId ? `<@&${data.settings.ticketSupportRoleId}>` : "Not set", inline: true },
      { name: "Max open", value: `${data.settings.ticketMaxOpenPerUser} per member`, inline: true },
      { name: "Transcript DM", value: data.settings.ticketDmTranscript ? "Enabled" : "Disabled", inline: true },
      { name: "Archive on close", value: data.settings.ticketArchiveOnClose ? "Enabled" : "Disabled", inline: true },
      { name: "Average rating", value: `${averageRating}`, inline: true },
      {
        name: "Newest open tickets",
        value: newest.length
          ? newest.map((ticket) => `<#${ticket.channelId}> - <@${ticket.ownerId}> - ${ticket.subject || "No subject"}`).join("\n").slice(0, 1024)
          : "No open tickets.",
        inline: false,
      }
    );

  await interaction.reply(ui.withBrandFiles({ embeds: [embed], ephemeral: true }));
}

async function showTicketModal(interaction, data) {
  const modal = new ModalBuilder()
    .setCustomId("ticket_open_modal")
    .setTitle(data.settings.ticketPanelTitle.slice(0, 45) || "Open Ticket");

  const subject = new TextInputBuilder()
    .setCustomId("ticket_subject")
    .setLabel(data.settings.ticketSubjectLabel.slice(0, 45) || "What is this about?")
    .setStyle(TextInputStyle.Short)
    .setMaxLength(80)
    .setRequired(true);

  const details = new TextInputBuilder()
    .setCustomId("ticket_details")
    .setLabel(data.settings.ticketDetailsLabel.slice(0, 45) || "Explain what you need")
    .setStyle(TextInputStyle.Paragraph)
    .setMaxLength(1500)
    .setPlaceholder(data.settings.ticketDetailsPlaceholder.slice(0, 100))
    .setRequired(true);

  modal.addComponents(
    new ActionRowBuilder().addComponents(subject),
    new ActionRowBuilder().addComponents(details)
  );

  await interaction.showModal(modal);
}

async function openTicket(interaction, data, subject, details, ui) {
  const openTickets = Object.values(data.tickets || {}).filter((ticket) =>
    ticket.ownerId === interaction.user.id &&
    ticket.status === "open" &&
    interaction.guild.channels.cache.has(ticket.channelId)
  );

  if (openTickets.length >= data.settings.ticketMaxOpenPerUser) {
    const list = openTickets.map((ticket) => `<#${ticket.channelId}>`).join(", ");
    await interaction.reply(ui.withBrandFiles({ embeds: [ui.errorEmbed(`You already have ${openTickets.length}/${data.settings.ticketMaxOpenPerUser} open ticket(s): ${list}`)], ephemeral: true }));
    return;
  }

  const channelName = ticketChannelName(interaction.member, data);
  const overwrites = [
    {
      id: interaction.guild.roles.everyone.id,
      deny: [PermissionFlagsBits.ViewChannel],
    },
    {
      id: interaction.user.id,
      allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles],
    },
    {
      id: interaction.client.user.id,
      allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.ManageChannels],
    },
  ];

  if (data.settings.ticketSupportRoleId) {
    overwrites.push({
      id: data.settings.ticketSupportRoleId,
      allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.ManageMessages],
    });
  }

  const channel = await interaction.guild.channels.create({
    name: channelName,
    type: ChannelType.GuildText,
    parent: data.settings.ticketCategoryId || null,
    topic: `Beacon ticket for ${interaction.user.tag} (${interaction.user.id})`,
    permissionOverwrites: overwrites,
  });

  data.tickets[channel.id] = {
    channelId: channel.id,
    ownerId: interaction.user.id,
    openedBy: interaction.user.id,
    claimedBy: null,
    status: "open",
    priority: "medium",
    name: channelName,
    subject,
    details,
    createdAt: new Date().toISOString(),
  };
  ui.saveData();

  const description = ticketRenderTemplate(data.settings.ticketWelcomeMessage, {
    user: interaction.user,
    guild: interaction.guild,
  });

  const ticket = data.tickets[channel.id];
  const embed = ticketOpenedEmbed(data, ticket, interaction.guild, description, ui);
  const row = ticketControlRow(data, ticket);

  await channel.send(ui.withBrandFiles({
    content: data.settings.ticketSupportRoleId ? `<@&${data.settings.ticketSupportRoleId}> ${interaction.user}` : `${interaction.user}`,
    embeds: [embed],
    components: [row],
    allowedMentions: { users: [interaction.user.id], roles: data.settings.ticketSupportRoleId ? [data.settings.ticketSupportRoleId] : [] },
  }));

  await sendTicketLog(interaction.guild, data, "Ticket opened", `${interaction.user.tag} opened <#${channel.id}>. Subject: ${subject}`, ui);
  await interaction.reply(ui.withBrandFiles({ embeds: [ui.successEmbed("Ticket opened", `Your ticket is ready: ${channel}`)], ephemeral: true }));
}

async function claimTicket(interaction, data, ui) {
  const ticket = ticketForChannel(data, interaction.channel.id);
  if (!ticket) {
    await interaction.reply(ui.withBrandFiles({ embeds: [ui.errorEmbed("This button only works inside an open ticket.")], ephemeral: true }));
    return;
  }
  if (!isTicketStaff(interaction.member, data)) {
    await interaction.reply(ui.withBrandFiles({ embeds: [ui.errorEmbed("Only the support team can claim tickets.")], ephemeral: true }));
    return;
  }
  if (ticket.claimedBy) {
    await interaction.reply(ui.withBrandFiles({ embeds: [ui.errorEmbed(`This ticket is already claimed by ${memberLabel(interaction.guild, ticket.claimedBy, "staff")}.`)], ephemeral: true }));
    return;
  }

  ticket.claimedBy = interaction.user.id;
  ui.saveData();

  const ownerUser = interaction.client.users.cache.get(ticket.ownerId) || {
    id: ticket.ownerId,
    username: memberLabel(interaction.guild, ticket.ownerId, "member"),
  };
  const description = ticketRenderTemplate(data.settings.ticketWelcomeMessage, {
    user: ownerUser,
    guild: interaction.guild,
  });
  const embed = ticketOpenedEmbed(data, ticket, interaction.guild, description, ui);
  await interaction.update(ui.withBrandFiles({
    embeds: [embed],
    components: [ticketControlRow(data, ticket)],
  }));
}

async function closeTicket(interaction, data, reason, ui) {
  const ticket = ticketForChannel(data, interaction.channel.id);
  if (!ticket) {
    await interaction.reply(ui.withBrandFiles({ embeds: [ui.errorEmbed("This only works inside an open ticket.")], ephemeral: true }));
    return;
  }
  if (!isTicketStaff(interaction.member, data) && ticket.ownerId !== interaction.user.id) {
    await interaction.reply(ui.withBrandFiles({ embeds: [ui.errorEmbed("Only the ticket owner or support team can close this ticket.")], ephemeral: true }));
    return;
  }

  const closeText = ticketRenderTemplate(data.settings.ticketCloseMessage, {
    user: interaction.user,
    guild: interaction.guild,
  });
  const transcript = await buildTranscript(interaction.channel);
  const transcriptFile = new AttachmentBuilder(transcript, { name: `${interaction.channel.name}-transcript.txt` });

  ticket.status = "closed";
  ticket.closedBy = interaction.user.id;
  ticket.closedAt = new Date().toISOString();
  ticket.closeReason = reason;
  ui.saveData();

  const logEmbed = ui.brandEmbed("Ticket closed", closeText)
    .addFields(
      { name: "Channel", value: interaction.channel.name, inline: true },
      { name: "Owner", value: `<@${ticket.ownerId}>`, inline: true },
      { name: "Closed by", value: `${interaction.user}`, inline: true },
      { name: "Reason", value: reason.slice(0, 1024), inline: false },
      { name: "Transcript", value: data.settings.ticketDmTranscript ? "Sent to the ticket owner by DM when possible." : "Transcript DMs are disabled.", inline: false }
    );

  if (data.settings.ticketDmTranscript) {
    const owner = await interaction.client.users.fetch(ticket.ownerId).catch(() => null);
    if (owner) {
      const transcriptSent = await owner.send(ui.withBrandFiles({ embeds: [logEmbed], files: [transcriptFile] })).then(() => true).catch(() => false);
      await sendAuditLog(interaction.guild, "Ticket transcript DM", `${interaction.user.tag} sent the transcript for <#${ticket.channelId}> to <@${ticket.ownerId}>. Delivery: ${transcriptSent ? "sent" : "failed"}.`, `${interaction.channel.name}-transcript.txt`).catch(() => null);
    }
  }

  await sendTicketRatingRequest(interaction.client, interaction.guild, data, ticket);
  await sendTicketLog(interaction.guild, data, "Ticket closed", `${interaction.user.tag} closed <#${ticket.channelId}>. Reason: ${reason}`, ui);

  if (data.settings.ticketArchiveOnClose) {
    await interaction.reply(ui.withBrandFiles({ embeds: [ui.successEmbed("Ticket archived", data.settings.ticketDmTranscript ? "Transcript DM attempted. This channel was archived instead of deleted." : "This channel was archived instead of deleted.")] }));
    await archiveTicketChannel(interaction, data, ticket, ui, reason);
    return;
  }

  await interaction.reply(ui.withBrandFiles({ embeds: [ui.successEmbed("Ticket closing", data.settings.ticketDmTranscript ? "Transcript DM attempted. This channel will be deleted in 5 seconds." : "This channel will be deleted in 5 seconds.")] }));
  setTimeout(() => interaction.channel.delete(`Ticket closed by ${interaction.user.tag}`).then(() => sendAuditLog(interaction.guild, "Ticket channel deleted", `${interaction.user.tag} deleted closed ticket #${interaction.channel.name}.`, `${interaction.channel.name}-deletion.txt`)).catch(() => null), 5000);
}

const MAX_PURGE_COUNT = 99;
const TWO_WEEKS_MS = 14 * 24 * 60 * 60 * 1000;

function countOption(required = true) {
  return (opt) =>
    opt
      .setName("count")
      .setDescription("Messages to scan or delete, max 99")
      .setMinValue(1)
      .setMaxValue(MAX_PURGE_COUNT)
      .setRequired(required);
}

function textOption(name, description) {
  return (opt) =>
    opt
      .setName(name)
      .setDescription(description)
      .setMaxLength(120)
      .setRequired(true);
}

const purgeCommands = [
  new SlashCommandBuilder()
    .setName("purge")
    .setDescription("Delete up to 99 recent messages.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addIntegerOption(countOption(true))
    .addStringOption((opt) =>
      opt
        .setName("reason")
        .setDescription("Optional cleanup reason")
        .setMaxLength(140)
        .setRequired(false)
    ),

  new SlashCommandBuilder()
    .setName("purge-after")
    .setDescription("Delete messages sent after a specific message ID or link.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addStringOption((opt) =>
      opt
        .setName("message")
        .setDescription("Message ID or message link")
        .setMaxLength(220)
        .setRequired(true)
    )
    .addIntegerOption(countOption(false)),

  new SlashCommandBuilder()
    .setName("purge-user")
    .setDescription("Delete recent messages sent by one user.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addUserOption((opt) => opt.setName("user").setDescription("User to clean").setRequired(true))
    .addIntegerOption(countOption(true)),

  new SlashCommandBuilder()
    .setName("purge-bots")
    .setDescription("Delete recent messages sent by bots.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addIntegerOption(countOption(true)),

  new SlashCommandBuilder()
    .setName("purge-humans")
    .setDescription("Delete recent messages sent by humans.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addIntegerOption(countOption(true)),

  new SlashCommandBuilder()
    .setName("purge-links")
    .setDescription("Delete recent messages that contain links.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addIntegerOption(countOption(true)),

  new SlashCommandBuilder()
    .setName("purge-invites")
    .setDescription("Delete recent messages that contain Discord invites.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addIntegerOption(countOption(true)),

  new SlashCommandBuilder()
    .setName("purge-images")
    .setDescription("Delete recent messages that contain images or files.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addIntegerOption(countOption(true)),

  new SlashCommandBuilder()
    .setName("purge-embeds")
    .setDescription("Delete recent messages that contain embeds.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addIntegerOption(countOption(true)),

  new SlashCommandBuilder()
    .setName("purge-mentions")
    .setDescription("Delete recent messages that mention users or roles.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addIntegerOption(countOption(true)),

  new SlashCommandBuilder()
    .setName("purge-match")
    .setDescription("Delete recent messages that contain specific text.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addStringOption(textOption("text", "Text that must appear in the message"))
    .addIntegerOption(countOption(true)),

  new SlashCommandBuilder()
    .setName("purge-startswith")
    .setDescription("Delete recent messages that start with selected text.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addStringOption(textOption("text", "Text the message must start with"))
    .addIntegerOption(countOption(true)),

  new SlashCommandBuilder()
    .setName("purge-endswith")
    .setDescription("Delete recent messages that end with selected text.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addStringOption(textOption("text", "Text the message must end with"))
    .addIntegerOption(countOption(true)),

  new SlashCommandBuilder()
    .setName("purge-not")
    .setDescription("Delete recent messages that do not contain selected text.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addStringOption(textOption("text", "Text that must be missing"))
    .addIntegerOption(countOption(true)),
];

function clampCount(value) {
  const count = Number(value);
  if (!Number.isFinite(count)) return MAX_PURGE_COUNT;
  return Math.max(1, Math.min(MAX_PURGE_COUNT, Math.floor(count)));
}

function messageIdFromInput(input) {
  const match = String(input || "").match(/\d{17,22}/g);
  return match ? match.at(-1) : null;
}

function isBulkDeletable(message) {
  return Date.now() - message.createdTimestamp < TWO_WEEKS_MS;
}

function hasLink(message) {
  return /(https?:\/\/|www\.)\S+/i.test(message.content || "");
}

function hasInvite(message) {
  return /(discord\.gg\/|discord\.com\/invite\/|discordapp\.com\/invite\/)\S+/i.test(message.content || "");
}

function hasImageOrFile(message) {
  return message.attachments.size > 0 || message.embeds.some((embed) => embed.image || embed.thumbnail);
}

function hasMention(message) {
  return message.mentions.users.size > 0 || message.mentions.roles.size > 0 || message.mentions.everyone;
}

function normalizedContent(message) {
  return (message.content || "").toLowerCase().trim();
}

const resultTitles = {
  purge: "Purge complete",
  "purge-after": "Purge after complete",
  "purge-user": "User purge complete",
  "purge-bots": "Bot purge complete",
  "purge-humans": "Human purge complete",
  "purge-links": "Link purge complete",
  "purge-invites": "Invite purge complete",
  "purge-images": "Image purge complete",
  "purge-embeds": "Embed purge complete",
  "purge-mentions": "Mention purge complete",
  "purge-match": "Text purge complete",
  "purge-startswith": "Starts-with purge complete",
  "purge-endswith": "Ends-with purge complete",
  "purge-not": "Inverse text purge complete",
};

function purgeFilter(command, interaction) {
  if (command === "purge-user") {
    const user = interaction.options.getUser("user", true);
    return (message) => message.author?.id === user.id;
  }
  if (command === "purge-bots") return (message) => Boolean(message.author?.bot);
  if (command === "purge-humans") return (message) => !message.author?.bot;
  if (command === "purge-links") return hasLink;
  if (command === "purge-invites") return hasInvite;
  if (command === "purge-images") return hasImageOrFile;
  if (command === "purge-embeds") return (message) => message.embeds.length > 0;
  if (command === "purge-mentions") return hasMention;
  if (command === "purge-match") {
    const text = interaction.options.getString("text", true).toLowerCase();
    return (message) => normalizedContent(message).includes(text);
  }
  if (command === "purge-startswith") {
    const text = interaction.options.getString("text", true).toLowerCase();
    return (message) => normalizedContent(message).startsWith(text);
  }
  if (command === "purge-endswith") {
    const text = interaction.options.getString("text", true).toLowerCase();
    return (message) => normalizedContent(message).endsWith(text);
  }
  if (command === "purge-not") {
    const text = interaction.options.getString("text", true).toLowerCase();
    return (message) => !normalizedContent(message).includes(text);
  }
  return () => true;
}

async function ensureCanPurge(interaction, ui) {
  if (!interaction.inGuild() || !interaction.channel?.isTextBased()) {
    await interaction.reply(ui.withBrandFiles({ embeds: [ui.errorEmbed("Purge only works in a server text channel.")], ephemeral: true }));
    return false;
  }

  if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageMessages)) {
    await interaction.reply(ui.withBrandFiles({ embeds: [ui.errorEmbed("You need Manage Messages to use purge.")], ephemeral: true }));
    return false;
  }

  const me = interaction.guild.members.me;
  if (!me?.permissionsIn(interaction.channel).has(PermissionFlagsBits.ManageMessages)) {
    await interaction.reply(ui.withBrandFiles({ embeds: [ui.errorEmbed("I need Manage Messages in this channel.")], ephemeral: true }));
    return false;
  }

  return true;
}

function buildResultEmbed(ui, label, scanned, matched, deleted, skipped) {
  const description = deleted > 0
    ? `Removed **${deleted}** message(s) from this channel.`
    : "No matching messages could be deleted.";
  return ui.successEmbed(label, description)
    .addFields(
      { name: "Scanned", value: `${scanned}`, inline: true },
      { name: "Matched", value: `${matched}`, inline: true },
      { name: "Deleted", value: `${deleted}`, inline: true },
      { name: "Skipped", value: `${skipped}`, inline: true },
      { name: "Note", value: "Discord bulk delete skips messages older than 14 days.", inline: false }
    );
}

async function deleteMessages(interaction, messages, ui, label, scannedCount) {
  const list = Array.isArray(messages) ? messages : [...messages.values()];
  const deletable = list.filter(isBulkDeletable);
  if (!deletable.length) {
    await interaction.editReply(ui.withBrandFiles({
      embeds: [buildResultEmbed(ui, label, scannedCount, list.length, 0, list.length)],
    }));
    return;
  }

  const deleted = await interaction.channel.bulkDelete(deletable, true);
  const skipped = Math.max(0, list.length - deleted.size);

  await interaction.editReply(ui.withBrandFiles({
    embeds: [buildResultEmbed(ui, label, scannedCount, list.length, deleted.size, skipped)],
  }));
  await log(interaction.guild, "Messages deleted", `${interaction.user.tag} deleted ${deleted.size} message(s) in #${interaction.channel.name}. Command: /${interaction.commandName}. Filtered: ${list.length}; skipped: ${skipped}.`).catch(() => null);
}

async function handlePurgeCommand(interaction, ui) {
  if (!await ensureCanPurge(interaction, ui)) return true;

  const command = interaction.commandName;
  await interaction.deferReply({ ephemeral: true });

  if (command === "purge-after") {
    const id = messageIdFromInput(interaction.options.getString("message", true));
    if (!id) {
      await interaction.editReply(ui.withBrandFiles({ embeds: [ui.errorEmbed("Send a valid message ID or message link.")] }));
      return true;
    }

    const limit = clampCount(interaction.options.getInteger("count") || MAX_PURGE_COUNT);
    const fetched = await interaction.channel.messages.fetch({ after: id, limit: Math.min(100, limit) }).catch(() => null);
    if (!fetched?.size) {
      await interaction.editReply(ui.withBrandFiles({ embeds: [ui.errorEmbed("I could not find messages after that ID in this channel.")] }));
      return true;
    }
    await deleteMessages(interaction, fetched.first(limit), ui, resultTitles[command], fetched.size);
    return true;
  }

  const count = clampCount(interaction.options.getInteger("count", true));
  const fetched = await interaction.channel.messages.fetch({ limit: Math.min(100, count) });
  const filtered = fetched.filter(purgeFilter(command, interaction)).first(count);
  await deleteMessages(interaction, filtered, ui, resultTitles[command] || "Purge complete", fetched.size);
  return true;
}

function legacyHoneypotContainer(data) {
  const action = data.settings.honeypotAction || (data.settings.honeypotBanEnabled ? "ban" : "none");
  const actionLabel = {
    ban: "🔨 Banned",
    kick: "👢 Kicked",
    timeout: "⏱️ Timed out (10 min)",
    none: "Nur protokolliert",
  }[action] || "🔨 Banned";

  return new ContainerBuilder()
    .setAccentColor(BRAND_COLOR)
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(`## DO NOT SEND MESSAGES IN THIS CHANNEL\n${HONEYPOT_DESCRIPTION}`),
      new TextDisplayBuilder().setContent(
        `| Bereich | Aktion |\n| :-- | :-- |\n| Channel | <#${data.settings.honeypotChannelId}> |\n| Nachricht | Wird gelöscht |\n| User | ${actionLabel} |\n| Bans | ${data.settings.honeypotBanCount || 0} |`
      ),
      new TextDisplayBuilder().setContent("-# Powered by Beacon")
    );
}

async function legacyHoneypotSetup(interaction, data) {
  const channel = interaction.options.getChannel("channel", true);
  const enabled = interaction.options.getBoolean("enabled", true);
  const action = interaction.options.getString("action");
  const deleteMessage = interaction.options.getBoolean("delete");

  data.settings.honeypotChannelId = channel.id;
  data.settings.honeypotEnabled = enabled;
  if (action) {
    data.settings.honeypotAction = action;
    data.settings.honeypotBanEnabled = action === "ban";
  }
  if (deleteMessage !== null) data.settings.honeypotDeleteMessage = deleteMessage;
  saveData();

  const panel = await channel.send({ components: [honeypotContainer(data)], flags: MessageFlags.IsComponentsV2 }).catch(() => null);
  if (panel) {
    data.settings.honeypotMessageId = panel.id;
    saveData();
  }
  await interaction.reply({
    components: [new ContainerBuilder().setAccentColor(BRAND_COLOR).addTextDisplayComponents(
      new TextDisplayBuilder().setContent(`## Honeypot configured\n${channel} is ${enabled ? "enabled" : "saved but disabled"}.\nAction: **${data.settings.honeypotAction || "ban"}** · ${data.settings.honeypotDeleteMessage ? "messages deleted" : "messages kept"}.`)
    )],
    flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
  });
}

function honeypotDraftKey(interaction) {
  return `${interaction.guild.id}:${interaction.user.id}`;
}

function honeypotActionLabel(action) {
  return {
    ban: "Ban",
    kick: "Kick",
    timeout: "Timeout (10 min)",
    none: "Log only",
  }[action] || "Ban";
}

function honeypotDraftFromSettings(data) {
  return {
    channelId: data.settings.honeypotChannelId || null,
    enabled: Boolean(data.settings.honeypotEnabled),
    action: data.settings.honeypotAction || (data.settings.honeypotBanEnabled ? "ban" : "none"),
    deleteMessage: data.settings.honeypotDeleteMessage !== false,
  };
}

function honeypotContainer(data) {
  return new ContainerBuilder()
    .setAccentColor(HONEYPOT_COLOR)
    .addSectionComponents(
      new SectionBuilder()
        .addTextDisplayComponents(
          new TextDisplayBuilder().setContent("## DO NOT SEND MESSAGES IN THIS CHANNEL"),
          new TextDisplayBuilder().setContent(HONEYPOT_DESCRIPTION)
        )
        .setButtonAccessory(
          new ButtonBuilder()
            .setCustomId("honeypot_bans_counter")
            .setLabel(`Bans: ${data.settings.honeypotBanCount || 0}`)
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(true)
        )
    )
    .addTextDisplayComponents(new TextDisplayBuilder().setContent("-# Powered by Beacon Bot"));
}

function honeypotSetupContainer(data, draft) {
  const channelText = draft.channelId ? `<#${draft.channelId}>` : "Not selected";
  const deleteText = draft.deleteMessage ? "Delete trigger messages" : "Keep trigger messages";

  const channelSelect = new ChannelSelectMenuBuilder()
    .setCustomId("honeypot_setup_channel")
    .setPlaceholder("Select the honeypot text channel...")
    .setChannelTypes(ChannelType.GuildText)
    .setMinValues(1)
    .setMaxValues(1);

  if (draft.channelId) channelSelect.addDefaultChannels(draft.channelId);

  const enabledSelect = new StringSelectMenuBuilder()
    .setCustomId("honeypot_setup_enabled")
    .setPlaceholder("Protection status")
    .addOptions(
      { label: "Enabled", value: "true", description: "Messages in the channel trigger the honeypot.", default: draft.enabled },
      { label: "Disabled", value: "false", description: "Save the channel but do not punish anyone yet.", default: !draft.enabled }
    );

  const actionSelect = new StringSelectMenuBuilder()
    .setCustomId("honeypot_setup_action")
    .setPlaceholder("Punishment action")
    .addOptions(
      { label: "Ban", value: "ban", description: "Ban users who send messages there.", default: draft.action === "ban" },
      { label: "Kick", value: "kick", description: "Kick users who send messages there.", default: draft.action === "kick" },
      { label: "Timeout (10 minutes)", value: "timeout", description: "Timeout users instead of banning.", default: draft.action === "timeout" },
      { label: "Log only", value: "none", description: "Only delete/log without punishment.", default: draft.action === "none" }
    );

  const deleteSelect = new StringSelectMenuBuilder()
    .setCustomId("honeypot_setup_delete")
    .setPlaceholder("Message cleanup")
    .addOptions(
      { label: "Delete messages", value: "true", description: "Remove the bait message after it triggers.", default: draft.deleteMessage },
      { label: "Keep messages", value: "false", description: "Leave the triggering message visible.", default: !draft.deleteMessage }
    );

  return new ContainerBuilder()
    .setAccentColor(HONEYPOT_COLOR)
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent("## Honeypot Setup\nChoose the protected channel and how Beacon should react."),
      new TextDisplayBuilder().setContent(
        `| Channel Setup | Value |\n| :-- | :-- |\n| Target channel | ${channelText} |\n| Protection | ${draft.enabled ? "Enabled" : "Disabled"} |`
      ),
      new TextDisplayBuilder().setContent(
        `| Moderation | Value |\n| :-- | :-- |\n| User action | ${honeypotActionLabel(draft.action)} |\n| Messages | ${deleteText} |\n| Current bans | ${data.settings.honeypotBanCount || 0} |`
      )
    )
    .addSeparatorComponents(new SeparatorBuilder())
    .addActionRowComponents(
      new ActionRowBuilder().addComponents(channelSelect),
      new ActionRowBuilder().addComponents(enabledSelect),
      new ActionRowBuilder().addComponents(actionSelect),
      new ActionRowBuilder().addComponents(deleteSelect),
      new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId("honeypot_setup_save").setLabel("Save Changes").setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId("honeypot_setup_cancel").setLabel("Cancel").setStyle(ButtonStyle.Secondary)
      )
    );
}

function honeypotNoticeContainer(title, description) {
  return new ContainerBuilder()
    .setAccentColor(HONEYPOT_COLOR)
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(`## ${title}\n${description}`));
}

async function honeypotSetup(interaction, data) {
  const draft = honeypotDraftFromSettings(data);
  honeypotSetupDrafts.set(honeypotDraftKey(interaction), draft);

  await interaction.reply({
    components: [honeypotSetupContainer(data, draft)],
    flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
  });
}

async function honeypotConfigure(interaction, data) {
  const channel = interaction.options.getChannel("channel", true);
  const enabled = interaction.options.getBoolean("enabled", true);
  const action = interaction.options.getString("action");
  const deleteMessage = interaction.options.getBoolean("delete");

  data.settings.honeypotChannelId = channel.id;
  data.settings.honeypotEnabled = enabled;
  if (action) {
    data.settings.honeypotAction = action;
    data.settings.honeypotBanEnabled = action === "ban";
  }
  if (deleteMessage !== null) data.settings.honeypotDeleteMessage = deleteMessage;
  saveData();

  const panel = await channel.send({ components: [honeypotContainer(data)], flags: MessageFlags.IsComponentsV2 }).catch(() => null);
  if (panel) {
    data.settings.honeypotMessageId = panel.id;
    saveData();
  }

  await interaction.reply({
    components: [honeypotNoticeContainer("Honeypot configured", `${channel} is ${enabled ? "enabled" : "saved but disabled"}.\nAction: **${data.settings.honeypotAction || "ban"}** | ${data.settings.honeypotDeleteMessage ? "messages deleted" : "messages kept"}.`)],
    flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
  });
}

async function honeypotDisable(interaction, data) {
  data.settings.honeypotEnabled = false;
  saveData();
  await interaction.reply({
    components: [new ContainerBuilder().setAccentColor(BRAND_COLOR).addTextDisplayComponents(
      new TextDisplayBuilder().setContent(`## Honeypot disabled\n${data.settings.honeypotChannelId ? `<#${data.settings.honeypotChannelId}> remains configured, but no users will be punished.` : "No honeypot channel is configured."}`)
    )],
    flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
  });
}

async function dmcaInfo(interaction) {
  await interaction.reply({
    components: [new ContainerBuilder().setAccentColor(BRAND_COLOR).addTextDisplayComponents(
      new TextDisplayBuilder().setContent(
        "## DMCA and domain verification\nThe DMCA page shown in your screenshot verifies that you control beacon-bot.site.\n\n" +
        "**What to do**\nUse one of DMCA's verification methods: upload their validation file to the website root, add their meta tag to the homepage, create the requested DNS record, or verify by email.\n\n" +
        "**Beacon**\nBeacon does not submit DMCA takedowns automatically. This only explains the official verification step.\n\n" +
        `**Website**\n${DASHBOARD_URL}`
      )
    )],
    flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
  });
}

async function handleHoneypotMessage(message, data) {
  if (!data.settings.honeypotEnabled || !data.settings.honeypotChannelId || message.channel.id !== data.settings.honeypotChannelId) return false;

  const member = message.member || await message.guild.members.fetch(message.author.id).catch(() => null);
  if (data.settings.honeypotDeleteMessage) await message.delete().catch(() => null);

  const action = data.settings.honeypotAction || (data.settings.honeypotBanEnabled ? "ban" : "none");
  let actionDone = false;
  const me = message.guild.members.me;
  const permissions = me?.permissionsIn(message.channel);
  if (action === "ban" && member?.bannable && permissions?.has(PermissionFlagsBits.BanMembers)) {
    actionDone = Boolean(await member.ban({ reason: "Beacon honeypot anti-spam protection" }).then(() => true).catch(() => false));
  } else if (action === "kick" && member?.kickable && permissions?.has(PermissionFlagsBits.KickMembers)) {
    actionDone = Boolean(await member.kick("Beacon honeypot anti-spam protection").then(() => true).catch(() => false));
  } else if (action === "timeout" && member?.moderatable && permissions?.has(PermissionFlagsBits.ModerateMembers)) {
    actionDone = Boolean(await member.timeout(10 * 60 * 1000, "Beacon honeypot anti-spam protection").then(() => true).catch(() => false));
  }

  if (action === "ban" && actionDone) {
    data.settings.honeypotBanCount = (data.settings.honeypotBanCount || 0) + 1;
    saveData();
  }

  if (actionDone) saveData();
  if (data.settings.honeypotMessageId) {
    const panel = await message.channel.messages.fetch(data.settings.honeypotMessageId).catch(() => null);
    if (panel) await panel.edit({ components: [honeypotContainer(data)] }).catch(() => null);
  }

  await log(message.guild, "Honeypot triggered", `${message.author.tag} sent a message in <#${message.channel.id}>. Action: ${action}; ${actionDone ? "completed." : "could not be completed."}`);
  return true;
}

function moderationActionId() {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

function parseDiscordUserId(value) {
  const match = String(value || "").match(/\d{17,22}/);
  return match ? match[0] : null;
}

function moderationActionTitle(type) {
  return { unban: "Unban", timeout: "Timeout", untimeout: "Remove timeout", kick: "Kick", tempban: "Tempban", softban: "Softban" }[type] || "Ban";
}

function moderationDmEmbed(type, guild, reason, duration = 0) {
  const title = { ban: "You were banned", tempban: "You were temporarily banned", softban: "You were kicked", timeout: "You were timed out", kick: "You were kicked", warn: "You received a warning" }[type] || "Moderation notice";
  const detail = {
    timeout: `Your timeout lasts **${Math.ceil(duration / 60)} minute(s)**.`,
    kick: "You were removed from the server. You can rejoin with a new invite.",
    softban: "You were removed from the server and your recent messages were deleted. You can rejoin with a new invite.",
    tempban: `Your ban ends automatically in **${formatDuration(duration)}**.`,
    warn: `This is warning **#${duration}** on your record in this server. Please follow the server rules.`,
  }[type] || "You can no longer participate in this server.";
  const icon = guild.iconURL({ extension: "png", size: 128 });
  const embed = new EmbedBuilder().setColor(type === "ban" ? Colors.Red : BRAND_COLOR).setAuthor({ name: "Beacon Moderation", iconURL: BRAND_THUMBNAIL_URL }).setTitle(title).setDescription(`A moderator took action in **${guild.name}**.\n\n${detail}\n**Reason:** ${String(reason || "No reason provided.").slice(0, 500)}`).setFooter({ text: "Beacon · Community OS" }).setTimestamp();
  if (icon) embed.setThumbnail(icon);
  return embed;
}

async function sendModerationDm(userId, guild, type, reason, duration = 0) {
  const user = await client.users.fetch(userId).catch(() => null);
  if (!user) return false;
  const sent = Boolean(await user.send(withBrandFiles({ embeds: [moderationDmEmbed(type, guild, reason, duration)] })).then(() => true).catch(() => false));
  if (sent) await sendAuditLog(guild, "Moderation DM sent", `Beacon sent a ${type} notification to <@${userId}>. Reason: ${reason || "No reason provided."}`, `dm-${type}-${userId}.txt`).catch(() => null);
  return sent;
}

async function sendAutomodWarningDm(message, duration, timeoutApplied = true, alreadyTimedOut = false) {
  const guild = message.guild;
  const icon = guild.iconURL({ extension: "png", size: 128 });
  const embed = new EmbedBuilder().setColor(Colors.Red).setAuthor({ name: "Beacon Automod", iconURL: BRAND_THUMBNAIL_URL }).setTitle("Automod warning").setDescription(`Your message in **${guild.name}** was removed.\n\nYou have been timed out for **${duration} seconds**. Please stop sending the content that triggered Automod. Further violations can extend the timeout or lead to stronger action.`).setFooter({ text: "Beacon · Community OS" }).setTimestamp();
  if (icon) embed.setThumbnail(icon);
  const status = timeoutApplied ? `You have been timed out for **${duration} seconds**.` : alreadyTimedOut ? "Your existing timeout is still active." : "The message was removed, but Beacon could not apply the timeout because of a permission or hierarchy limit.";
  embed.setDescription(`Your message in **${guild.name}** was removed.\n\n${status}\nPlease stop sending the content that triggered Automod. Further violations can extend the timeout or lead to stronger action.`);
  const sent = Boolean(await message.author.send(withBrandFiles({ embeds: [embed] })).then(() => true).catch(() => false));
  if (sent) await sendAuditLog(guild, "Automod DM sent", `Automod warned ${message.author.tag} after removing a message in #${message.channel.name}. Timeout: ${duration}s.`, `automod-dm-${message.author.id}.txt`).catch(() => null);
  return sent;
}

function moderationConfirmContainer(action) {
  const title = moderationActionTitle(action.type);
  const details = [
    `**Target**\n<@${action.targetId}>`,
    `**User ID**\n\`${action.targetId}\``,
    `**Reason**\n${action.reason || "No reason provided."}`,
  ];

  if (action.type === "tempban") {
    details.push(`**Ban length**\n${formatDuration(action.duration)}`);
  }
  if (["ban", "tempban", "softban"].includes(action.type)) {
    details.push(`**Delete messages**\n${action.deleteMessageDays} day(s)`);
  }
  if (action.type === "timeout") {
    details.push(`**Duration**\n${Math.ceil(action.duration / 60)} minute(s)`);
  }
  if (["ban", "tempban", "softban", "timeout", "kick"].includes(action.type)) {
    details.push(`**DM notification**\n${action.dmNotify ? "Enabled" : "Disabled"}`);
  }
  return new ContainerBuilder()
    .setAccentColor(["ban", "tempban", "softban"].includes(action.type) ? Colors.Red : BRAND_COLOR)
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(`## Confirm ${title}\n${details.join("\n\n")}`)
    )
    .addActionRowComponents(new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`mod_action_confirm:${action.id}`).setLabel("Confirm").setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId(`mod_action_cancel:${action.id}`).setLabel("Cancel").setStyle(ButtonStyle.Danger)
    ))
    .addTextDisplayComponents(new TextDisplayBuilder().setContent("-# This confirmation expires in 10 minutes. Nothing happens until you confirm."));
}

function moderationResultContainer(title, description, success = true) {
  return new ContainerBuilder()
    .setAccentColor(success ? BRAND_COLOR : Colors.Red)
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(`## ${title}\n${description}`));
}

async function ensureModerationPermissions(interaction, type = "ban") {
  const [permission, label] = type === "kick" ? [PermissionFlagsBits.KickMembers, "Kick Members"]
    : ["timeout", "untimeout", "warn"].includes(type) ? [PermissionFlagsBits.ModerateMembers, "Moderate Members"]
    : [PermissionFlagsBits.BanMembers, "Ban Members"];
  if (!interaction.memberPermissions?.has(permission)) {
    await interaction.reply({
      components: [moderationResultContainer("Permission missing", `You need **${label}** to use this command.`, false)],
      flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
    });
    return false;
  }

  const botMember = interaction.guild.members.me || await interaction.guild.members.fetchMe().catch(() => null);
  if (!botMember?.permissions.has(permission)) {
    await interaction.reply({
      components: [moderationResultContainer("Bot permission missing", `Beacon needs **${label}** before it can perform this action.`, false)],
      flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
    });
    return false;
  }

  return true;
}

async function prepareModerationAction(interaction, type, targetId, reason, deleteMessageDays = 0, duration = 600, dmNotify = true) {
  if (!await ensureModerationPermissions(interaction, type)) return;
  if (!targetId) {
    await interaction.reply({
      components: [moderationResultContainer("Invalid user ID", "Send a valid Discord user ID with 17-22 digits.", false)],
      flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
    });
    return;
  }
  if (targetId === interaction.user.id) {
    await interaction.reply({
      components: [moderationResultContainer("Action blocked", "You cannot target yourself with this command.", false)],
      flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
    });
    return;
  }
  if (targetId === interaction.client.user.id) {
    await interaction.reply({
      components: [moderationResultContainer("Action blocked", "Beacon cannot target itself.", false)],
      flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
    });
    return;
  }

  if (["ban", "tempban", "softban"].includes(type)) {
    const member = await interaction.guild.members.fetch(targetId).catch(() => null);
    if (member && !member.bannable) {
      await interaction.reply({
        components: [moderationResultContainer("Cannot ban user", "That member is above Beacon in the role hierarchy or otherwise cannot be banned.", false)],
        flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
      });
      return;
    }
  }
  if (type === "timeout") {
    const member = await interaction.guild.members.fetch(targetId).catch(() => null);
    if (!member || !member.moderatable) {
      await interaction.reply({ components: [moderationResultContainer("Cannot timeout user", "That member is above Beacon in the role hierarchy or cannot be moderated.", false)], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral });
      return;
    }
  }
  if (type === "kick" || type === "untimeout") {
    const member = await interaction.guild.members.fetch(targetId).catch(() => null);
    const problem = !member ? "That user is not a member of this server."
      : type === "kick" && !member.kickable ? "That member is above Beacon in the role hierarchy or cannot be kicked."
      : type === "untimeout" && !member.moderatable ? "That member is above Beacon in the role hierarchy or cannot be moderated."
      : type === "untimeout" && !member.isCommunicationDisabled() ? "That member is not timed out."
      : null;
    if (problem) {
      await interaction.reply({ components: [moderationResultContainer(`Cannot ${moderationActionTitle(type).toLowerCase()}`, problem, false)], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral });
      return;
    }
  }

  const id = moderationActionId();
  const action = {
    id,
    type,
    guildId: interaction.guild.id,
    moderatorId: interaction.user.id,
    targetId,
    reason: String(reason || "No reason provided.").slice(0, 512),
    deleteMessageDays: Math.max(0, Math.min(7, Number(deleteMessageDays) || 0)),
    duration: Math.max(10, Math.min(type === "tempban" ? 365 * 86400 : 2419200, Number(duration) || 600)),
    dmNotify: dmNotify !== false,
    createdAt: Date.now(),
  };

  pendingModerationActions.set(id, action);
  setTimeout(() => pendingModerationActions.delete(id), 10 * 60_000).unref?.();

  await interaction.reply({
    components: [moderationConfirmContainer(action)],
    flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
  });
}

async function banCommand(interaction) {
  const user = interaction.options.getUser("user", true);
  const reason = interaction.options.getString("reason") || `Banned by ${interaction.user.tag}`;
  const deleteMessageDays = interaction.options.getInteger("delete_days") || 0;
  await prepareModerationAction(interaction, "ban", user.id, reason, deleteMessageDays, 0, interaction.options.getBoolean("dm"));
}

async function banIdCommand(interaction) {
  const targetId = parseDiscordUserId(interaction.options.getString("user_id", true));
  const reason = interaction.options.getString("reason") || `Banned by ${interaction.user.tag}`;
  const deleteMessageDays = interaction.options.getInteger("delete_days") || 0;
  await prepareModerationAction(interaction, "ban", targetId, reason, deleteMessageDays, 0, interaction.options.getBoolean("dm"));
}

async function timeoutCommand(interaction) {
  const user = interaction.options.getUser("user", true);
  const duration = interaction.options.getInteger("duration", true);
  const reason = interaction.options.getString("reason") || `Timed out by ${interaction.user.tag}`;
  await prepareModerationAction(interaction, "timeout", user.id, reason, 0, duration, interaction.options.getBoolean("dm"));
}

async function unbanCommand(interaction) {
  const user = interaction.options.getUser("user", true);
  const reason = interaction.options.getString("reason") || `Unbanned by ${interaction.user.tag}`;
  await prepareModerationAction(interaction, "unban", user.id, reason, 0);
}

async function unbanIdCommand(interaction) {
  const targetId = parseDiscordUserId(interaction.options.getString("user_id", true));
  const reason = interaction.options.getString("reason") || `Unbanned by ${interaction.user.tag}`;
  await prepareModerationAction(interaction, "unban", targetId, reason, 0);
}

async function confirmModerationAction(interaction, id) {
  const action = pendingModerationActions.get(id);
  if (!action) {
    await interaction.reply({
      components: [moderationResultContainer("Confirmation expired", "Run the command again if you still want to do this.", false)],
      flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
    });
    return;
  }
  if (action.guildId !== interaction.guild.id || action.moderatorId !== interaction.user.id) {
    await interaction.reply({
      components: [moderationResultContainer("Not your confirmation", "Only the moderator who started this action can confirm it.", false)],
      flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
    });
    return;
  }
  if (!await ensureModerationPermissions(interaction, action.type)) return;

  pendingModerationActions.delete(id);
  await interaction.deferUpdate();

  try {
    if (action.type === "ban") {
      await interaction.guild.members.ban(action.targetId, {
        reason: action.reason,
        deleteMessageSeconds: action.deleteMessageDays * 24 * 60 * 60,
      });
      await interaction.editReply({
        components: [moderationResultContainer("User banned", `<@${action.targetId}> was banned.\nReason: ${action.reason}`)],
        flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
      });
      if (action.dmNotify) await sendModerationDm(action.targetId, interaction.guild, "ban", action.reason);
      await log(interaction.guild, "User banned", `${interaction.user.tag} banned ${action.targetId}. Reason: ${action.reason}`);
      return;
    }

    if (action.type === "timeout") {
      const member = await interaction.guild.members.fetch(action.targetId);
      await member.timeout(action.duration * 1000, action.reason);
      await interaction.editReply({ components: [moderationResultContainer("User timed out", `<@${action.targetId}> was timed out for **${Math.ceil(action.duration / 60)} minute(s)**.\nReason: ${action.reason}`)], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral });
      if (action.dmNotify) await sendModerationDm(action.targetId, interaction.guild, "timeout", action.reason, action.duration);
      await log(interaction.guild, "User timed out", `${interaction.user.tag} timed out ${action.targetId} for ${action.duration}s. Reason: ${action.reason}`);
      return;
    }

    if (action.type === "tempban" || action.type === "softban") {
      // DM first: after the ban the bot may no longer share a server with the user.
      if (action.dmNotify) await sendModerationDm(action.targetId, interaction.guild, action.type, action.reason, action.duration);
      await interaction.guild.members.ban(action.targetId, { reason: action.reason, deleteMessageSeconds: action.deleteMessageDays * 86400 });
      if (action.type === "softban") {
        await interaction.guild.members.unban(action.targetId, "Softban: immediate unban");
        await interaction.editReply({ components: [moderationResultContainer("User softbanned", `<@${action.targetId}> was removed and their messages from the last ${action.deleteMessageDays} day(s) were deleted. They can rejoin.\nReason: ${action.reason}`)], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral });
        await log(interaction.guild, "User softbanned", `${interaction.user.tag} softbanned ${action.targetId}. Reason: ${action.reason}`);
        return;
      }
      const data = guildData(interaction.guild.id);
      data.tempbans[action.targetId] = { until: Date.now() + action.duration * 1000, reason: action.reason, moderatorId: interaction.user.id };
      saveData();
      scheduleTempban(interaction.guild, action.targetId);
      await interaction.editReply({ components: [moderationResultContainer("User tempbanned", `<@${action.targetId}> is banned until <t:${unix(data.tempbans[action.targetId].until)}:f>.\nReason: ${action.reason}`)], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral });
      await log(interaction.guild, "User tempbanned", `${interaction.user.tag} tempbanned ${action.targetId} for ${formatDuration(action.duration)}. Reason: ${action.reason}`);
      return;
    }

    if (action.type === "kick") {
      const member = await interaction.guild.members.fetch(action.targetId);
      // DM first: after the kick the bot may no longer share a server with the user.
      if (action.dmNotify) await sendModerationDm(action.targetId, interaction.guild, "kick", action.reason);
      await member.kick(action.reason);
      await interaction.editReply({ components: [moderationResultContainer("User kicked", `<@${action.targetId}> was kicked.\nReason: ${action.reason}`)], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral });
      await log(interaction.guild, "User kicked", `${interaction.user.tag} kicked ${action.targetId}. Reason: ${action.reason}`);
      return;
    }

    if (action.type === "untimeout") {
      const member = await interaction.guild.members.fetch(action.targetId);
      await member.timeout(null, action.reason);
      await interaction.editReply({ components: [moderationResultContainer("Timeout removed", `<@${action.targetId}> can talk again.\nReason: ${action.reason}`)], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral });
      await log(interaction.guild, "Timeout removed", `${interaction.user.tag} removed the timeout of ${action.targetId}. Reason: ${action.reason}`);
      return;
    }

    await interaction.guild.members.unban(action.targetId, action.reason);
    const unbanData = guildData(interaction.guild.id);
    if (unbanData.tempbans[action.targetId]) {
      delete unbanData.tempbans[action.targetId];
      cancelTask(`tempban:${interaction.guild.id}:${action.targetId}`);
      saveData();
    }
    await interaction.editReply({
      components: [moderationResultContainer("User unbanned", `<@${action.targetId}> was unbanned.\nReason: ${action.reason}`)],
      flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
    });
    await log(interaction.guild, "User unbanned", `${interaction.user.tag} unbanned ${action.targetId}. Reason: ${action.reason}`);
  } catch (err) {
    await interaction.editReply({
      components: [moderationResultContainer("Action failed", err?.message || "Discord rejected the moderation action.", false)],
      flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
    }).catch(() => null);
  }
}

async function cancelModerationAction(interaction, id) {
  const action = pendingModerationActions.get(id);
  if (!action) {
    await interaction.reply({
      components: [moderationResultContainer("Confirmation expired", "There is nothing left to cancel.", false)],
      flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
    });
    return;
  }
  if (action.moderatorId !== interaction.user.id) {
    await interaction.reply({
      components: [moderationResultContainer("Not your confirmation", "Only the moderator who started this action can cancel it.", false)],
      flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
    });
    return;
  }

  pendingModerationActions.delete(id);
  await interaction.update({
    components: [moderationResultContainer("Action cancelled", "No moderation action was performed.", false)],
    flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
  });
}

async function kickCommand(interaction) {
  const user = interaction.options.getUser("user", true);
  const reason = interaction.options.getString("reason") || `Kicked by ${interaction.user.tag}`;
  await prepareModerationAction(interaction, "kick", user.id, reason, 0, 0, interaction.options.getBoolean("dm"));
}

async function untimeoutCommand(interaction) {
  const user = interaction.options.getUser("user", true);
  const reason = interaction.options.getString("reason") || `Timeout removed by ${interaction.user.tag}`;
  await prepareModerationAction(interaction, "untimeout", user.id, reason, 0);
}

function modReply(interaction, title, body, success = true) {
  return interaction.reply({ components: [moderationResultContainer(title, body, success)], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral });
}

async function warnCommand(interaction, data) {
  if (!await ensureModerationPermissions(interaction, "warn")) return;
  const user = interaction.options.getUser("user", true);
  const reason = interaction.options.getString("reason", true).slice(0, 500);
  if (user.bot || user.id === interaction.user.id) return modReply(interaction, "Action blocked", "You cannot warn bots or yourself.", false);
  const list = data.warnings[user.id] = data.warnings[user.id] || [];
  const warning = { id: moderationActionId().slice(-6), reason, moderatorId: interaction.user.id, at: new Date().toISOString() };
  list.push(warning);
  saveData();
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const dmSent = interaction.options.getBoolean("dm") !== false && await sendModerationDm(user.id, interaction.guild, "warn", reason, list.length);
  const punishment = await applyWarnPunishment(interaction.guild, user.id, list.length, data);
  await interaction.editReply({ components: [moderationResultContainer("User warned", `<@${user.id}> now has **${list.length}** warning(s).\nReason: ${reason}\nWarning ID: \`${warning.id}\`${dmSent ? "\nDM sent." : ""}${punishment ? `\n\n${punishment}` : ""}`)], flags: MessageFlags.IsComponentsV2 });
  await log(interaction.guild, "User warned", `${interaction.user.tag} warned ${user.tag} (${user.id}). Total: ${list.length}. Reason: ${reason}`);
}

async function warningsCommand(interaction, data) {
  if (!await ensureModerationPermissions(interaction, "warn")) return;
  const user = interaction.options.getUser("user", true);
  const list = data.warnings[user.id] || [];
  if (!list.length) return modReply(interaction, `Warnings for ${user.username}`, "This user has no warnings.");
  const lines = list.slice(-15).reverse().map((w) => `\`${w.id}\` · <t:${Math.floor(new Date(w.at).getTime() / 1000)}:R> · by <@${w.moderatorId}>\n${w.reason}`);
  await modReply(interaction, `Warnings for ${user.username} (${list.length})`, lines.join("\n\n").slice(0, 3800));
}

async function warnClearCommand(interaction, data) {
  if (!await ensureModerationPermissions(interaction, "warn")) return;
  const user = interaction.options.getUser("user", true);
  const warnId = interaction.options.getString("warn_id");
  const list = data.warnings[user.id] || [];
  if (!list.length) return modReply(interaction, "Nothing to clear", "This user has no warnings.", false);
  if (warnId) {
    const remaining = list.filter((w) => w.id !== warnId.trim());
    if (remaining.length === list.length) return modReply(interaction, "Warning not found", `No warning \`${warnId}\` exists for <@${user.id}>.`, false);
    data.warnings[user.id] = remaining;
  } else {
    delete data.warnings[user.id];
  }
  saveData();
  const removed = warnId ? `warning \`${warnId}\`` : `all ${list.length} warning(s)`;
  await modReply(interaction, "Warnings cleared", `Removed ${removed} from <@${user.id}>.`);
  await log(interaction.guild, "Warnings cleared", `${interaction.user.tag} removed ${removed} from ${user.tag} (${user.id}).`);
}

async function lockCommand(interaction, locked) {
  const channel = interaction.options.getChannel("channel") || interaction.channel;
  const reason = interaction.options.getString("reason") || `${locked ? "Locked" : "Unlocked"} by ${interaction.user.tag}`;
  try {
    await channel.permissionOverwrites.edit(interaction.guild.roles.everyone, { SendMessages: locked ? false : null }, { reason });
  } catch (err) {
    return modReply(interaction, "Action failed", `Beacon needs **Manage Channels** in ${channel}.\n${err?.message || ""}`, false);
  }
  {
    await channel.send({ components: [v2Notice(locked ? "🔒 Channel locked" : "🔓 Channel unlocked", locked ? `Only staff can write here for now.\nReason: ${reason}` : "Everyone can write here again.")], flags: MessageFlags.IsComponentsV2 }).catch(() => null);
  }
  await modReply(interaction, locked ? "Channel locked" : "Channel unlocked", `${channel} is now ${locked ? "locked" : "unlocked"}.`);
  await log(interaction.guild, locked ? "Channel locked" : "Channel unlocked", `${interaction.user.tag} ${locked ? "locked" : "unlocked"} #${channel.name}. Reason: ${reason}`);
}

async function slowmodeCommand(interaction) {
  const channel = interaction.options.getChannel("channel") || interaction.channel;
  const seconds = interaction.options.getInteger("seconds", true);
  try {
    await channel.setRateLimitPerUser(seconds, `Slowmode set by ${interaction.user.tag}`);
  } catch (err) {
    return modReply(interaction, "Action failed", `Beacon needs **Manage Channels** in ${channel}.\n${err?.message || ""}`, false);
  }
  await modReply(interaction, "Slowmode updated", seconds ? `${channel} now has a **${seconds}s** slowmode.` : `Slowmode in ${channel} is off.`);
  await log(interaction.guild, "Slowmode updated", `${interaction.user.tag} set slowmode in #${channel.name} to ${seconds}s.`);
}

async function sayCommand(interaction) {
  const channel = interaction.options.getChannel("channel") || interaction.channel;
  // Slash options are single-line, so "\n" in the text becomes a real line break.
  const text = interaction.options.getString("message", true).replace(/\\n/g, "\n");
  const ping = interaction.options.getBoolean("ping") === true;
  const canPingEveryone = interaction.memberPermissions?.has(PermissionFlagsBits.MentionEveryone);
  const allowedMentions = { parse: ping ? ["users", "roles", ...(canPingEveryone ? ["everyone"] : [])] : [] };
  const sent = await channel.send({ content: text, allowedMentions }).catch(() => null);
  if (!sent) return modReply(interaction, "Could not send", `Beacon cannot send messages in ${channel}.`, false);
  await modReply(interaction, "Message sent", `Sent in ${channel}. [Jump to message](${sent.url})`);
  await log(interaction.guild, "Say used", `${interaction.user.tag} sent a message as Beacon in #${channel.name}: ${text.slice(0, 200)}`);
}

// ---------- Giveaways ----------

const giveawayTimers = new Map();
const giveawayRefreshTimers = new Map();
const MAX_TIMER_MS = 2_147_483_647;
const GIVEAWAY_COLOR = 0xff3d7f;

function parseDuration(input) {
  const text = String(input || "").toLowerCase().replace(/\s+/g, "");
  if (!/^(\d+[smhdw])+$/.test(text)) return null;
  const units = { s: 1, m: 60, h: 3600, d: 86400, w: 604800 };
  let seconds = 0;
  for (const [, value, unit] of text.matchAll(/(\d+)([smhdw])/g)) seconds += Number(value) * units[unit];
  return seconds;
}

function formatDuration(totalSeconds) {
  let rest = Math.max(0, Math.round(totalSeconds));
  const parts = [];
  for (const [unit, size] of [["d", 86400], ["h", 3600], ["m", 60], ["s", 1]]) {
    if (rest >= size) { parts.push(`${Math.floor(rest / size)}${unit}`); rest %= size; }
  }
  return parts.slice(0, 2).join(" ") || "0s";
}

function isGiveawayActive(gw) {
  return gw.status === "open" || gw.status === "paused";
}

function giveawayContainer(gw) {
  const endUnix = Math.floor(new Date(gw.endsAt).getTime() / 1000);
  const requirements = [
    gw.requiredRoleId && `• Role <@&${gw.requiredRoleId}> required`,
    gw.minAccountAgeDays && `• Account older than **${gw.minAccountAgeDays} days**`,
    gw.bonusRoleId && `• <@&${gw.bonusRoleId}> gets **2x** entries`,
  ].filter(Boolean);
  const state = gw.status === "open"
    ? `**Ends:** <t:${endUnix}:R> (<t:${endUnix}:f>)`
    : gw.status === "paused"
      ? `**⏸️ Paused** · ${formatDuration(gw.pausedRemainingMs / 1000)} left when resumed`
    : gw.status === "cancelled"
      ? "**Giveaway cancelled**"
      : `**Ended:** <t:${endUnix}:R>\n**Winner${gw.winners.length === 1 ? "" : "s"}:** ${gw.winners.length ? gw.winners.map((id) => `<@${id}>`).join(", ") : "No valid entries"}`;
  const body = new TextDisplayBuilder().setContent([
    `# 🎉 ${gw.prize}`,
    gw.description || "",
    "",
    state,
    `**Hosted by:** <@${gw.hostId}>`,
    `**Winners:** ${gw.winnerCount} · **Entries:** ${gw.entries.length}`,
    requirements.length ? `\n**Requirements**\n${requirements.join("\n")}` : "",
  ].filter((line) => line !== null).join("\n").replace(/\n{3,}/g, "\n\n"));
  const container = new ContainerBuilder().setAccentColor({ open: GIVEAWAY_COLOR, paused: 0xffb800 }[gw.status] || 0x5c5f66);
  if (gw.thumbnail) {
    container.addSectionComponents(new SectionBuilder().addTextDisplayComponents(body)
      .setThumbnailAccessory(new ThumbnailBuilder().setURL(gw.thumbnail).setDescription(gw.prize.slice(0, 100))));
  } else {
    container.addTextDisplayComponents(body);
  }
  return container
    .addSeparatorComponents(new SeparatorBuilder().setDivider(true))
    .addActionRowComponents(new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`giveaway_join:${gw.id}`).setLabel({ open: "🎉 Join / Leave", paused: "⏸️ Paused" }[gw.status] || "Giveaway ended").setStyle(ButtonStyle.Success).setDisabled(gw.status !== "open")
    ))
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(`-# Giveaway ID: ${gw.id} · Click again to leave.`));
}

async function giveawayMessage(guild, gw) {
  const channel = guild.channels.cache.get(gw.channelId);
  return channel?.messages.fetch(gw.messageId).catch(() => null) || null;
}

async function refreshGiveawayMessage(guild, gw) {
  const message = await giveawayMessage(guild, gw);
  await message?.edit({ components: [giveawayContainer(gw)], flags: MessageFlags.IsComponentsV2 }).catch(() => null);
  return message;
}

// Busy giveaways get many clicks; edit the public message at most every 5s.
function queueGiveawayRefresh(guild, gw) {
  if (giveawayRefreshTimers.has(gw.id)) return;
  const timer = setTimeout(() => {
    giveawayRefreshTimers.delete(gw.id);
    refreshGiveawayMessage(guild, gw);
  }, 5_000);
  timer.unref?.();
  giveawayRefreshTimers.set(gw.id, timer);
}

function scheduleGiveaway(guild, gw) {
  clearTimeout(giveawayTimers.get(gw.id));
  const delay = new Date(gw.endsAt).getTime() - Date.now();
  // setTimeout overflows past ~24.8 days, so long giveaways re-arm in chunks.
  const timer = setTimeout(() => {
    giveawayTimers.delete(gw.id);
    if (gw.status !== "open") return;
    if (new Date(gw.endsAt).getTime() > Date.now() + 1000) return scheduleGiveaway(guild, gw);
    endGiveaway(guild, gw).catch((err) => console.error(`[giveaway] Failed to end ${gw.id}: ${err.message}`));
  }, Math.max(0, Math.min(delay, MAX_TIMER_MS)));
  timer.unref?.();
  giveawayTimers.set(gw.id, timer);
}

function scheduleExistingGiveaways() {
  for (const guild of client.guilds.cache.values()) {
    for (const gw of Object.values(guildData(guild.id).giveaways)) if (gw.status === "open") scheduleGiveaway(guild, gw);
  }
}

// Weighted draw: bonus-role entrants appear twice in the pool. Winners must still be in the server.
async function drawGiveawayWinners(guild, gw, count, exclude = []) {
  const excluded = new Set(exclude);
  const pool = [...gw.entries, ...gw.bonusEntries.filter((id) => gw.entries.includes(id))].filter((id) => !excluded.has(id));
  const winners = [];
  while (winners.length < count && pool.length) {
    const id = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
    if (winners.includes(id)) continue;
    if (await guild.members.fetch(id).catch(() => null)) winners.push(id);
  }
  return winners;
}

async function announceGiveawayWinners(guild, gw, winners, reroll = false) {
  const message = await giveawayMessage(guild, gw);
  const channel = guild.channels.cache.get(gw.channelId);
  const text = winners.length
    ? `🎉 ${reroll ? "New winner" : "Congratulations"} ${winners.map((id) => `<@${id}>`).join(", ")}! You won **${gw.prize}**.\nHosted by <@${gw.hostId}>.`
    : `No valid entries for **${gw.prize}**, so nobody won.`;
  const payload = { components: [v2Notice(reroll ? "Giveaway rerolled" : "Giveaway ended", text, GIVEAWAY_COLOR)], flags: MessageFlags.IsComponentsV2, allowedMentions: { users: winners } };
  await (message ? message.reply(payload) : channel?.send(payload))?.catch(() => null);
  for (const id of winners) {
    const user = await client.users.fetch(id).catch(() => null);
    await user?.send({ components: [v2Notice("You won a giveaway! 🎉", `You won **${gw.prize}** in **${guild.name}**.\nContact <@${gw.hostId}> to claim your prize.${message ? `\n[Jump to giveaway](${message.url})` : ""}`, GIVEAWAY_COLOR)], flags: MessageFlags.IsComponentsV2 }).catch(() => null);
  }
}

async function endGiveaway(guild, gw) {
  if (!isGiveawayActive(gw)) return;
  gw.status = "ended";
  gw.endsAt = new Date(Math.min(Date.now(), new Date(gw.endsAt).getTime())).toISOString();
  clearTimeout(giveawayTimers.get(gw.id));
  giveawayTimers.delete(gw.id);
  gw.winners = await drawGiveawayWinners(guild, gw, gw.winnerCount);
  saveData();
  await refreshGiveawayMessage(guild, gw);
  await announceGiveawayWinners(guild, gw, gw.winners);
  await log(guild, "Giveaway ended", `Giveaway ${gw.id} (${gw.prize}) ended with ${gw.entries.length} entries. Winners: ${gw.winners.join(", ") || "none"}.`);
}

function findGiveaway(interaction, data) {
  const id = interaction.options.getString("giveaway_id", true).trim();
  return data.giveaways[id] || Object.values(data.giveaways).find((gw) => gw.messageId === id) || null;
}

async function giveawayStart(interaction, data) {
  const seconds = parseDuration(interaction.options.getString("duration", true));
  if (!seconds || seconds < 30 || seconds > 60 * 86400) {
    return modReply(interaction, "Invalid duration", "Use a duration like `30m`, `2h`, `1d12h` or `1w`. Minimum 30s, maximum 60 days.", false);
  }
  const thumbnail = interaction.options.getString("thumbnail") || "";
  if (thumbnail && !/^https:\/\//i.test(thumbnail)) return modReply(interaction, "Invalid thumbnail", "The thumbnail must be an HTTPS image URL.", false);
  const channel = interaction.options.getChannel("channel") || interaction.channel;
  const id = `gw_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  const gw = {
    id,
    prize: interaction.options.getString("prize", true).slice(0, 200),
    description: (interaction.options.getString("description") || "").slice(0, 1000),
    thumbnail,
    winnerCount: interaction.options.getInteger("winners") || 1,
    requiredRoleId: interaction.options.getRole("required_role")?.id || null,
    bonusRoleId: interaction.options.getRole("bonus_role")?.id || null,
    minAccountAgeDays: interaction.options.getInteger("min_account_age") || 0,
    hostId: interaction.user.id,
    channelId: channel.id,
    messageId: null,
    entries: [],
    bonusEntries: [],
    winners: [],
    status: "open",
    createdAt: new Date().toISOString(),
    endsAt: new Date(Date.now() + seconds * 1000).toISOString(),
  };
  const message = await channel.send({ components: [giveawayContainer(gw)], flags: MessageFlags.IsComponentsV2 }).catch(() => null);
  if (!message) return modReply(interaction, "Could not post giveaway", `Beacon cannot send messages in ${channel}.`, false);
  gw.messageId = message.id;
  data.giveaways[id] = gw;
  saveData();
  scheduleGiveaway(interaction.guild, gw);
  await modReply(interaction, "Giveaway started", `**${gw.prize}** is live in ${channel}.\nID: \`${id}\``);
  await log(interaction.guild, "Giveaway started", `${interaction.user.tag} started giveaway ${id} (${gw.prize}) in #${channel.name}.`);
}

async function giveawayCommand(interaction, data) {
  const sub = interaction.options.getSubcommand();
  if (sub === "start") return giveawayStart(interaction, data);

  if (sub === "list") {
    const active = Object.values(data.giveaways).filter(isGiveawayActive);
    if (!active.length) return modReply(interaction, "Active giveaways", "There are no running giveaways.");
    const lines = active.map((gw) => `\`${gw.id}\` · **${gw.prize}** · <#${gw.channelId}> · ${gw.entries.length} entries · ${gw.status === "paused" ? "⏸️ paused" : `ends <t:${Math.floor(new Date(gw.endsAt).getTime() / 1000)}:R>`}`);
    return modReply(interaction, `Active giveaways (${active.length})`, lines.join("\n").slice(0, 3800));
  }

  const gw = findGiveaway(interaction, data);
  if (!gw) return modReply(interaction, "Giveaway not found", "Check the giveaway ID in the footer of the giveaway message.", false);

  if (sub === "end") {
    if (!isGiveawayActive(gw)) return modReply(interaction, "Already finished", "This giveaway is not running anymore.", false);
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    await endGiveaway(interaction.guild, gw);
    return interaction.editReply({ components: [moderationResultContainer("Giveaway ended", `**${gw.prize}** was ended early.`)], flags: MessageFlags.IsComponentsV2 });
  }

  if (sub === "reroll") {
    if (gw.status !== "ended") return modReply(interaction, "Cannot reroll", "Only ended giveaways can be rerolled.", false);
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const count = interaction.options.getInteger("winners") || 1;
    const winners = await drawGiveawayWinners(interaction.guild, gw, count, gw.winners);
    gw.winners.push(...winners);
    saveData();
    await refreshGiveawayMessage(interaction.guild, gw);
    await announceGiveawayWinners(interaction.guild, gw, winners, true);
    await log(interaction.guild, "Giveaway rerolled", `${interaction.user.tag} rerolled ${gw.id}. New winners: ${winners.join(", ") || "none"}.`);
    return interaction.editReply({ components: [moderationResultContainer("Giveaway rerolled", winners.length ? `New winner(s): ${winners.map((id) => `<@${id}>`).join(", ")}` : "No eligible entries left.", Boolean(winners.length))], flags: MessageFlags.IsComponentsV2 });
  }

  if (sub === "cancel") {
    if (!isGiveawayActive(gw)) return modReply(interaction, "Already finished", "This giveaway is not running anymore.", false);
    gw.status = "cancelled";
    clearTimeout(giveawayTimers.get(gw.id));
    giveawayTimers.delete(gw.id);
    saveData();
    await refreshGiveawayMessage(interaction.guild, gw);
    await log(interaction.guild, "Giveaway cancelled", `${interaction.user.tag} cancelled giveaway ${gw.id} (${gw.prize}).`);
    return modReply(interaction, "Giveaway cancelled", `**${gw.prize}** was cancelled. Nobody wins.`);
  }

  if (sub === "edit") return giveawayEdit(interaction, gw);

  if (sub === "pause") {
    if (gw.status !== "open") return modReply(interaction, "Cannot pause", "Only running giveaways can be paused.", false);
    gw.status = "paused";
    gw.pausedRemainingMs = Math.max(0, new Date(gw.endsAt).getTime() - Date.now());
    clearTimeout(giveawayTimers.get(gw.id));
    giveawayTimers.delete(gw.id);
    saveData();
    await refreshGiveawayMessage(interaction.guild, gw);
    await log(interaction.guild, "Giveaway paused", `${interaction.user.tag} paused giveaway ${gw.id} (${gw.prize}).`);
    return modReply(interaction, "Giveaway paused", `**${gw.prize}** is paused with ${formatDuration(gw.pausedRemainingMs / 1000)} left. Nobody can join until you use \`/giveaway resume\`.`);
  }

  if (sub === "resume") {
    if (gw.status !== "paused") return modReply(interaction, "Cannot resume", "This giveaway is not paused.", false);
    gw.status = "open";
    gw.endsAt = new Date(Date.now() + (gw.pausedRemainingMs || 0)).toISOString();
    delete gw.pausedRemainingMs;
    saveData();
    scheduleGiveaway(interaction.guild, gw);
    await refreshGiveawayMessage(interaction.guild, gw);
    await log(interaction.guild, "Giveaway resumed", `${interaction.user.tag} resumed giveaway ${gw.id} (${gw.prize}).`);
    return modReply(interaction, "Giveaway resumed", `**${gw.prize}** is running again and ends <t:${Math.floor(new Date(gw.endsAt).getTime() / 1000)}:R>.`);
  }

  if (sub === "delete") {
    clearTimeout(giveawayTimers.get(gw.id));
    giveawayTimers.delete(gw.id);
    const message = await giveawayMessage(interaction.guild, gw);
    await message?.delete().catch(() => null);
    delete data.giveaways[gw.id];
    saveData();
    await log(interaction.guild, "Giveaway deleted", `${interaction.user.tag} deleted giveaway ${gw.id} (${gw.prize}).`);
    return modReply(interaction, "Giveaway deleted", `**${gw.prize}** and its message were deleted.`);
  }

  if (sub === "entries") {
    const preview = gw.entries.slice(-40).map((id) => `<@${id}>`).join(" ");
    return modReply(interaction, `Entries for ${gw.prize}`, `**${gw.entries.length}** entries (${gw.bonusEntries.filter((id) => gw.entries.includes(id)).length} with bonus).\n\n${preview || "No entries yet."}`.slice(0, 3800));
  }
}

async function giveawayEdit(interaction, gw) {
  if (!isGiveawayActive(gw)) return modReply(interaction, "Cannot edit", "Only running or paused giveaways can be edited.", false);
  const opt = interaction.options;
  const changes = [];

  const durationText = opt.getString("duration");
  const addTimeText = opt.getString("add_time");
  for (const [text, label] of [[durationText, "duration"], [addTimeText, "add_time"]]) {
    if (text && !parseDuration(text)) return modReply(interaction, "Invalid time", `\`${label}\` must look like \`30m\`, \`2h\`, \`1d12h\` or \`1w\`.`, false);
  }
  const thumbnail = opt.getString("thumbnail");
  if (thumbnail && thumbnail !== "none" && !/^https:\/\//i.test(thumbnail)) return modReply(interaction, "Invalid thumbnail", "Use an HTTPS image URL, or `none` to remove it.", false);

  // Remaining time is either from now (duration) or added on top (add_time); paused giveaways keep it frozen.
  if (durationText || addTimeText) {
    const remainingMs = gw.status === "paused" ? gw.pausedRemainingMs : new Date(gw.endsAt).getTime() - Date.now();
    const newRemainingMs = durationText ? parseDuration(durationText) * 1000 : remainingMs + parseDuration(addTimeText) * 1000;
    if (newRemainingMs < 30_000 || newRemainingMs > 60 * 86_400_000) return modReply(interaction, "Invalid time", "The remaining time must be between 30 seconds and 60 days.", false);
    if (gw.status === "paused") gw.pausedRemainingMs = newRemainingMs;
    else gw.endsAt = new Date(Date.now() + newRemainingMs).toISOString();
    changes.push(`time left: ${formatDuration(newRemainingMs / 1000)}`);
  }

  const prize = opt.getString("prize");
  if (prize) { gw.prize = prize.slice(0, 200); changes.push("prize"); }
  const description = opt.getString("description");
  if (description) { gw.description = description === "none" ? "" : description.slice(0, 1000); changes.push("description"); }
  const winners = opt.getInteger("winners");
  if (winners) { gw.winnerCount = winners; changes.push(`winners: ${winners}`); }
  if (thumbnail) { gw.thumbnail = thumbnail === "none" ? "" : thumbnail; changes.push("thumbnail"); }
  const requiredRole = opt.getRole("required_role");
  if (requiredRole) { gw.requiredRoleId = requiredRole.id; changes.push(`required role: ${requiredRole}`); }
  const bonusRole = opt.getRole("bonus_role");
  if (bonusRole) {
    gw.bonusRoleId = bonusRole.id;
    // Re-check who already joined, so the bonus always matches the current role.
    const members = await Promise.all(gw.entries.map((id) => interaction.guild.members.fetch(id).catch(() => null)));
    gw.bonusEntries = members.filter((m) => m?.roles.cache.has(bonusRole.id)).map((m) => m.id);
    changes.push(`bonus role: ${bonusRole}`);
  }
  const minAge = opt.getInteger("min_account_age");
  if (minAge !== null) { gw.minAccountAgeDays = minAge; changes.push(minAge ? `min account age: ${minAge} days` : "min account age removed"); }
  if (opt.getBoolean("clear_requirements")) {
    gw.requiredRoleId = null;
    gw.bonusRoleId = null;
    gw.bonusEntries = [];
    gw.minAccountAgeDays = 0;
    changes.push("all requirements removed");
  }

  if (!changes.length) return modReply(interaction, "Nothing changed", "Pick at least one option to edit.", false);
  saveData();
  if (gw.status === "open") scheduleGiveaway(interaction.guild, gw);
  await refreshGiveawayMessage(interaction.guild, gw);
  await log(interaction.guild, "Giveaway edited", `${interaction.user.tag} edited giveaway ${gw.id}: ${changes.join(", ")}.`);
  await modReply(interaction, "Giveaway updated", `**${gw.prize}** was updated:\n• ${changes.join("\n• ")}`);
}

async function handleGiveawayJoin(interaction, data) {
  const gw = data.giveaways[interaction.customId.split(":")[1]];
  if (gw?.status === "paused") return modReply(interaction, "Giveaway paused", "This giveaway is paused right now. Try again later.", false);
  if (!gw || gw.status !== "open") return modReply(interaction, "Giveaway closed", "This giveaway is no longer running.", false);
  const userId = interaction.user.id;

  if (gw.entries.includes(userId)) {
    gw.entries = gw.entries.filter((id) => id !== userId);
    gw.bonusEntries = gw.bonusEntries.filter((id) => id !== userId);
    saveData();
    queueGiveawayRefresh(interaction.guild, gw);
    return modReply(interaction, "You left the giveaway", `You are no longer entered for **${gw.prize}**.`);
  }

  const member = interaction.member;
  if (gw.requiredRoleId && !member.roles.cache.has(gw.requiredRoleId)) {
    return modReply(interaction, "Requirement not met", `You need the <@&${gw.requiredRoleId}> role to join.`, false);
  }
  const ageDays = (Date.now() - interaction.user.createdTimestamp) / 86_400_000;
  if (gw.minAccountAgeDays && ageDays < gw.minAccountAgeDays) {
    return modReply(interaction, "Requirement not met", `Your Discord account must be older than **${gw.minAccountAgeDays} days**.`, false);
  }

  gw.entries.push(userId);
  const bonus = Boolean(gw.bonusRoleId && member.roles.cache.has(gw.bonusRoleId));
  if (bonus) gw.bonusEntries.push(userId);
  saveData();
  queueGiveawayRefresh(interaction.guild, gw);
  await modReply(interaction, "You joined the giveaway! 🎉", `You are entered for **${gw.prize}**${bonus ? " with **2x** entries" : ""}.\nGood luck! Click the button again to leave.`);
}

// ---------- Scheduled tasks (tempbans, reminders) ----------

const scheduledTasks = new Map();

// setTimeout overflows past ~24.8 days, so long waits re-arm in chunks.
function scheduleTask(key, atMs, run) {
  clearTimeout(scheduledTasks.get(key));
  const delay = atMs - Date.now();
  const timer = setTimeout(() => {
    scheduledTasks.delete(key);
    if (atMs > Date.now() + 1000) return scheduleTask(key, atMs, run);
    Promise.resolve().then(run).catch((err) => console.error(`[tasks] ${key} failed: ${err.message}`));
  }, Math.max(0, Math.min(delay, MAX_TIMER_MS)));
  timer.unref?.();
  scheduledTasks.set(key, timer);
}

function cancelTask(key) {
  clearTimeout(scheduledTasks.get(key));
  scheduledTasks.delete(key);
}

function scheduleTempban(guild, userId) {
  const entry = guildData(guild.id).tempbans[userId];
  if (!entry) return;
  scheduleTask(`tempban:${guild.id}:${userId}`, entry.until, async () => {
    const data = guildData(guild.id);
    if (!data.tempbans[userId]) return;
    delete data.tempbans[userId];
    saveData();
    await guild.members.unban(userId, "Tempban expired").catch(() => null);
    await log(guild, "Tempban expired", `Beacon unbanned ${userId} because their tempban ended.`);
  });
}

function scheduleReminder(guild, reminder) {
  scheduleTask(`reminder:${reminder.id}`, reminder.at, async () => {
    const data = guildData(guild.id);
    if (!data.reminders[reminder.id]) return;
    delete data.reminders[reminder.id];
    saveData();
    const body = `${reminder.text}\n\n-# Set <t:${Math.floor(reminder.createdAt / 1000)}:R> in **${guild.name}**`;
    const user = await client.users.fetch(reminder.userId).catch(() => null);
    const dmSent = !reminder.inChannel && user && await user.send({ components: [v2Notice("⏰ Reminder", body)], flags: MessageFlags.IsComponentsV2 }).then(() => true).catch(() => false);
    if (dmSent) return;
    const channel = guild.channels.cache.get(reminder.channelId);
    await channel?.send({ content: `<@${reminder.userId}>`, components: [v2Notice("⏰ Reminder", body)], flags: MessageFlags.IsComponentsV2, allowedMentions: { users: [reminder.userId] } }).catch(() => null);
  });
}

function scheduleExistingTasks() {
  for (const guild of client.guilds.cache.values()) {
    const data = guildData(guild.id);
    for (const userId of Object.keys(data.tempbans)) scheduleTempban(guild, userId);
    for (const reminder of Object.values(data.reminders)) scheduleReminder(guild, reminder);
  }
}

// ---------- More moderation ----------

async function tempbanCommand(interaction) {
  const user = interaction.options.getUser("user", true);
  const seconds = parseDuration(interaction.options.getString("duration", true));
  if (!seconds || seconds < 60 || seconds > 365 * 86400) {
    return modReply(interaction, "Invalid duration", "Use a duration like `1h`, `3d` or `2w`. Minimum 1 minute, maximum 365 days.", false);
  }
  const reason = interaction.options.getString("reason") || `Tempbanned by ${interaction.user.tag}`;
  await prepareModerationAction(interaction, "tempban", user.id, reason, interaction.options.getInteger("delete_days") || 0, seconds, interaction.options.getBoolean("dm"));
}

async function softbanCommand(interaction) {
  const user = interaction.options.getUser("user", true);
  const reason = interaction.options.getString("reason") || `Softbanned by ${interaction.user.tag}`;
  const days = interaction.options.getInteger("delete_days") ?? 7;
  await prepareModerationAction(interaction, "softban", user.id, reason, days, 0, interaction.options.getBoolean("dm"));
}

function warnPunishmentFor(settings, count) {
  const p = settings.warnPunish || {};
  if (p.banAt && count >= p.banAt) return { type: "ban" };
  if (p.kickAt && count >= p.kickAt) return { type: "kick" };
  if (p.timeoutAt && count >= p.timeoutAt) return { type: "timeout", seconds: (p.timeoutMinutes || 60) * 60 };
  return null;
}

async function applyWarnPunishment(guild, userId, count, data) {
  const punishment = warnPunishmentFor(data.settings, count);
  if (!punishment) return null;
  const reason = `Automatic punishment: reached ${count} warnings`;
  const member = await guild.members.fetch(userId).catch(() => null);
  try {
    if (punishment.type === "ban") {
      await sendModerationDm(userId, guild, "ban", reason);
      await guild.members.ban(userId, { reason });
    } else if (!member) {
      return "Member is not in the server anymore, no automatic punishment applied.";
    } else if (punishment.type === "kick") {
      await sendModerationDm(userId, guild, "kick", reason);
      await member.kick(reason);
    } else {
      await member.timeout(punishment.seconds * 1000, reason);
      await sendModerationDm(userId, guild, "timeout", reason, punishment.seconds);
    }
  } catch (err) {
    return `Automatic ${punishment.type} failed: ${err?.message || "missing permissions"}.`;
  }
  const label = punishment.type === "timeout" ? `timed out for ${formatDuration(punishment.seconds)}` : `${punishment.type === "ban" ? "banned" : "kicked"}`;
  await log(guild, "Automatic warn punishment", `${userId} was ${label} after reaching ${count} warnings.`);
  return `Automatically **${label}** (reached ${count} warnings).`;
}

async function warnConfigCommand(interaction, data) {
  const opt = interaction.options;
  const p = data.settings.warnPunish = data.settings.warnPunish || {};
  for (const [option, key] of [["timeout_at", "timeoutAt"], ["timeout_minutes", "timeoutMinutes"], ["kick_at", "kickAt"], ["ban_at", "banAt"]]) {
    const value = opt.getInteger(option);
    if (value !== null) p[key] = value;
  }
  saveData();
  const line = (value, text) => (value ? text : "off");
  await modReply(interaction, "Warn punishments", [
    `**Timeout:** ${line(p.timeoutAt, `at ${p.timeoutAt} warnings for ${p.timeoutMinutes || 60} min`)}`,
    `**Kick:** ${line(p.kickAt, `at ${p.kickAt} warnings`)}`,
    `**Ban:** ${line(p.banAt, `at ${p.banAt} warnings`)}`,
    "",
    "-# The strongest matching punishment is applied every time someone gets warned. Set a value to 0 to turn it off.",
  ].join("\n"));
}

// ---------- Info commands ----------

function unix(ms) {
  return Math.floor(ms / 1000);
}

async function userInfoCommand(interaction) {
  const user = await (interaction.options.getUser("user") || interaction.user).fetch(true).catch(() => interaction.options.getUser("user") || interaction.user);
  const member = await interaction.guild.members.fetch(user.id).catch(() => null);
  const data = guildData(interaction.guild.id);
  const warnings = (data.warnings[user.id] || []).length;
  const roles = member ? member.roles.cache.filter((r) => r.id !== interaction.guild.id).sort((a, b) => b.position - a.position).map((r) => `${r}`) : [];
  const lines = [
    `## ${user.globalName || user.username}`,
    `**Username:** ${user.tag}${user.bot ? " · 🤖 Bot" : ""}`,
    `**ID:** \`${user.id}\``,
    `**Account created:** <t:${unix(user.createdTimestamp)}:D> (<t:${unix(user.createdTimestamp)}:R>)`,
    member ? `**Joined server:** <t:${unix(member.joinedTimestamp)}:D> (<t:${unix(member.joinedTimestamp)}:R>)` : "**Joined server:** not a member",
    member?.premiumSince ? `**Boosting since:** <t:${unix(member.premiumSinceTimestamp)}:R>` : null,
    member?.isCommunicationDisabled() ? `**Timed out until:** <t:${unix(member.communicationDisabledUntilTimestamp)}:R>` : null,
    `**Warnings:** ${warnings}`,
    member ? `**Roles (${roles.length}):** ${roles.slice(0, 20).join(" ") || "none"}${roles.length > 20 ? " …" : ""}` : null,
  ].filter(Boolean);
  const section = new SectionBuilder()
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(lines.join("\n")))
    .setThumbnailAccessory(new ThumbnailBuilder().setURL(user.displayAvatarURL({ size: 256 })));
  const container = new ContainerBuilder().setAccentColor(member?.displayColor || BRAND_COLOR).addSectionComponents(section);
  await interaction.reply({ components: [container], flags: MessageFlags.IsComponentsV2, allowedMentions: { parse: [] } });
}

async function avatarCommand(interaction) {
  const user = interaction.options.getUser("user") || interaction.user;
  const member = await interaction.guild.members.fetch(user.id).catch(() => null);
  const globalUrl = user.displayAvatarURL({ size: 1024 });
  const serverUrl = member?.avatar ? member.displayAvatarURL({ size: 1024 }) : null;
  const container = new ContainerBuilder().setAccentColor(BRAND_COLOR)
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(`## Avatar of ${user.username}\n[Open full size](${serverUrl || globalUrl})${serverUrl ? ` · [Global avatar](${globalUrl})` : ""}`))
    .addMediaGalleryComponents(new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(serverUrl || globalUrl)));
  await interaction.reply({ components: [container], flags: MessageFlags.IsComponentsV2 });
}

async function roleInfoCommand(interaction) {
  const role = interaction.options.getRole("role", true);
  await interaction.deferReply();
  await interaction.guild.members.fetch().catch(() => null);
  const keyPerms = ["Administrator", "ManageGuild", "ManageRoles", "ManageChannels", "BanMembers", "KickMembers", "ModerateMembers", "ManageMessages", "MentionEveryone"]
    .filter((perm) => role.permissions.has(PermissionFlagsBits[perm]));
  const lines = [
    `## ${role.name}`,
    `**ID:** \`${role.id}\``,
    `**Color:** ${role.hexColor}`,
    `**Members:** ${role.members.size}`,
    `**Position:** ${role.position}`,
    `**Created:** <t:${unix(role.createdTimestamp)}:D>`,
    `**Mentionable:** ${role.mentionable ? "yes" : "no"} · **Shown separately:** ${role.hoist ? "yes" : "no"} · **Managed:** ${role.managed ? "yes (bot/integration)" : "no"}`,
    `**Key permissions:** ${keyPerms.length ? keyPerms.join(", ") : "none"}`,
  ];
  await interaction.editReply({ components: [new ContainerBuilder().setAccentColor(role.color || BRAND_COLOR).addTextDisplayComponents(new TextDisplayBuilder().setContent(lines.join("\n")))], flags: MessageFlags.IsComponentsV2 });
}

// ---------- Reminders ----------

async function remindCommand(interaction, data) {
  const sub = interaction.options.getSubcommand();
  const mine = Object.values(data.reminders).filter((r) => r.userId === interaction.user.id).sort((a, b) => a.at - b.at);

  if (sub === "list") {
    if (!mine.length) return modReply(interaction, "Your reminders", "You have no open reminders.");
    return modReply(interaction, `Your reminders (${mine.length})`, mine.map((r) => `\`${r.id}\` · <t:${unix(r.at)}:R> · ${r.text.slice(0, 80)}`).join("\n"));
  }

  if (sub === "delete") {
    const id = interaction.options.getString("reminder_id", true).trim();
    const reminder = data.reminders[id];
    if (!reminder || reminder.userId !== interaction.user.id) return modReply(interaction, "Not found", "You have no reminder with that ID. Use `/remind list`.", false);
    delete data.reminders[id];
    cancelTask(`reminder:${id}`);
    saveData();
    return modReply(interaction, "Reminder deleted", `Reminder \`${id}\` was removed.`);
  }

  const seconds = parseDuration(interaction.options.getString("time", true));
  if (!seconds || seconds < 30 || seconds > 365 * 86400) return modReply(interaction, "Invalid time", "Use a time like `10m`, `2h`, `1d` or `1w`. Minimum 30s, maximum 365 days.", false);
  if (mine.length >= 25) return modReply(interaction, "Too many reminders", "You can have up to 25 open reminders. Delete some with `/remind delete`.", false);
  const reminder = {
    id: `r${Date.now().toString(36)}`,
    userId: interaction.user.id,
    channelId: interaction.channelId,
    text: interaction.options.getString("message", true).slice(0, 1000),
    inChannel: interaction.options.getBoolean("in_channel") === true,
    createdAt: Date.now(),
    at: Date.now() + seconds * 1000,
  };
  data.reminders[reminder.id] = reminder;
  saveData();
  scheduleReminder(interaction.guild, reminder);
  await modReply(interaction, "Reminder set ⏰", `I will remind you <t:${unix(reminder.at)}:R> ${reminder.inChannel ? "in this channel" : "via DM"}.\nID: \`${reminder.id}\``);
}

// ---------- AFK ----------

async function afkCommand(interaction, data) {
  const reason = (interaction.options.getString("reason") || "AFK").slice(0, 200);
  data.afk[interaction.user.id] = { reason, since: Date.now() };
  saveData();
  await interaction.reply({ components: [v2Notice("AFK set", `${interaction.user} is now AFK: ${reason}`)], flags: MessageFlags.IsComponentsV2, allowedMentions: { parse: [] } });
}

async function handleAfkMessage(message, data) {
  if (data.afk[message.author.id]) {
    const { since } = data.afk[message.author.id];
    delete data.afk[message.author.id];
    saveData();
    const note = await message.reply({ content: `Welcome back ${message.author}! I removed your AFK (you were away for ${formatDuration((Date.now() - since) / 1000)}).`, allowedMentions: { parse: [] } }).catch(() => null);
    if (note) setTimeout(() => note.delete().catch(() => null), 10_000).unref?.();
  }
  const afkMentions = message.mentions.users.filter((user) => data.afk[user.id] && user.id !== message.author.id).first(3);
  if (!afkMentions.length) return;
  const lines = afkMentions.map((user) => `**${user.username}** is AFK: ${data.afk[user.id].reason} (<t:${unix(data.afk[user.id].since)}:R>)`);
  await message.reply({ content: lines.join("\n"), allowedMentions: { parse: [] } }).catch(() => null);
}

// ---------- Suggestions ----------

function suggestionContainer(s) {
  const statusText = { open: "🗳️ Open for votes", approved: "✅ Approved", denied: "❌ Denied", considered: "🤔 Under consideration" }[s.status];
  const accent = { open: BRAND_COLOR, approved: 0x3ba55c, denied: 0xed4245, considered: 0xffb800 }[s.status];
  const score = s.up.length - s.down.length;
  const review = s.reviewerId ? `\n\n**Response from <@${s.reviewerId}>:** ${s.reviewReason || "No reason given."}` : "";
  const closed = s.status === "approved" || s.status === "denied";
  return new ContainerBuilder().setAccentColor(accent)
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(`## Suggestion #${s.number}\n${s.text}\n\n**From:** <@${s.authorId}>\n**Status:** ${statusText}\n**Votes:** 👍 ${s.up.length} · 👎 ${s.down.length} · Score ${score > 0 ? "+" : ""}${score}${review}`))
    .addActionRowComponents(new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`suggest_vote:${s.id}:up`).setLabel(`👍 ${s.up.length}`).setStyle(ButtonStyle.Success).setDisabled(closed),
      new ButtonBuilder().setCustomId(`suggest_vote:${s.id}:down`).setLabel(`👎 ${s.down.length}`).setStyle(ButtonStyle.Danger).setDisabled(closed)
    ))
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(`-# Suggestion ID: ${s.id} · Click again to remove your vote.`));
}

async function suggestCommand(interaction, data) {
  const channel = interaction.guild.channels.cache.get(data.settings.suggestionChannelId);
  if (!channel) return modReply(interaction, "Suggestions are not set up", "An admin needs to run `/suggestion setup` first.", false);
  data.settings.suggestionCounter = (data.settings.suggestionCounter || 0) + 1;
  const s = {
    id: `s${Date.now().toString(36)}`,
    number: data.settings.suggestionCounter,
    authorId: interaction.user.id,
    text: interaction.options.getString("idea", true).slice(0, 1500),
    up: [],
    down: [],
    status: "open",
    channelId: channel.id,
    messageId: null,
    createdAt: new Date().toISOString(),
  };
  const message = await channel.send({ components: [suggestionContainer(s)], flags: MessageFlags.IsComponentsV2, allowedMentions: { parse: [] } }).catch(() => null);
  if (!message) return modReply(interaction, "Could not post", `Beacon cannot send messages in ${channel}.`, false);
  s.messageId = message.id;
  data.suggestions[s.id] = s;
  saveData();
  if (data.settings.suggestionThreads) await message.startThread({ name: `Suggestion #${s.number}`.slice(0, 100), autoArchiveDuration: 1440 }).catch(() => null);
  await modReply(interaction, "Suggestion posted", `Your suggestion #${s.number} is now in ${channel}. [Jump to it](${message.url})`);
}

async function handleSuggestionVote(interaction, data) {
  const [, id, direction] = interaction.customId.split(":");
  const s = data.suggestions[id];
  if (!s || s.status === "approved" || s.status === "denied") return modReply(interaction, "Voting closed", "This suggestion is no longer open for votes.", false);
  const userId = interaction.user.id;
  const had = s[direction].includes(userId);
  s.up = s.up.filter((u) => u !== userId);
  s.down = s.down.filter((u) => u !== userId);
  if (!had) s[direction].push(userId);
  saveData();
  await interaction.update({ components: [suggestionContainer(s)], flags: MessageFlags.IsComponentsV2, allowedMentions: { parse: [] } });
}

async function suggestionCommand(interaction, data) {
  const sub = interaction.options.getSubcommand();
  if (sub === "setup") {
    const channel = interaction.options.getChannel("channel", true);
    data.settings.suggestionChannelId = channel.id;
    data.settings.suggestionThreads = interaction.options.getBoolean("threads") === true;
    saveData();
    return modReply(interaction, "Suggestions ready", `New suggestions from \`/suggest\` will be posted in ${channel}.${data.settings.suggestionThreads ? "\nEach suggestion gets its own discussion thread." : ""}`);
  }

  const id = interaction.options.getString("suggestion_id", true).trim().replace(/^#/, "");
  const s = data.suggestions[id] || Object.values(data.suggestions).find((x) => String(x.number) === id || x.messageId === id);
  if (!s) return modReply(interaction, "Not found", "Use the suggestion ID from the footer, the number (e.g. `12`) or the message ID.", false);
  s.status = { approve: "approved", deny: "denied", consider: "considered" }[sub];
  s.reviewerId = interaction.user.id;
  s.reviewReason = (interaction.options.getString("reason") || "").slice(0, 500);
  saveData();
  const channel = interaction.guild.channels.cache.get(s.channelId);
  const message = await channel?.messages.fetch(s.messageId).catch(() => null);
  await message?.edit({ components: [suggestionContainer(s)], flags: MessageFlags.IsComponentsV2, allowedMentions: { parse: [] } }).catch(() => null);
  const author = await client.users.fetch(s.authorId).catch(() => null);
  await author?.send({ components: [v2Notice(`Your suggestion was ${s.status}`, `Your suggestion #${s.number} in **${interaction.guild.name}** is now **${s.status}**.\n${s.reviewReason ? `Reason: ${s.reviewReason}` : ""}`)], flags: MessageFlags.IsComponentsV2 }).catch(() => null);
  await log(interaction.guild, "Suggestion reviewed", `${interaction.user.tag} marked suggestion #${s.number} as ${s.status}.`);
  await modReply(interaction, "Suggestion updated", `Suggestion #${s.number} is now **${s.status}**.`);
}

// ---------- Starboard ----------

async function starboardCommand(interaction, data) {
  const sub = interaction.options.getSubcommand();
  if (sub === "disable") {
    data.settings.starboard = null;
    saveData();
    return modReply(interaction, "Starboard disabled", "Messages will no longer be posted to the starboard.");
  }
  const channel = interaction.options.getChannel("channel", true);
  const emoji = (interaction.options.getString("emoji") || "⭐").trim();
  data.settings.starboard = { channelId: channel.id, threshold: interaction.options.getInteger("threshold") || 3, emoji, allowSelf: interaction.options.getBoolean("self_star") === true };
  saveData();
  await modReply(interaction, "Starboard ready", `Messages with **${data.settings.starboard.threshold}x** ${emoji} will be posted in ${channel}.`);
}

function starboardEmojiMatches(reaction, wanted) {
  const custom = String(wanted).match(/<a?:\w+:(\d+)>/);
  return custom ? reaction.emoji.id === custom[1] : reaction.emoji.name === wanted;
}

async function handleStarboardReaction(reaction) {
  if (reaction.partial) await reaction.fetch().catch(() => null);
  const message = reaction.message.partial ? await reaction.message.fetch().catch(() => null) : reaction.message;
  if (!message?.guild) return;
  const data = guildData(message.guild.id);
  const config = data.settings.starboard;
  if (!config || message.channelId === config.channelId || !starboardEmojiMatches(reaction, config.emoji)) return;
  const users = await reaction.users.fetch().catch(() => null);
  if (!users) return;
  const count = users.filter((u) => !u.bot && (config.allowSelf || u.id !== message.author.id)).size;
  const existingId = data.starboardPosts[message.id];
  if (count < config.threshold && !existingId) return;

  const board = message.guild.channels.cache.get(config.channelId);
  if (!board) return;
  const header = `${config.emoji} **${count}** · ${message.channel}`;
  const image = message.attachments.find((a) => a.contentType?.startsWith("image/"))?.url || message.embeds.find((e) => e.image)?.image?.url;
  const embed = new EmbedBuilder()
    .setColor(0xffb800)
    .setAuthor({ name: message.author.tag, iconURL: message.author.displayAvatarURL() })
    .setDescription(`${message.content?.slice(0, 3900) || "*No text*"}\n\n[Jump to message](${message.url})`)
    .setTimestamp(message.createdAt);
  if (image) embed.setImage(image);

  if (existingId) {
    const posted = await board.messages.fetch(existingId).catch(() => null);
    if (posted) await posted.edit({ content: header, embeds: [embed] }).catch(() => null);
    return;
  }
  const posted = await board.send({ content: header, embeds: [embed], allowedMentions: { parse: [] } }).catch(() => null);
  if (posted) {
    data.starboardPosts[message.id] = posted.id;
    saveData();
  }
}

// ---------- Verification ----------

async function verifyCommand(interaction, data) {
  const role = interaction.options.getRole("role", true);
  const channel = interaction.options.getChannel("channel") || interaction.channel;
  const me = interaction.guild.members.me;
  if (role.managed || role.position >= me.roles.highest.position) {
    return modReply(interaction, "Role too high", `Beacon's highest role must be above ${role} to give it out.`, false);
  }
  data.settings.verify = { roleId: role.id, minAccountAgeDays: interaction.options.getInteger("min_account_age") || 0 };
  saveData();
  const text = interaction.options.getString("message") || "Welcome! Click the button below to verify and unlock the server.";
  const panel = new ContainerBuilder().setAccentColor(BRAND_COLOR)
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(`## ✅ Verification\n${text.replace(/\\n/g, "\n")}`))
    .addActionRowComponents(new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("beacon_verify").setLabel("Verify").setEmoji("✅").setStyle(ButtonStyle.Success)
    ));
  const sent = await channel.send({ components: [panel], flags: MessageFlags.IsComponentsV2 }).catch(() => null);
  if (!sent) return modReply(interaction, "Could not post", `Beacon cannot send messages in ${channel}.`, false);
  await modReply(interaction, "Verification ready", `Panel posted in ${channel}. Members get ${role} after clicking **Verify**.${data.settings.verify.minAccountAgeDays ? `\nAccounts younger than ${data.settings.verify.minAccountAgeDays} days are rejected.` : ""}`);
}

async function handleVerifyButton(interaction, data) {
  const config = data.settings.verify;
  const role = config && interaction.guild.roles.cache.get(config.roleId);
  if (!role) return modReply(interaction, "Verification offline", "Staff needs to run `/verify` again.", false);
  if (interaction.member.roles.cache.has(role.id)) return modReply(interaction, "Already verified", "You are already verified. Have fun!");
  const ageDays = (Date.now() - interaction.user.createdTimestamp) / 86_400_000;
  if (config.minAccountAgeDays && ageDays < config.minAccountAgeDays) {
    await log(interaction.guild, "Verification rejected", `${interaction.user.tag} tried to verify with an account that is ${Math.floor(ageDays)} days old.`);
    return modReply(interaction, "Account too new", `Your Discord account must be at least **${config.minAccountAgeDays} days** old to verify here.`, false);
  }
  const added = await interaction.member.roles.add(role, "Beacon verification").then(() => true).catch(() => false);
  if (!added) return modReply(interaction, "Could not verify", "Beacon could not give you the role. Please tell the staff.", false);
  await log(interaction.guild, "Member verified", `${interaction.user.tag} verified and received @${role.name}.`);
  await modReply(interaction, "Verified ✅", `Welcome! You now have ${role}.`);
}

// ---------- Anti-raid ----------

const recentJoins = new Map();
const raidModes = new Map();
const RAID_MODE_MS = 10 * 60_000;
const VERIFICATION_LEVEL_VERY_HIGH = 4; // GuildVerificationLevel.VeryHigh: verified phone required

async function antiraidCommand(interaction, data) {
  const sub = interaction.options.getSubcommand();
  if (sub === "disable") {
    data.settings.antiraid = null;
    saveData();
    await endRaidMode(interaction.guild, "Anti-raid disabled by staff");
    return modReply(interaction, "Anti-raid disabled", "Beacon no longer watches join waves.");
  }
  if (sub === "status") {
    const c = data.settings.antiraid;
    const active = raidModes.has(interaction.guild.id);
    return modReply(interaction, "Anti-raid status", c ? `**Enabled:** ${c.joins} joins in ${c.seconds}s\n**Action during raid:** ${c.action}\n**Raid mode right now:** ${active ? "🚨 ACTIVE" : "no"}` : "Anti-raid is disabled. Use `/antiraid enable`.");
  }
  if (sub === "end") {
    if (!raidModes.has(interaction.guild.id)) return modReply(interaction, "No raid mode", "Raid mode is not active.", false);
    await endRaidMode(interaction.guild, `Ended by ${interaction.user.tag}`);
    return modReply(interaction, "Raid mode ended", "The verification level was restored.");
  }
  data.settings.antiraid = {
    joins: interaction.options.getInteger("joins") || 8,
    seconds: interaction.options.getInteger("seconds") || 15,
    action: interaction.options.getString("action") || "alert",
  };
  saveData();
  const c = data.settings.antiraid;
  await modReply(interaction, "Anti-raid enabled", `If **${c.joins}** people join within **${c.seconds}s**, Beacon starts raid mode for 10 minutes:\n• Server verification level goes to the highest setting\n• An alert is sent to the log channel\n${c.action === "kick" ? "• New joiners during raid mode are kicked" : c.action === "timeout" ? "• New joiners during raid mode are timed out for 1 hour" : "• New joiners are only logged"}`);
}

async function endRaidMode(guild, reason) {
  const state = raidModes.get(guild.id);
  if (!state) return;
  raidModes.delete(guild.id);
  clearTimeout(state.timer);
  await guild.setVerificationLevel(state.previousLevel, reason).catch(() => null);
  await log(guild, "Raid mode ended", `${reason}. Verification level restored.`);
}

// Returns true when the member was handled by raid mode.
async function handleAntiraidJoin(member, data) {
  const config = data.settings.antiraid;
  if (!config) return false;
  const guild = member.guild;
  const now = Date.now();
  const joins = (recentJoins.get(guild.id) || []).filter((t) => now - t < config.seconds * 1000);
  joins.push(now);
  recentJoins.set(guild.id, joins);

  if (!raidModes.has(guild.id) && joins.length >= config.joins) {
    const previousLevel = guild.verificationLevel;
    const timer = setTimeout(() => endRaidMode(guild, "Raid mode expired after 10 minutes"), RAID_MODE_MS);
    timer.unref?.();
    raidModes.set(guild.id, { previousLevel, timer });
    await guild.setVerificationLevel(VERIFICATION_LEVEL_VERY_HIGH, "Beacon anti-raid: join wave detected").catch(() => null);
    await log(guild, "🚨 Raid detected", `${joins.length} members joined within ${config.seconds}s. Raid mode is active for 10 minutes. Use /antiraid end to stop it early.`);
  }

  if (!raidModes.has(guild.id) || config.action === "alert") return false;
  if (config.action === "kick") await member.kick("Beacon anti-raid: joined during raid mode").catch(() => null);
  if (config.action === "timeout") await member.timeout(60 * 60_000, "Beacon anti-raid: joined during raid mode").catch(() => null);
  await log(guild, "Raid join handled", `${member.user.tag} (${member.id}) joined during raid mode and was ${config.action === "kick" ? "kicked" : "timed out"}.`);
  return config.action === "kick";
}

const pendingEmojiSteals = new Map();
const BEACON_YELLOW = 0xffb800;

function emojiAssetUrl(emoji) {
  return `https://cdn.discordapp.com/emojis/${emoji.id}.${emoji.animated ? "gif" : "png"}?quality=lossless`;
}

function cleanEmojiName(name, fallback = "stolen_emoji") {
  const cleaned = String(name || "")
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 32);
  return cleaned.length >= 2 ? cleaned : fallback;
}

function uniqueEmojiName(guild, baseName) {
  const base = cleanEmojiName(baseName);
  if (!guild.emojis.cache.some((emoji) => emoji.name === base)) return base;

  for (let index = 2; index <= 99; index += 1) {
    const suffix = `_${index}`;
    const candidate = `${base.slice(0, 32 - suffix.length)}${suffix}`;
    if (!guild.emojis.cache.some((emoji) => emoji.name === candidate)) return candidate;
  }

  return `emoji_${Date.now().toString(36).slice(-8)}`;
}

function parseCustomEmojis(input, max = 25) {
  const seen = new Set();
  const emojis = [];
  const regex = /<(a?):([a-zA-Z0-9_]{2,32}):(\d{17,22})>/g;
  let match;

  while ((match = regex.exec(String(input || ""))) && emojis.length < max) {
    const [, animatedFlag, name, id] = match;
    if (seen.has(id)) continue;
    seen.add(id);
    emojis.push({
      id,
      name,
      animated: animatedFlag === "a",
      mention: `<${animatedFlag ? "a" : ""}:${name}:${id}>`,
    });
  }

  return emojis;
}

function canManageGuildExpressions(member) {
  return member.permissions.has(PermissionFlagsBits.ManageGuildExpressions) ||
    member.permissions.has(PermissionFlagsBits.ManageGuild);
}

function botCanCreateGuildExpressions(guild) {
  const me = guild.members.me;
  return Boolean(me?.permissions.any(PermissionFlagsBits.CreateGuildExpressions | PermissionFlagsBits.ManageGuildExpressions));
}

function emojiPreviewList(emojis, keepName, showEmoji = false) {
  return emojis
    .map((emoji, index) => {
      const name = keepName ? emoji.name : `stolen_${String(index + 1).padStart(2, "0")}`;
      const preview = showEmoji ? emoji.mention : `[${emoji.name}](${emojiAssetUrl(emoji)})`;
      return `${index + 1}. ${preview} **${emoji.name}**  ->  \`${cleanEmojiName(name)}\``;
    })
    .join("\n")
    .slice(0, 3500);
}

function emojiConfirmRow(id) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`emoji_steal_confirm:${id}`).setLabel("Confirm").setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId(`emoji_steal_cancel:${id}`).setLabel("Cancel").setStyle(ButtonStyle.Danger)
  );
}

function emojiConfirmContainer(id, emojis, keepName) {
  const heading = new TextDisplayBuilder().setContent(
    "### Are you sure you want to steal these emojis?\n" +
    "Review the source emojis and their new server names before continuing."
  );
  const preview = new SectionBuilder()
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(emojiPreviewList(emojis, keepName, true))
    )
    .setThumbnailAccessory(
      new ThumbnailBuilder()
        .setURL(emojiAssetUrl(emojis[0]))
        .setDescription(`Preview of ${emojis[0].name}`)
    );
  const details = new TextDisplayBuilder().setContent(
    `**Amount**\n${emojis.length}\n\n**Keep original names**\n${keepName ? "Yes" : "No"}`
  );
  const footer = new TextDisplayBuilder().setContent(
    "-# This confirmation expires in 10 minutes. Nothing is added until you confirm."
  );

  return new ContainerBuilder()
    .setAccentColor(BEACON_YELLOW)
    .addTextDisplayComponents(heading)
    .addSeparatorComponents(new SeparatorBuilder().setDivider(true))
    .addSectionComponents(preview)
    .addSeparatorComponents(new SeparatorBuilder().setDivider(true))
    .addTextDisplayComponents(details)
    .addActionRowComponents(emojiConfirmRow(id))
    .addTextDisplayComponents(footer);
}

function emojiProgressContainer(count) {
  return new ContainerBuilder()
    .setAccentColor(BEACON_YELLOW)
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(
        `### Stealing ${count === 1 ? "emoji" : "emojis"}...\n` +
        `Beacon is adding ${count} ${count === 1 ? "emoji" : "emojis"} to this server.`
      )
    );
}

function emojiResultContainer(title, description, success, failed = []) {
  const container = new ContainerBuilder()
    .setAccentColor(success ? 0x57f287 : 0xed4245)
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(`### ${title}\n${description}`)
    );

  if (failed.length) {
    container
      .addSeparatorComponents(new SeparatorBuilder().setDivider(true))
      .addTextDisplayComponents(
        new TextDisplayBuilder().setContent(`**Could not add**\n${failed.join("\n").slice(0, 3500)}`)
      );
  }

  return container;
}

function emojiSuccessEmbed(created, deps) {
  const description = created
    .map((emoji) => `Successfully Stole Emoji: ${emoji} - name: \`${emoji.name}\``)
    .join("\n")
    .slice(0, 4000);
  return deps.successEmbed(created.length === 1 ? "Emoji stolen" : "Emojis stolen", description).setThumbnail(created[0]?.imageURL?.() || null);
}

async function stealEmojiBatch(guild, emojis, keepName, moderatorTag) {
  const created = [];
  const failed = [];

  for (const [index, emoji] of emojis.entries()) {
    const baseName = keepName ? emoji.name : `stolen_${String(index + 1).padStart(2, "0")}`;
    const name = uniqueEmojiName(guild, baseName);
    try {
      const createdEmoji = await guild.emojis.create({
        attachment: emojiAssetUrl(emoji),
        name,
        reason: `Emoji steal confirmed by ${moderatorTag}`,
      });
      created.push(createdEmoji);
    } catch (err) {
      failed.push(`${emoji.mention} - ${err.message || "failed"}`);
    }
  }

  return { created, failed };
}

async function prepareEmojiSteal(interaction, bulk, deps) {
  if (!canManageGuildExpressions(interaction.member)) {
    await interaction.reply(deps.withBrandFiles({ embeds: [deps.errorEmbed("You need Manage Expressions permission to steal emojis.")], ephemeral: true }));
    return;
  }
  if (!botCanCreateGuildExpressions(interaction.guild)) {
    await interaction.reply(deps.withBrandFiles({ embeds: [deps.errorEmbed("Beacon needs Create Expressions or Manage Expressions permission before it can add emojis.")], ephemeral: true }));
    return;
  }

  const emojiText = interaction.options.getString(bulk ? "emojis" : "emoji", true);
  const keepName = interaction.options.getBoolean("keep_name", true);

  const emojis = parseCustomEmojis(emojiText, bulk ? 25 : 1);
  if (!emojis.length) {
    await interaction.reply(deps.withBrandFiles({ embeds: [deps.errorEmbed("Paste Discord custom emojis like `<:name:id>` or `<a:name:id>`. Normal Unicode emojis cannot be copied into the server.")], ephemeral: true }));
    return;
  }

  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  pendingEmojiSteals.set(id, {
    guildId: interaction.guild.id,
    channelId: interaction.channelId,
    userId: interaction.user.id,
    keepName,
    emojis,
    createdAt: Date.now(),
  });
  setTimeout(() => pendingEmojiSteals.delete(id), 10 * 60_000).unref?.();

  await interaction.reply({
    components: [emojiConfirmContainer(id, emojis, keepName)],
    flags: MessageFlags.IsComponentsV2,
  });
}

async function confirmEmojiSteal(interaction, id, deps) {
  const pending = pendingEmojiSteals.get(id);
  if (!pending) {
    await interaction.reply(deps.withBrandFiles({ embeds: [deps.errorEmbed("This emoji steal confirmation expired. Run the command again.")], ephemeral: true }));
    return;
  }
  if (pending.userId !== interaction.user.id || pending.guildId !== interaction.guild.id) {
    await interaction.reply(deps.withBrandFiles({ embeds: [deps.errorEmbed("Only the member who started this emoji steal can confirm it.")], ephemeral: true }));
    return;
  }
  if (!canManageGuildExpressions(interaction.member)) {
    await interaction.reply(deps.withBrandFiles({ embeds: [deps.errorEmbed("You need Manage Expressions permission to confirm this.")], ephemeral: true }));
    return;
  }
  if (!botCanCreateGuildExpressions(interaction.guild)) {
    await interaction.reply(deps.withBrandFiles({ embeds: [deps.errorEmbed("Beacon needs Create Expressions or Manage Expressions permission before it can add emojis.")], ephemeral: true }));
    return;
  }

  pendingEmojiSteals.delete(id);
  await interaction.deferUpdate();
  await interaction.editReply({
    components: [emojiProgressContainer(pending.emojis.length)],
    flags: MessageFlags.IsComponentsV2,
  });

  const { created, failed } = await stealEmojiBatch(interaction.guild, pending.emojis, pending.keepName, interaction.user.tag);
  const channel = interaction.guild.channels.cache.get(pending.channelId) || interaction.channel;

  if (created.length) {
    await channel.send(deps.withBrandFiles({ embeds: [emojiSuccessEmbed(created, deps)] })).catch(() => null);
  }

  const doneContainer = created.length
    ? emojiResultContainer(
      "Emoji steal complete",
      `${created.length}/${pending.emojis.length} ${pending.emojis.length === 1 ? "emoji was" : "emojis were"} added to this server.`,
      true,
      failed
    )
    : emojiResultContainer(
      "No emojis were added",
      "Check the server emoji limit, source file size, and Beacon's permissions.",
      false,
      failed
    );

  await interaction.editReply({
    components: [doneContainer],
    flags: MessageFlags.IsComponentsV2,
  }).catch(() => null);
}

async function cancelEmojiSteal(interaction, id, deps) {
  const pending = pendingEmojiSteals.get(id);
  if (!pending) {
    await interaction.reply(deps.withBrandFiles({ embeds: [deps.errorEmbed("This emoji steal confirmation already expired.")], ephemeral: true }));
    return;
  }
  if (pending.userId !== interaction.user.id) {
    await interaction.reply(deps.withBrandFiles({ embeds: [deps.errorEmbed("Only the member who started this emoji steal can cancel it.")], ephemeral: true }));
    return;
  }
  pendingEmojiSteals.delete(id);
  await interaction.update({
    components: [emojiResultContainer("Emoji steal canceled", "Nothing was added to the server.", false)],
    flags: MessageFlags.IsComponentsV2,
  });
}

const pollTimers = new Map();

function pollButtonLabel(value, fallback) {
  return String(value || fallback).trim().slice(0, 80) || fallback;
}

function pollTotalVotes(poll) {
  return poll.options.reduce((total, option) => total + option.votes.length, 0);
}

function pollContainer(poll) {
  const total = pollTotalVotes(poll);
  const endText = poll.status === "open"
    ? `Ends <t:${Math.floor(new Date(poll.endsAt).getTime() / 1000)}:R>`
    : `Poll ${poll.status}`;
  const optionText = poll.options.map((option, index) =>
    `**${index + 1}. ${option.label}** — ${option.votes.length} participant${option.votes.length === 1 ? "" : "s"}`
  ).join("\n");
  const intro = new TextDisplayBuilder().setContent(
    `## ${poll.title}\n${poll.description || "Vote below to participate."}\n\n${optionText}\n\n**Participants:** ${total}\n**${endText}**`
  );
  const container = new ContainerBuilder().setAccentColor(0xffb800);
  if (poll.thumbnail) {
    container.addSectionComponents(new SectionBuilder()
      .addTextDisplayComponents(intro)
      .setThumbnailAccessory(new ThumbnailBuilder().setURL(poll.thumbnail).setDescription(poll.title.slice(0, 100))));
  } else {
    container.addTextDisplayComponents(intro);
  }
  container
    .addSeparatorComponents(new SeparatorBuilder().setDivider(true))
    .addActionRowComponents(new ActionRowBuilder().addComponents(
      ...poll.options.map((option, index) => new ButtonBuilder()
        .setCustomId(`poll_vote:${poll.id}:${index}`)
        .setLabel(pollButtonLabel(option.label, `Option ${index + 1}`))
        .setStyle(index === 0 ? ButtonStyle.Primary : ButtonStyle.Secondary)
        .setDisabled(poll.status !== "open"))
    ))
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(`-# Poll ID: ${poll.id} · One vote per participant · Vote again to change your choice.`));
  return container;
}

async function refreshPollMessage(guild, poll) {
  const channel = guild.channels.cache.get(poll.channelId);
  if (!channel) return false;
  const message = await channel.messages.fetch(poll.messageId).catch(() => null);
  if (!message) return false;
  await message.edit({ components: [pollContainer(poll)] }).catch(() => null);
  return true;
}

function schedulePollExpiry(guild, poll) {
  if (pollTimers.has(poll.id)) clearTimeout(pollTimers.get(poll.id));
  const delay = Math.max(0, new Date(poll.endsAt).getTime() - Date.now());
  const timer = setTimeout(async () => {
    if (poll.status !== "open") return;
    poll.status = "closed";
    saveData();
    await refreshPollMessage(guild, poll);
    pollTimers.delete(poll.id);
  }, delay);
  timer.unref?.();
  pollTimers.set(poll.id, timer);
}

async function pollCreate(interaction, data) {
  const title = interaction.options.getString("title", true);
  const description = interaction.options.getString("description") || "Vote below to participate.";
  const thumbnail = interaction.options.getString("thumbnail") || "";
  const duration = interaction.options.getInteger("duration", true);
  const options = [1, 2, 3, 4, 5].map((index) => interaction.options.getString(`option_${index}`)).filter(Boolean)
    .map((label) => ({ label: label.trim().slice(0, 80), votes: [] }));
  if (options.length < 2) {
    await interaction.reply(withBrandFiles({ embeds: [errorEmbed("A poll needs at least two options.")], ephemeral: true }));
    return;
  }
  if (thumbnail && !/^https:\/\//i.test(thumbnail)) {
    await interaction.reply(withBrandFiles({ embeds: [errorEmbed("The thumbnail must be an HTTPS image URL.")], ephemeral: true }));
    return;
  }
  const id = `poll_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const poll = { id, title: title.slice(0, 100), description: description.slice(0, 900), thumbnail, options, duration, status: "open", createdBy: interaction.user.id, channelId: interaction.channelId, messageId: null, createdAt: new Date().toISOString(), endsAt: new Date(Date.now() + duration * 60_000).toISOString() };
  const message = await interaction.channel.send({ components: [pollContainer(poll)], flags: MessageFlags.IsComponentsV2 });
  poll.messageId = message.id;
  data.polls[id] = poll;
  saveData();
  schedulePollExpiry(interaction.guild, poll);
  addBotLog(interaction.guild, "Poll created", `${interaction.user.tag} created poll ${id}.`);
  await interaction.reply(withBrandFiles({ embeds: [successEmbed("Poll created", `Poll **${title}** was posted. ID: \`${id}\``)], ephemeral: true }));
}

async function pollEdit(interaction, data) {
  const id = interaction.options.getString("poll_id", true);
  const poll = data.polls[id];
  if (!poll || poll.status === "deleted") {
    await interaction.reply(withBrandFiles({ embeds: [errorEmbed("That poll does not exist.")], ephemeral: true }));
    return;
  }
  const title = interaction.options.getString("title");
  const description = interaction.options.getString("description");
  const thumbnail = interaction.options.getString("thumbnail");
  const duration = interaction.options.getInteger("duration");
  if (title) poll.title = title.slice(0, 100);
  if (description) poll.description = description.slice(0, 900);
  if (thumbnail !== null) {
    if (thumbnail && !/^https:\/\//i.test(thumbnail)) {
      await interaction.reply(withBrandFiles({ embeds: [errorEmbed("The thumbnail must be an HTTPS image URL.")], ephemeral: true }));
      return;
    }
    poll.thumbnail = thumbnail;
  }
  const editedOptions = [1, 2, 3, 4, 5].map((index) => interaction.options.getString(`option_${index}`)).filter(Boolean);
  if (editedOptions.length >= 2) poll.options = editedOptions.map((label) => ({ label: label.trim().slice(0, 80), votes: [] }));
  if (duration) poll.endsAt = new Date(Date.now() + duration * 60_000).toISOString();
  saveData();
  await refreshPollMessage(interaction.guild, poll);
  if (poll.status === "open") schedulePollExpiry(interaction.guild, poll);
  addBotLog(interaction.guild, "Poll edited", `${interaction.user.tag} edited poll ${id}.`);
  await interaction.reply(withBrandFiles({ embeds: [successEmbed("Poll updated", `Poll \`${id}\` was updated.`)], ephemeral: true }));
}

async function pollDelete(interaction, data) {
  const id = interaction.options.getString("poll_id", true);
  const poll = data.polls[id];
  if (!poll || poll.status === "deleted") {
    await interaction.reply(withBrandFiles({ embeds: [errorEmbed("That poll does not exist.")], ephemeral: true }));
    return;
  }
  const channel = interaction.guild.channels.cache.get(poll.channelId);
  await channel?.messages.fetch(poll.messageId).then((message) => message.delete()).catch(() => null);
  poll.status = "deleted";
  clearTimeout(pollTimers.get(id));
  pollTimers.delete(id);
  saveData();
  addBotLog(interaction.guild, "Poll deleted", `${interaction.user.tag} deleted poll ${id}.`);
  await interaction.reply(withBrandFiles({ embeds: [successEmbed("Poll deleted", `Poll \`${id}\` was deleted.`)], ephemeral: true }));
}

async function handlePollVote(interaction, data) {
  const [, id, indexText] = interaction.customId.split(":");
  const poll = data.polls[id];
  const index = Number(indexText);
  if (!poll || poll.status !== "open" || !poll.options[index]) {
    await interaction.reply(withBrandFiles({ embeds: [errorEmbed("This poll is no longer active.")], ephemeral: true }));
    return;
  }
  for (const option of poll.options) option.votes = option.votes.filter((userId) => userId !== interaction.user.id);
  poll.options[index].votes.push(interaction.user.id);
  saveData();
  await interaction.update({ components: [pollContainer(poll)], flags: MessageFlags.IsComponentsV2 });
}

function scheduleExistingPolls() {
  for (const guild of client.guilds.cache.values()) {
    const data = guildData(guild.id);
    for (const poll of Object.values(data.polls)) if (poll.status === "open") schedulePollExpiry(guild, poll);
  }
}

async function handleTicketCommand(interaction, data, ui) {
  const subcommand = interaction.options.getSubcommand();
  if (subcommand === "priority") return ticketPriority(interaction, data, ui);
  if (subcommand === "transfer") return ticketTransfer(interaction, data, ui);
  if (subcommand === "rating") return ticketRating(interaction, data, ui);
  if (subcommand === "archive") return ticketArchive(interaction, data, ui);
}

const ticketHandlers = { ticketSetup, ticketPanel, ticketClose, ticketAdd, ticketRemove, ticketRename, ticketInfo, ticketStats, showTicketModal, openTicket, claimTicket, closeTicket, ticketPriority, ticketTransfer, ticketRating, ticketArchive };

function v2Notice(title, body, accent = BRAND_COLOR) {
  return new ContainerBuilder().setAccentColor(accent)
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(`## ${title}\n${body}`))
    .addTextDisplayComponents(new TextDisplayBuilder().setContent("-# Beacon · Components V2"));
}

function welcomeContainer(data, guild, preview = false, member = null) {
  const memberMention = member?.toString?.() || "@new member";
  const replaceWelcomePlaceholders = (value) => String(value || "").replace(/\{server\}/gi, guild.name).replace(/\{servermember\}/gi, memberMention).replace(/\{user\}/gi, memberMention).replace(/\{membercount\}/gi, `${guild.memberCount || 0}`);
  const title = replaceWelcomePlaceholders(data.settings.welcomeTitle || "Welcome to {server}");
  const body = replaceWelcomePlaceholders(data.settings.welcomeMessage || "Welcome!");
  const header = new SectionBuilder().addTextDisplayComponents(
    new TextDisplayBuilder().setContent(`## ${title}\n${body}`)
  );
  const container = new ContainerBuilder().setAccentColor(BRAND_COLOR);
  if (data.settings.welcomeThumbnail) header.setThumbnailAccessory(new ThumbnailBuilder().setURL(data.settings.welcomeThumbnail).setDescription("Welcome thumbnail"));
  if (data.settings.welcomeThumbnail) container.addSectionComponents(header);
  else container.addTextDisplayComponents(new TextDisplayBuilder().setContent(`## ${title}\n${body}`));
  const buttons = [];
  if (data.settings.welcomeButtonUrl) buttons.push(new ButtonBuilder().setLabel(data.settings.welcomeButtonLabel || "Open link").setStyle(ButtonStyle.Link).setURL(data.settings.welcomeButtonUrl));
  else buttons.push(new ButtonBuilder().setCustomId("welcome_start").setLabel(data.settings.welcomeButtonLabel || "Start here").setStyle(ButtonStyle.Primary));
  if (data.settings.welcomeButton2Url) buttons.push(new ButtonBuilder().setLabel(data.settings.welcomeButton2Label || "Learn more").setStyle(ButtonStyle.Link).setURL(data.settings.welcomeButton2Url));
  else if (preview) buttons.push(new ButtonBuilder().setCustomId("welcome_customize").setLabel("Customize").setStyle(ButtonStyle.Secondary).setDisabled(true));
  return container
    .addSeparatorComponents(new SeparatorBuilder().setDivider(true))
    .addActionRowComponents(new ActionRowBuilder().addComponents(buttons))
    .addTextDisplayComponents(new TextDisplayBuilder().setContent("-# Configure this welcome panel with /welcome-configure"));
}

function stickyContainer(sticky, guild, controls = false) {
  const header = new SectionBuilder().addTextDisplayComponents(new TextDisplayBuilder().setContent(`## ${sticky.title}\n${sticky.message}`));
  if (sticky.thumbnail) header.setThumbnailAccessory(new ThumbnailBuilder().setURL(sticky.thumbnail).setDescription(`${sticky.title} thumbnail`));
  const container = new ContainerBuilder().setAccentColor(BRAND_COLOR);
  if (sticky.thumbnail) container.addSectionComponents(header);
  else container.addTextDisplayComponents(new TextDisplayBuilder().setContent(`## ${sticky.title}\n${sticky.message}`));
  if (sticky.buttonLabel && sticky.buttonUrl) container.addActionRowComponents(new ActionRowBuilder().addComponents(new ButtonBuilder().setLabel(sticky.buttonLabel).setStyle(ButtonStyle.Link).setURL(sticky.buttonUrl)));
  if (controls) container.addActionRowComponents(new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`sticky_configure:${sticky.id}`).setLabel("Configure").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId(`sticky_remove:${sticky.id}`).setLabel("Remove").setStyle(ButtonStyle.Danger)
  ));
  return container.addTextDisplayComponents(new TextDisplayBuilder().setContent(`-# Sticky · ${guild.name} · ID: ${sticky.id}`));
}

async function refreshSticky(sticky, guild) {
  const channel = await guild.channels.fetch(sticky.channelId).catch(() => null);
  if (!channel?.isTextBased()) return null;
  const oldMessage = sticky.messageId ? await channel.messages.fetch(sticky.messageId).catch(() => null) : null;
  if (oldMessage) await oldMessage.delete().catch(() => null);
  const sent = await channel.send({ components: [stickyContainer(sticky, guild)], flags: MessageFlags.IsComponentsV2 }).catch((error) => {
    console.error(`[sticky] Could not repost ${sticky.id}: ${error.message}`);
    return null;
  });
  if (sent) {
    sticky.messageId = sent.id;
    sticky.lastPostedAt = new Date().toISOString();
    saveData();
    await sendAuditLog(guild, "Sticky reposted", `Sticky ${sticky.id} was moved to the bottom of <#${sticky.channelId}> after a new message.`, `${sticky.id}-repost.txt`).catch(() => null);
  }
  return sent;
}

async function refreshStickiesForChannel(guild, channelId) {
  const data = guildData(guild.id);
  const stickies = Object.values(data.stickies).filter((sticky) => sticky.channelId === channelId);
  if (!stickies.length) return;
  const previous = stickyRefreshLocks.get(channelId) || Promise.resolve();
  const current = previous.then(async () => {
    for (const sticky of stickies) await refreshSticky(sticky, guild);
  }).catch((error) => console.error(`[sticky] Refresh failed: ${error.message}`));
  stickyRefreshLocks.set(channelId, current);
  await current;
  if (stickyRefreshLocks.get(channelId) === current) stickyRefreshLocks.delete(channelId);
}

function automodSummary(data) {
  const channels = data.settings.automodChannels.length ? data.settings.automodChannels.map((id) => `<#${id}>`).join(", ") : "All text channels";
  const checks = [data.settings.automodSpam && "spam", data.settings.automodLinks && "links", data.settings.automodImages && "images", data.settings.automodMentions && "spam pings"].filter(Boolean).join(", ") || "none";
  return `Status: **${data.settings.automodEnabled ? "Enabled" : "Disabled"}**\nChannels: ${channels}\nModeration: **${checks}**\nAction: **${data.settings.automodAction}** · Duration: **${data.settings.automodDuration}s**`;
}

function findSticky(data, id) { return data.stickies[id] || null; }

async function welcomeConfigure(interaction, data) {
  const channel = interaction.options.getChannel("channel");
  const title = interaction.options.getString("title");
  const message = interaction.options.getString("message");
  const buttonLabel = interaction.options.getString("button_label");
  const buttonUrl = interaction.options.getString("button_url");
  const button2Label = interaction.options.getString("button2_label");
  const button2Url = interaction.options.getString("button2_url");
  const thumbnail = interaction.options.getAttachment("thumbnail");
  if (thumbnail && !String(thumbnail.contentType || "").startsWith("image/")) {
    await interaction.reply({ components: [v2Notice("Invalid thumbnail", "Upload an image file such as PNG, JPG, GIF or WEBP.", Colors.Red)], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral });
    return;
  }
  if (channel) data.settings.welcomeChannelId = channel.id;
  if (title) data.settings.welcomeTitle = title;
  if (message) data.settings.welcomeMessage = message;
  if (buttonLabel) data.settings.welcomeButtonLabel = buttonLabel;
  if (thumbnail) data.settings.welcomeThumbnail = thumbnail.url;
  if (buttonUrl !== null && !/^https:\/\//i.test(buttonUrl)) return interaction.reply({ components: [v2Notice("Invalid button URL", "Button links must use HTTPS.", Colors.Red)], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral });
  if (button2Url !== null && !/^https:\/\//i.test(button2Url)) return interaction.reply({ components: [v2Notice("Invalid second button URL", "Button links must use HTTPS.", Colors.Red)], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral });
  if (buttonUrl !== null) data.settings.welcomeButtonUrl = buttonUrl || null;
  if (button2Label) data.settings.welcomeButton2Label = button2Label;
  if (button2Url !== null) data.settings.welcomeButton2Url = button2Url || null;
  saveData();
  await interaction.reply({ components: [v2Notice("Welcome saved", `New members will receive the V2 welcome in ${data.settings.welcomeChannelId ? `<#${data.settings.welcomeChannelId}>` : "the configured welcome channel"}.\n\n${automodSafeText(data.settings.welcomeMessage)}`)], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral });
}

function automodSafeText(value) { return String(value || "").slice(0, 700).replace(/@everyone|@here/g, "@​everyone"); }

async function stickyCreate(interaction, data) {
  const channel = interaction.options.getChannel("channel");
  const attachment = interaction.options.getAttachment("thumbnail");
  if (attachment && !String(attachment.contentType || "").startsWith("image/")) return interaction.reply({ components: [v2Notice("Invalid thumbnail", "Upload an image file such as PNG, JPG, GIF or WEBP.", Colors.Red)], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral });
  const buttonUrl = interaction.options.getString("button_url") || null;
  if (buttonUrl && !/^https:\/\//i.test(buttonUrl)) return interaction.reply({ components: [v2Notice("Invalid button URL", "Button links must use HTTPS.", Colors.Red)], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral });
  const sticky = { id: `sticky_${Date.now().toString(36)}`, channelId: channel.id, title: interaction.options.getString("title"), message: interaction.options.getString("message"), thumbnail: attachment?.url || null, buttonLabel: interaction.options.getString("button_label") || null, buttonUrl, messageId: null, createdAt: new Date().toISOString() };
  const sent = await channel.send({ components: [stickyContainer(sticky, interaction.guild)], flags: MessageFlags.IsComponentsV2 }).catch((error) => { console.error(`[sticky] Could not create ${sticky.id}: ${error.message}`); return null; });
  if (!sent) return interaction.reply({ components: [v2Notice("Sticky not posted", "I could not send the V2 panel to that channel.", Colors.Red)], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral });
  sticky.messageId = sent.id; data.stickies[sticky.id] = sticky; saveData();
  await interaction.reply({ components: [v2Notice("Sticky created", `The V2 sticky is live in ${channel}.\nID: \`${sticky.id}\``)], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral });
}

async function stickyList(interaction, data) {
  const list = Object.values(data.stickies);
  const container = new ContainerBuilder().setAccentColor(BRAND_COLOR).addTextDisplayComponents(new TextDisplayBuilder().setContent(`## Sticky library\n${list.length ? "Choose a sticky to manage." : "No stickies have been created yet."}`));
  if (list.length) container.addActionRowComponents(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId("sticky_library").setPlaceholder("Choose from your media library").addOptions(list.slice(0, 25).map((item) => ({ label: item.title.slice(0, 100), value: item.id, description: `${item.channelId === interaction.channelId ? "This channel" : "Sticky panel"} · ${item.id}` })))));
  await interaction.reply({ components: [container], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral });
}

async function automodConfigure(interaction, data) {
  const channel = interaction.options.getChannel("channel");
  if (channel) data.settings.automodChannels = [channel.id];
  for (const [name, key] of [["spam", "automodSpam"], ["links", "automodLinks"], ["images", "automodImages"], ["mentions", "automodMentions"]]) { const value = interaction.options.getBoolean(name); if (value !== null) data.settings[key] = value; }
  const action = interaction.options.getString("action"); if (action) data.settings.automodAction = action;
  const duration = interaction.options.getInteger("duration"); if (duration) data.settings.automodDuration = duration;
  data.settings.automodEnabled = interaction.options.getBoolean("enabled") ?? data.settings.automodEnabled;
  saveData(); await interaction.reply({ components: [v2Notice("Automod configured", automodSummary(data))], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral });
}

async function welcomeCreate(interaction, data) {
  const channel = interaction.options.getChannel("channel");
  data.settings.welcomeChannelId = channel.id; saveData();
  const botMember = interaction.guild.members.me || await interaction.guild.members.fetchMe().catch(() => null);
  if (!botMember?.permissionsIn(channel).has(PermissionFlagsBits.ViewChannel | PermissionFlagsBits.SendMessages)) {
    await interaction.reply({ components: [v2Notice("Welcome panel failed", "Beacon needs View Channel and Send Messages in the selected channel.", Colors.Red)], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral });
    return;
  }
  let sendError = null;
  const sent = await channel.send({ components: [welcomeContainer(data, interaction.guild, false)], flags: MessageFlags.IsComponentsV2 }).catch((error) => { sendError = error; return null; });
  await interaction.reply({ components: [v2Notice(sent ? "Welcome panel posted" : "Welcome panel failed", sent ? `The V2 panel is live in ${channel}.` : `Discord rejected the panel: ${String(sendError?.message || "unknown error").slice(0, 300)}`, sent ? BRAND_COLOR : Colors.Red)], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral });
}

async function welcomeRemove(interaction, data) { data.settings.welcomeChannelId = null; saveData(); await interaction.reply({ components: [v2Notice("Welcome disabled", "New members will no longer receive a welcome panel.")], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral }); }
async function welcomePreview(interaction, data) { await interaction.reply({ components: [welcomeContainer(data, interaction.guild, true)], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral }); }

async function stickyConfigure(interaction, data, id) {
  const sticky = findSticky(data, id); if (!sticky) return interaction.reply({ components: [v2Notice("Sticky not found", "Use /sticky-list to choose a valid media-library item.", Colors.Red)], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral });
  for (const [key, option] of [["title", "title"], ["message", "message"]]) { const value = interaction.options.getString(option); if (value) sticky[key] = value; }
  const image = interaction.options.getAttachment("thumbnail"); if (image) sticky.thumbnail = image.url;
  const channel = await interaction.guild.channels.fetch(sticky.channelId).catch(() => null); const old = sticky.messageId ? await channel?.messages.fetch(sticky.messageId).catch(() => null) : null;
  if (old) await old.edit({ components: [stickyContainer(sticky, interaction.guild)] }).catch(() => null); saveData();
  await interaction.reply({ components: [v2Notice("Sticky updated", `\`${sticky.id}\` was updated in ${channel || "its channel"}.`)], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral });
}

async function stickyRemove(interaction, data, id) {
  const sticky = findSticky(data, id); if (!sticky) return interaction.reply({ components: [v2Notice("Sticky not found", "Use /sticky-list to browse the media library.", Colors.Red)], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral });
  const channel = await interaction.guild.channels.fetch(sticky.channelId).catch(() => null); if (channel && sticky.messageId) await channel.messages.delete(sticky.messageId).catch(() => null); delete data.stickies[id]; saveData();
  await interaction.reply({ components: [v2Notice("Sticky removed", `\`${id}\` was removed from the server.`)], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral });
}

async function automodCommand(interaction, data) {
  if (interaction.commandName === "automod-enable") data.settings.automodEnabled = true;
  if (interaction.commandName === "automod-disable") data.settings.automodEnabled = false;
  saveData(); await interaction.reply({ components: [v2Notice(`Automod ${data.settings.automodEnabled ? "enabled" : "disabled"}`, automodSummary(data))], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral });
}

async function logSetup(interaction, data) {
  const channel = interaction.options.getChannel("channel");
  const enabled = interaction.options.getBoolean("enabled");
  if (channel) data.settings.logChannelId = channel.id;
  if (enabled !== null) data.settings.logChannelEnabled = enabled;
  if (!channel && enabled === null) data.settings.logChannelEnabled = Boolean(data.settings.logChannelId);
  saveData();
  const destination = data.settings.logChannelId ? `<#${data.settings.logChannelId}>` : "not configured";
  await interaction.reply({ components: [v2Notice("Log setup saved", `Status: **${data.settings.logChannelEnabled ? "Enabled" : "Disabled"}**\nDestination: ${destination}\n\nBeacon writes commands, moderation actions, ticket events, message deletions and sent moderation DMs there. Each entry includes a readable TXT audit file.`)], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral });
}

const commands = [
  new SlashCommandBuilder().setName("log-setup").setDescription("Configure the central Beacon audit log channel.").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).addChannelOption((o) => o.setName("channel").setDescription("Where audit events should be posted").addChannelTypes(ChannelType.GuildText)).addBooleanOption((o) => o.setName("enabled").setDescription("Enable or disable central logging")),
  new SlashCommandBuilder().setName("welcome-create").setDescription("Post the configured Components V2 welcome panel.").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).addChannelOption((o) => o.setName("channel").setDescription("Where to post it").addChannelTypes(ChannelType.GuildText).setRequired(true)),
  new SlashCommandBuilder().setName("welcome-configure").setDescription("Configure welcome text, two buttons and thumbnail upload.").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).addChannelOption((o) => o.setName("channel").setDescription("Welcome channel").addChannelTypes(ChannelType.GuildText)).addStringOption((o) => o.setName("title").setDescription("Panel title; supports {server}, {servermember}").setMaxLength(100)).addStringOption((o) => o.setName("message").setDescription("Panel message; supports {user}, {server}, {servermember}").setMaxLength(1800)).addStringOption((o) => o.setName("button_label").setDescription("First button label").setMaxLength(80)).addStringOption((o) => o.setName("button_url").setDescription("Optional HTTPS link for the first button; empty restores Start here").setMaxLength(500)).addStringOption((o) => o.setName("button2_label").setDescription("Second button label").setMaxLength(80)).addStringOption((o) => o.setName("button2_url").setDescription("Optional HTTPS link for the second button").setMaxLength(500)).addAttachmentOption((o) => o.setName("thumbnail").setDescription("Upload an image thumbnail")),
  new SlashCommandBuilder().setName("welcome-remove").setDescription("Disable welcome messages for new members.").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  new SlashCommandBuilder().setName("welcome-preview").setDescription("Preview the configured Components V2 welcome panel.").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  new SlashCommandBuilder().setName("sticky-create").setDescription("Create a Components V2 sticky panel.").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).addChannelOption((o) => o.setName("channel").setDescription("Where to post the sticky").addChannelTypes(ChannelType.GuildText).setRequired(true)).addStringOption((o) => o.setName("title").setDescription("Sticky title").setMaxLength(100).setRequired(true)).addStringOption((o) => o.setName("message").setDescription("Sticky content").setMaxLength(1800).setRequired(true)).addAttachmentOption((o) => o.setName("thumbnail").setDescription("Upload a thumbnail")).addStringOption((o) => o.setName("button_label").setDescription("Optional link button label").setMaxLength(80)).addStringOption((o) => o.setName("button_url").setDescription("Optional HTTPS button URL").setMaxLength(500)),
  new SlashCommandBuilder().setName("sticky-configure").setDescription("Configure an existing V2 sticky.").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).addStringOption((o) => o.setName("sticky_id").setDescription("ID from /sticky-list").setRequired(true)).addStringOption((o) => o.setName("title").setDescription("New title").setMaxLength(100)).addStringOption((o) => o.setName("message").setDescription("New content").setMaxLength(1800)).addAttachmentOption((o) => o.setName("thumbnail").setDescription("Replace thumbnail")),
  new SlashCommandBuilder().setName("sticky-remove").setDescription("Remove a V2 sticky panel.").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).addStringOption((o) => o.setName("sticky_id").setDescription("ID from /sticky-list").setRequired(true)),
  new SlashCommandBuilder().setName("sticky-list").setDescription("Browse your sticky media library.").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  new SlashCommandBuilder().setName("automod-enable").setDescription("Enable configured automod rules.").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  new SlashCommandBuilder().setName("automod-disable").setDescription("Disable automod without losing its configuration.").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  new SlashCommandBuilder().setName("automod-configure").setDescription("Configure channels, rules, action and duration for automod.").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).addChannelOption((o) => o.setName("channel").setDescription("Only moderate this channel").addChannelTypes(ChannelType.GuildText)).addBooleanOption((o) => o.setName("enabled").setDescription("Enable immediately")).addBooleanOption((o) => o.setName("spam").setDescription("Moderate spam")).addBooleanOption((o) => o.setName("links").setDescription("Moderate links")).addBooleanOption((o) => o.setName("images").setDescription("Moderate images/files")).addBooleanOption((o) => o.setName("mentions").setDescription("Moderate spam pings")).addStringOption((o) => o.setName("action").setDescription("Action taken").addChoices({ name: "Delete", value: "delete" }, { name: "Timeout", value: "timeout" }, { name: "Kick", value: "kick" }, { name: "Ban", value: "ban" }, { name: "Log only", value: "log" })).addIntegerOption((o) => o.setName("duration").setDescription("Timeout duration in seconds").setMinValue(10).setMaxValue(2419200)),
  new SlashCommandBuilder().setName("automod-status").setDescription("Show the current automod configuration.").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  ...purgeCommands,

  new SlashCommandBuilder()
    .setName("poll-create")
    .setDescription("Create a V2 poll with live participant counts.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addStringOption((opt) => opt.setName("title").setDescription("Poll title").setMaxLength(100).setRequired(true))
    .addIntegerOption((opt) => opt.setName("duration").setDescription("Duration in minutes").setMinValue(1).setMaxValue(10080).setRequired(true))
    .addStringOption((opt) => opt.setName("option_1").setDescription("First option").setMaxLength(80).setRequired(true))
    .addStringOption((opt) => opt.setName("option_2").setDescription("Second option").setMaxLength(80).setRequired(true))
    .addStringOption((opt) => opt.setName("description").setDescription("Poll description").setMaxLength(900).setRequired(false))
    .addStringOption((opt) => opt.setName("option_3").setDescription("Third option").setMaxLength(80).setRequired(false))
    .addStringOption((opt) => opt.setName("option_4").setDescription("Fourth option").setMaxLength(80).setRequired(false))
    .addStringOption((opt) => opt.setName("option_5").setDescription("Fifth option").setMaxLength(80).setRequired(false))
    .addStringOption((opt) => opt.setName("thumbnail").setDescription("Optional HTTPS thumbnail URL").setMaxLength(500).setRequired(false)),

  new SlashCommandBuilder()
    .setName("poll-edit")
    .setDescription("Edit an existing Beacon poll.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addStringOption((opt) => opt.setName("poll_id").setDescription("Poll ID from the footer").setMaxLength(60).setRequired(true))
    .addStringOption((opt) => opt.setName("title").setDescription("New poll title").setMaxLength(100).setRequired(false))
    .addStringOption((opt) => opt.setName("description").setDescription("New poll description").setMaxLength(900).setRequired(false))
    .addIntegerOption((opt) => opt.setName("duration").setDescription("Reset duration in minutes").setMinValue(1).setMaxValue(10080).setRequired(false))
    .addStringOption((opt) => opt.setName("option_1").setDescription("Replace options: provide at least two").setMaxLength(80).setRequired(false))
    .addStringOption((opt) => opt.setName("option_2").setDescription("Second replacement option").setMaxLength(80).setRequired(false))
    .addStringOption((opt) => opt.setName("option_3").setDescription("Third replacement option").setMaxLength(80).setRequired(false))
    .addStringOption((opt) => opt.setName("option_4").setDescription("Fourth replacement option").setMaxLength(80).setRequired(false))
    .addStringOption((opt) => opt.setName("option_5").setDescription("Fifth replacement option").setMaxLength(80).setRequired(false))
    .addStringOption((opt) => opt.setName("thumbnail").setDescription("New HTTPS thumbnail URL; empty clears it").setMaxLength(500).setRequired(false)),

  new SlashCommandBuilder()
    .setName("poll-delete")
    .setDescription("Delete an existing Beacon poll.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addStringOption((opt) => opt.setName("poll_id").setDescription("Poll ID from the footer").setMaxLength(60).setRequired(true)),

  new SlashCommandBuilder()
    .setName("ban")
    .setDescription("Ban a user with a Components V2 confirmation.")
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addUserOption((opt) =>
      opt
        .setName("user")
        .setDescription("User to ban")
        .setRequired(true)
    )
    .addStringOption((opt) =>
      opt
        .setName("reason")
        .setDescription("Reason for the ban")
        .setMaxLength(500)
        .setRequired(false)
    )
    .addIntegerOption((opt) =>
      opt
        .setName("delete_days")
        .setDescription("Delete messages from the last 0-7 days")
        .setMinValue(0)
        .setMaxValue(7)
        .setRequired(false)
    )
    .addBooleanOption((opt) => opt.setName("dm").setDescription("Send the banned user a branded moderation DM")),

  new SlashCommandBuilder()
    .setName("timeout")
    .setDescription("Timeout a member with a Components V2 confirmation and optional DM.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption((opt) => opt.setName("user").setDescription("Member to timeout").setRequired(true))
    .addIntegerOption((opt) => opt.setName("duration").setDescription("Timeout duration in seconds").setMinValue(10).setMaxValue(2419200).setRequired(true))
    .addStringOption((opt) => opt.setName("reason").setDescription("Reason for the timeout").setMaxLength(500))
    .addBooleanOption((opt) => opt.setName("dm").setDescription("Send the member a branded moderation DM")),

  new SlashCommandBuilder()
    .setName("ban-id")
    .setDescription("Ban a user by ID, even before they join.")
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addStringOption((opt) =>
      opt
        .setName("user_id")
        .setDescription("Discord user ID to ban")
        .setMinLength(17)
        .setMaxLength(22)
        .setRequired(true)
    )
    .addStringOption((opt) =>
      opt
        .setName("reason")
        .setDescription("Reason for the ban")
        .setMaxLength(500)
        .setRequired(false)
    )
    .addIntegerOption((opt) =>
      opt
        .setName("delete_days")
        .setDescription("Delete messages from the last 0-7 days")
        .setMinValue(0)
        .setMaxValue(7)
        .setRequired(false)
    )
    .addBooleanOption((opt) => opt.setName("dm").setDescription("Send the user a branded moderation DM")),

  new SlashCommandBuilder()
    .setName("unban")
    .setDescription("Unban a user with a Components V2 confirmation.")
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addUserOption((opt) =>
      opt
        .setName("user")
        .setDescription("User to unban")
        .setRequired(true)
    )
    .addStringOption((opt) =>
      opt
        .setName("reason")
        .setDescription("Reason for the unban")
        .setMaxLength(500)
        .setRequired(false)
    ),

  new SlashCommandBuilder()
    .setName("unban-id")
    .setDescription("Unban a user by Discord user ID.")
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addStringOption((opt) =>
      opt
        .setName("user_id")
        .setDescription("Discord user ID to unban")
        .setMinLength(17)
        .setMaxLength(22)
        .setRequired(true)
    )
    .addStringOption((opt) =>
      opt
        .setName("reason")
        .setDescription("Reason for the unban")
        .setMaxLength(500)
        .setRequired(false)
    ),

  new SlashCommandBuilder()
    .setName("kick")
    .setDescription("Kick a member with a Components V2 confirmation and optional DM.")
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
    .addUserOption((opt) => opt.setName("user").setDescription("Member to kick").setRequired(true))
    .addStringOption((opt) => opt.setName("reason").setDescription("Reason for the kick").setMaxLength(500))
    .addBooleanOption((opt) => opt.setName("dm").setDescription("Send the member a branded moderation DM")),

  new SlashCommandBuilder()
    .setName("untimeout")
    .setDescription("Remove a member's timeout early.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption((opt) => opt.setName("user").setDescription("Member to untimeout").setRequired(true))
    .addStringOption((opt) => opt.setName("reason").setDescription("Reason").setMaxLength(500)),

  new SlashCommandBuilder()
    .setName("warn")
    .setDescription("Warn a member. Warnings are saved and can be listed with /warnings.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption((opt) => opt.setName("user").setDescription("Member to warn").setRequired(true))
    .addStringOption((opt) => opt.setName("reason").setDescription("Reason for the warning").setMaxLength(500).setRequired(true))
    .addBooleanOption((opt) => opt.setName("dm").setDescription("DM the member about the warning (default: on)")),

  new SlashCommandBuilder()
    .setName("warnings")
    .setDescription("Show all warnings of a member.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption((opt) => opt.setName("user").setDescription("Member to check").setRequired(true)),

  new SlashCommandBuilder()
    .setName("warn-clear")
    .setDescription("Remove one warning or all warnings of a member.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption((opt) => opt.setName("user").setDescription("Member").setRequired(true))
    .addStringOption((opt) => opt.setName("warn_id").setDescription("Only remove this warning ID (leave empty to clear all)").setMaxLength(20)),

  new SlashCommandBuilder()
    .setName("lock")
    .setDescription("Lock a channel so only staff can write.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addChannelOption((opt) => opt.setName("channel").setDescription("Channel to lock (default: this one)").addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement))
    .addStringOption((opt) => opt.setName("reason").setDescription("Reason").setMaxLength(300)),

  new SlashCommandBuilder()
    .setName("unlock")
    .setDescription("Unlock a channel that was locked with /lock.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addChannelOption((opt) => opt.setName("channel").setDescription("Channel to unlock (default: this one)").addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement))
    .addStringOption((opt) => opt.setName("reason").setDescription("Reason").setMaxLength(300)),

  new SlashCommandBuilder()
    .setName("slowmode")
    .setDescription("Set the slowmode of a channel (0 = off).")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addIntegerOption((opt) => opt.setName("seconds").setDescription("Seconds between messages, 0-21600").setMinValue(0).setMaxValue(21600).setRequired(true))
    .addChannelOption((opt) => opt.setName("channel").setDescription("Channel (default: this one)").addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)),

  new SlashCommandBuilder()
    .setName("tempban")
    .setDescription("Ban a user for a limited time. Beacon unbans them automatically.")
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addUserOption((opt) => opt.setName("user").setDescription("User to tempban").setRequired(true))
    .addStringOption((opt) => opt.setName("duration").setDescription("e.g. 1h, 3d, 2w (max 365d)").setMaxLength(20).setRequired(true))
    .addStringOption((opt) => opt.setName("reason").setDescription("Reason").setMaxLength(500))
    .addIntegerOption((opt) => opt.setName("delete_days").setDescription("Delete messages from the last 0-7 days").setMinValue(0).setMaxValue(7))
    .addBooleanOption((opt) => opt.setName("dm").setDescription("Send the user a branded moderation DM")),

  new SlashCommandBuilder()
    .setName("softban")
    .setDescription("Ban and instantly unban: removes the member and deletes their recent messages.")
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addUserOption((opt) => opt.setName("user").setDescription("Member to softban").setRequired(true))
    .addStringOption((opt) => opt.setName("reason").setDescription("Reason").setMaxLength(500))
    .addIntegerOption((opt) => opt.setName("delete_days").setDescription("Delete messages from the last 1-7 days (default 7)").setMinValue(1).setMaxValue(7))
    .addBooleanOption((opt) => opt.setName("dm").setDescription("Send the member a branded moderation DM")),

  new SlashCommandBuilder()
    .setName("warn-config")
    .setDescription("Automatic punishments when members reach a number of warnings.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addIntegerOption((opt) => opt.setName("timeout_at").setDescription("Timeout at this many warnings (0 = off)").setMinValue(0).setMaxValue(50))
    .addIntegerOption((opt) => opt.setName("timeout_minutes").setDescription("Timeout length in minutes (default 60)").setMinValue(1).setMaxValue(40320))
    .addIntegerOption((opt) => opt.setName("kick_at").setDescription("Kick at this many warnings (0 = off)").setMinValue(0).setMaxValue(50))
    .addIntegerOption((opt) => opt.setName("ban_at").setDescription("Ban at this many warnings (0 = off)").setMinValue(0).setMaxValue(50)),

  new SlashCommandBuilder()
    .setName("userinfo")
    .setDescription("Show account age, join date, roles and warnings of a user.")
    .addUserOption((opt) => opt.setName("user").setDescription("User (default: you)")),

  new SlashCommandBuilder()
    .setName("avatar")
    .setDescription("Show a user's avatar in full size.")
    .addUserOption((opt) => opt.setName("user").setDescription("User (default: you)")),

  new SlashCommandBuilder()
    .setName("roleinfo")
    .setDescription("Show details about a role.")
    .addRoleOption((opt) => opt.setName("role").setDescription("Role").setRequired(true)),

  new SlashCommandBuilder()
    .setName("remind")
    .setDescription("Set reminders for yourself.")
    .addSubcommand((sub) => sub.setName("set").setDescription("Create a reminder.")
      .addStringOption((opt) => opt.setName("time").setDescription("In how long? e.g. 10m, 2h, 1d").setMaxLength(20).setRequired(true))
      .addStringOption((opt) => opt.setName("message").setDescription("What should I remind you about?").setMaxLength(1000).setRequired(true))
      .addBooleanOption((opt) => opt.setName("in_channel").setDescription("Remind you in this channel instead of DM")))
    .addSubcommand((sub) => sub.setName("list").setDescription("Show your open reminders."))
    .addSubcommand((sub) => sub.setName("delete").setDescription("Delete a reminder.")
      .addStringOption((opt) => opt.setName("reminder_id").setDescription("ID from /remind list").setRequired(true))),

  new SlashCommandBuilder()
    .setName("afk")
    .setDescription("Set yourself AFK. Beacon tells people who ping you.")
    .addStringOption((opt) => opt.setName("reason").setDescription("Why are you away?").setMaxLength(200)),

  new SlashCommandBuilder()
    .setName("suggest")
    .setDescription("Post a suggestion for the server.")
    .addStringOption((opt) => opt.setName("idea").setDescription("Your suggestion").setMaxLength(1500).setRequired(true)),

  new SlashCommandBuilder()
    .setName("suggestion")
    .setDescription("Manage server suggestions.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand((sub) => sub.setName("setup").setDescription("Choose the suggestion channel.")
      .addChannelOption((opt) => opt.setName("channel").setDescription("Where suggestions are posted").addChannelTypes(ChannelType.GuildText).setRequired(true))
      .addBooleanOption((opt) => opt.setName("threads").setDescription("Create a discussion thread for each suggestion")))
    .addSubcommand((sub) => sub.setName("approve").setDescription("Approve a suggestion.")
      .addStringOption((opt) => opt.setName("suggestion_id").setDescription("ID, number or message ID").setRequired(true))
      .addStringOption((opt) => opt.setName("reason").setDescription("Response to the author").setMaxLength(500)))
    .addSubcommand((sub) => sub.setName("deny").setDescription("Deny a suggestion.")
      .addStringOption((opt) => opt.setName("suggestion_id").setDescription("ID, number or message ID").setRequired(true))
      .addStringOption((opt) => opt.setName("reason").setDescription("Response to the author").setMaxLength(500)))
    .addSubcommand((sub) => sub.setName("consider").setDescription("Mark a suggestion as under consideration.")
      .addStringOption((opt) => opt.setName("suggestion_id").setDescription("ID, number or message ID").setRequired(true))
      .addStringOption((opt) => opt.setName("reason").setDescription("Response to the author").setMaxLength(500))),

  new SlashCommandBuilder()
    .setName("starboard")
    .setDescription("Highlight popular messages in a starboard channel.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand((sub) => sub.setName("setup").setDescription("Set up the starboard.")
      .addChannelOption((opt) => opt.setName("channel").setDescription("Starboard channel").addChannelTypes(ChannelType.GuildText).setRequired(true))
      .addIntegerOption((opt) => opt.setName("threshold").setDescription("Reactions needed (default 3)").setMinValue(1).setMaxValue(100))
      .addStringOption((opt) => opt.setName("emoji").setDescription("Emoji to count (default ⭐)").setMaxLength(60))
      .addBooleanOption((opt) => opt.setName("self_star").setDescription("Count the author's own reaction (default: no)")))
    .addSubcommand((sub) => sub.setName("disable").setDescription("Turn the starboard off.")),

  new SlashCommandBuilder()
    .setName("verify")
    .setDescription("Post a verification panel: members click a button to get a role.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addRoleOption((opt) => opt.setName("role").setDescription("Role given after verifying").setRequired(true))
    .addChannelOption((opt) => opt.setName("channel").setDescription("Where to post the panel (default: here)").addChannelTypes(ChannelType.GuildText))
    .addStringOption((opt) => opt.setName("message").setDescription("Panel text. Use \\n for new lines.").setMaxLength(1500))
    .addIntegerOption((opt) => opt.setName("min_account_age").setDescription("Reject accounts younger than this many days").setMinValue(1).setMaxValue(3650)),

  new SlashCommandBuilder()
    .setName("antiraid")
    .setDescription("Detect join waves and lock the server down automatically.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand((sub) => sub.setName("enable").setDescription("Turn anti-raid on.")
      .addIntegerOption((opt) => opt.setName("joins").setDescription("Joins that trigger raid mode (default 8)").setMinValue(3).setMaxValue(100))
      .addIntegerOption((opt) => opt.setName("seconds").setDescription("Within how many seconds (default 15)").setMinValue(5).setMaxValue(300))
      .addStringOption((opt) => opt.setName("action").setDescription("What happens to people joining during raid mode").addChoices(
        { name: "Only alert (default)", value: "alert" },
        { name: "Timeout for 1 hour", value: "timeout" },
        { name: "Kick", value: "kick" })))
    .addSubcommand((sub) => sub.setName("disable").setDescription("Turn anti-raid off."))
    .addSubcommand((sub) => sub.setName("status").setDescription("Show anti-raid settings and state."))
    .addSubcommand((sub) => sub.setName("end").setDescription("End an active raid mode now.")),

  new SlashCommandBuilder()
    .setName("say")
    .setDescription("Let Beacon send a message. Use \\n for a new line.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addStringOption((opt) => opt.setName("message").setDescription("What Beacon should say").setMaxLength(2000).setRequired(true))
    .addChannelOption((opt) => opt.setName("channel").setDescription("Where to send it (default: this channel)").addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement))
    .addBooleanOption((opt) => opt.setName("ping").setDescription("Let mentions in the message actually ping (default: off)")),

  new SlashCommandBuilder()
    .setName("giveaway")
    .setDescription("Run giveaways with requirements, bonus entries and rerolls.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand((sub) => sub.setName("start").setDescription("Start a new giveaway.")
      .addStringOption((opt) => opt.setName("prize").setDescription("What can people win?").setMaxLength(200).setRequired(true))
      .addStringOption((opt) => opt.setName("duration").setDescription("e.g. 30m, 2h, 1d12h, 1w").setMaxLength(20).setRequired(true))
      .addIntegerOption((opt) => opt.setName("winners").setDescription("Number of winners (default 1)").setMinValue(1).setMaxValue(20))
      .addStringOption((opt) => opt.setName("description").setDescription("Extra text shown in the giveaway").setMaxLength(1000))
      .addChannelOption((opt) => opt.setName("channel").setDescription("Where to post it (default: this channel)").addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement))
      .addRoleOption((opt) => opt.setName("required_role").setDescription("Only members with this role can join"))
      .addRoleOption((opt) => opt.setName("bonus_role").setDescription("Members with this role get 2x entries"))
      .addIntegerOption((opt) => opt.setName("min_account_age").setDescription("Minimum Discord account age in days (anti-alt)").setMinValue(1).setMaxValue(3650))
      .addStringOption((opt) => opt.setName("thumbnail").setDescription("HTTPS image URL shown next to the prize")))
    .addSubcommand((sub) => sub.setName("end").setDescription("End a giveaway now and draw the winners.")
      .addStringOption((opt) => opt.setName("giveaway_id").setDescription("Giveaway ID or message ID").setRequired(true)))
    .addSubcommand((sub) => sub.setName("reroll").setDescription("Draw new winners for an ended giveaway.")
      .addStringOption((opt) => opt.setName("giveaway_id").setDescription("Giveaway ID or message ID").setRequired(true))
      .addIntegerOption((opt) => opt.setName("winners").setDescription("How many new winners (default 1)").setMinValue(1).setMaxValue(20)))
    .addSubcommand((sub) => sub.setName("cancel").setDescription("Cancel a running giveaway without winners.")
      .addStringOption((opt) => opt.setName("giveaway_id").setDescription("Giveaway ID or message ID").setRequired(true)))
    .addSubcommand((sub) => sub.setName("edit").setDescription("Edit a running or paused giveaway.")
      .addStringOption((opt) => opt.setName("giveaway_id").setDescription("Giveaway ID or message ID").setRequired(true))
      .addStringOption((opt) => opt.setName("prize").setDescription("New prize").setMaxLength(200))
      .addStringOption((opt) => opt.setName("description").setDescription("New description (\"none\" removes it)").setMaxLength(1000))
      .addIntegerOption((opt) => opt.setName("winners").setDescription("New number of winners").setMinValue(1).setMaxValue(20))
      .addStringOption((opt) => opt.setName("duration").setDescription("New time left from now, e.g. 2h").setMaxLength(20))
      .addStringOption((opt) => opt.setName("add_time").setDescription("Add time on top, e.g. 30m").setMaxLength(20))
      .addRoleOption((opt) => opt.setName("required_role").setDescription("New required role"))
      .addRoleOption((opt) => opt.setName("bonus_role").setDescription("New 2x entries role"))
      .addIntegerOption((opt) => opt.setName("min_account_age").setDescription("Minimum account age in days (0 removes it)").setMinValue(0).setMaxValue(3650))
      .addStringOption((opt) => opt.setName("thumbnail").setDescription("New HTTPS image URL (\"none\" removes it)"))
      .addBooleanOption((opt) => opt.setName("clear_requirements").setDescription("Remove required role, bonus role and account age")))
    .addSubcommand((sub) => sub.setName("pause").setDescription("Pause a giveaway: the timer stops and nobody can join.")
      .addStringOption((opt) => opt.setName("giveaway_id").setDescription("Giveaway ID or message ID").setRequired(true)))
    .addSubcommand((sub) => sub.setName("resume").setDescription("Resume a paused giveaway.")
      .addStringOption((opt) => opt.setName("giveaway_id").setDescription("Giveaway ID or message ID").setRequired(true)))
    .addSubcommand((sub) => sub.setName("delete").setDescription("Delete a giveaway and its message completely.")
      .addStringOption((opt) => opt.setName("giveaway_id").setDescription("Giveaway ID or message ID").setRequired(true)))
    .addSubcommand((sub) => sub.setName("entries").setDescription("Show who joined a giveaway.")
      .addStringOption((opt) => opt.setName("giveaway_id").setDescription("Giveaway ID or message ID").setRequired(true)))
    .addSubcommand((sub) => sub.setName("list").setDescription("List all running giveaways.")),

  new SlashCommandBuilder()
    .setName("help")
    .setDescription("Show Beacon commands and quick actions."),

  new SlashCommandBuilder()
    .setName("badges")
    .setDescription("Browse every Beacon badge and its unlock path."),

  new SlashCommandBuilder()
    .setName("quickstart")
    .setDescription("Show the recommended Beacon setup flow for this server."),

  new SlashCommandBuilder()
    .setName("setup")
    .setDescription("Configure Beacon channels and default member role.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addChannelOption((opt) =>
      opt
        .setName("welcome")
        .setDescription("Channel for new member welcomes")
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(false)
    )
    .addChannelOption((opt) =>
      opt
        .setName("logs")
        .setDescription("Channel for system and moderation logs")
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(false)
    )
    .addChannelOption((opt) =>
      opt
        .setName("onboarding")
        .setDescription("Channel for onboarding")
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(false)
    )
    .addRoleOption((opt) =>
      opt
        .setName("member_role")
        .setDescription("Role given to new members")
        .setRequired(false)
    ),

  new SlashCommandBuilder()
    .setName("honeypot-setup")
    .setDescription("Configure a protected anti-spam honeypot channel.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  new SlashCommandBuilder()
    .setName("honeypot-disable")
    .setDescription("Disable the configured honeypot without deleting its channel.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  new SlashCommandBuilder()
    .setName("honeypot-configure")
    .setDescription("Configure the honeypot using the full configuration command.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addChannelOption((opt) => opt.setName("channel").setDescription("Channel to protect").addChannelTypes(ChannelType.GuildText).setRequired(true))
    .addBooleanOption((opt) => opt.setName("enabled").setDescription("Enable protection now").setRequired(true))
    .addStringOption((opt) => opt
      .setName("action")
      .setDescription("What happens to a user who posts there")
      .addChoices(
        { name: "Ban", value: "ban" },
        { name: "Kick", value: "kick" },
        { name: "Timeout (10 minutes)", value: "timeout" },
        { name: "Log only", value: "none" },
      )
      .setRequired(false))
    .addBooleanOption((opt) => opt.setName("delete").setDescription("Delete triggering messages").setRequired(false)),

  new SlashCommandBuilder()
    .setName("dmca-info")
    .setDescription("Show the DMCA domain verification guidance for Beacon."),

  new SlashCommandBuilder()
    .setName("health")
    .setDescription("Show this server's community health score."),

  new SlashCommandBuilder()
    .setName("dashboard")
    .setDescription("Open the Beacon server dashboard inside Discord."),

  new SlashCommandBuilder()
    .setName("emoji-steal")
    .setDescription("Steal one custom emoji into this server.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuildExpressions)
    .addStringOption((opt) =>
      opt
        .setName("emoji")
        .setDescription("Custom emoji to steal, like <:name:id> or <a:name:id>")
        .setMaxLength(120)
        .setRequired(true)
    )
    .addBooleanOption((opt) =>
      opt
        .setName("keep_name")
        .setDescription("Keep the original emoji name")
        .setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName("emoji-steal-bulk")
    .setDescription("Steal multiple custom emojis into this server.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuildExpressions)
    .addStringOption((opt) =>
      opt
        .setName("emojis")
        .setDescription("Custom emojis to steal, separated by spaces")
        .setMaxLength(1800)
        .setRequired(true)
    )
    .addBooleanOption((opt) =>
      opt
        .setName("keep_name")
        .setDescription("Keep the original emoji names")
        .setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName("announce")
    .setDescription("Send a clean announcement embed.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addChannelOption((opt) =>
      opt
        .setName("channel")
        .setDescription("Where the announcement should be posted")
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(true)
    )
    .addStringOption((opt) =>
      opt
        .setName("title")
        .setDescription("Announcement title")
        .setMaxLength(100)
        .setRequired(true)
    )
    .addStringOption((opt) =>
      opt
        .setName("message")
        .setDescription("Announcement body")
        .setMaxLength(1800)
        .setRequired(true)
    )
    .addBooleanOption((opt) =>
      opt
        .setName("ping_everyone")
        .setDescription("Mention @everyone")
        .setRequired(false)
    ),

  new SlashCommandBuilder()
    .setName("onboarding")
    .setDescription("Post the onboarding panel.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addChannelOption((opt) =>
      opt
        .setName("channel")
        .setDescription("Where the panel should be posted")
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName("dmwelcome")
    .setDescription("Turn join DMs on or off and set the message.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addBooleanOption((opt) =>
      opt
        .setName("enabled")
        .setDescription("Send a DM when someone joins")
        .setRequired(true)
    )
    .addStringOption((opt) =>
      opt
        .setName("message")
        .setDescription("DM text. Supports {user}, {server}, {memberCount}")
        .setMaxLength(1500)
        .setRequired(false)
    ),

  new SlashCommandBuilder()
    .setName("ticketsetup")
    .setDescription("Customize Beacon tickets.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addChannelOption((opt) =>
      opt
        .setName("category")
        .setDescription("Category where ticket channels should be created")
        .addChannelTypes(ChannelType.GuildCategory)
        .setRequired(false)
    )
    .addRoleOption((opt) =>
      opt
        .setName("support_role")
        .setDescription("Role that can see and manage tickets")
        .setRequired(false)
    )
    .addStringOption((opt) =>
      opt
        .setName("panel_title")
        .setDescription("Title shown on the public ticket panel")
        .setMaxLength(100)
        .setRequired(false)
    )
    .addStringOption((opt) =>
      opt
        .setName("panel_message")
        .setDescription("Text shown on the public ticket panel")
        .setMaxLength(1000)
        .setRequired(false)
    )
    .addStringOption((opt) =>
      opt
        .setName("panel_rules")
        .setDescription("Small rules block shown on the ticket panel")
        .setMaxLength(1000)
        .setRequired(false)
    )
    .addStringOption((opt) =>
      opt
        .setName("button_label")
        .setDescription("Text on the open ticket button")
        .setMaxLength(80)
        .setRequired(false)
    )
    .addStringOption((opt) =>
      opt
        .setName("claim_label")
        .setDescription("Text on the claim button inside tickets")
        .setMaxLength(80)
        .setRequired(false)
    )
    .addStringOption((opt) =>
      opt
        .setName("close_label")
        .setDescription("Text on the close button inside tickets")
        .setMaxLength(80)
        .setRequired(false)
    )
    .addStringOption((opt) =>
      opt
        .setName("welcome_title")
        .setDescription("Title shown inside new ticket channels")
        .setMaxLength(100)
        .setRequired(false)
    )
    .addStringOption((opt) =>
      opt
        .setName("welcome_message")
        .setDescription("Text shown inside new tickets. Supports {user}, {username}, {server}")
        .setMaxLength(1500)
        .setRequired(false)
    )
    .addStringOption((opt) =>
      opt
        .setName("name_format")
        .setDescription("Channel format. Supports {username}, {userId}, {count}")
        .setMaxLength(80)
        .setRequired(false)
    )
    .addStringOption((opt) =>
      opt
        .setName("close_message")
        .setDescription("Message used when a ticket is closed. Supports {user}, {server}")
        .setMaxLength(1000)
        .setRequired(false)
    )
    .addStringOption((opt) =>
      opt
        .setName("subject_label")
        .setDescription("Modal question title for the ticket subject")
        .setMaxLength(45)
        .setRequired(false)
    )
    .addStringOption((opt) =>
      opt
        .setName("details_label")
        .setDescription("Modal question title for ticket details")
        .setMaxLength(45)
        .setRequired(false)
    )
    .addStringOption((opt) =>
      opt
        .setName("details_placeholder")
        .setDescription("Placeholder text inside the details box")
        .setMaxLength(100)
        .setRequired(false)
    )
    .addIntegerOption((opt) =>
      opt
        .setName("max_open")
        .setDescription("Max open tickets per member")
        .setMinValue(1)
        .setMaxValue(10)
        .setRequired(false)
    )
    .addBooleanOption((opt) =>
      opt
        .setName("dm_transcript")
        .setDescription("DM the transcript to the ticket owner when closed")
        .setRequired(false)
    )
    .addChannelOption((opt) =>
      opt
        .setName("log_channel")
        .setDescription("Optional channel for ticket logs")
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(false)
    )
    .addChannelOption((opt) =>
      opt
        .setName("review_channel")
        .setDescription("Optional channel for ticket ratings")
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(false)
    )
    .addChannelOption((opt) =>
      opt
        .setName("archive_category")
        .setDescription("Optional category for archived tickets")
        .addChannelTypes(ChannelType.GuildCategory)
        .setRequired(false)
    )
    .addBooleanOption((opt) =>
      opt
        .setName("archive_on_close")
        .setDescription("Archive tickets when closed instead of deleting them")
        .setRequired(false)
    )
    .addBooleanOption((opt) =>
      opt
        .setName("rating_enabled")
        .setDescription("Ask ticket owners for a 1-5 star rating after closing")
        .setRequired(false)
    ),

  new SlashCommandBuilder()
    .setName("ticketpanel")
    .setDescription("Post the customizable ticket panel.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addChannelOption((opt) =>
      opt
        .setName("channel")
        .setDescription("Where the ticket panel should be posted")
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName("ticket")
    .setDescription("Manage the current ticket.")
    .addSubcommand((sub) =>
      sub
        .setName("priority")
        .setDescription("Set the current ticket priority.")
        .addStringOption((opt) =>
          opt
            .setName("level")
            .setDescription("Ticket priority")
            .addChoices(
              { name: "Low", value: "low" },
              { name: "Medium", value: "medium" },
              { name: "High", value: "high" },
              { name: "Urgent", value: "urgent" },
            )
            .setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName("transfer")
        .setDescription("Transfer this ticket to another staff member.")
        .addUserOption((opt) =>
          opt
            .setName("user")
            .setDescription("Staff member to take this ticket")
            .setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName("rating")
        .setDescription("Send the ticket owner a 1-5 star rating request.")
    )
    .addSubcommand((sub) =>
      sub
        .setName("archive")
        .setDescription("Archive this ticket instead of deleting it.")
        .addStringOption((opt) =>
          opt
            .setName("reason")
            .setDescription("Optional archive reason")
            .setMaxLength(500)
            .setRequired(false)
        )
    ),

  new SlashCommandBuilder()
    .setName("ticketclose")
    .setDescription("Close the current ticket and create a transcript.")
    .addStringOption((opt) =>
      opt
        .setName("reason")
        .setDescription("Optional close reason")
        .setMaxLength(500)
        .setRequired(false)
    ),

  new SlashCommandBuilder()
    .setName("ticketadd")
    .setDescription("Add a member to this ticket.")
    .addUserOption((opt) =>
      opt
        .setName("user")
        .setDescription("Member to add")
        .setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName("ticketremove")
    .setDescription("Remove a member from this ticket.")
    .addUserOption((opt) =>
      opt
        .setName("user")
        .setDescription("Member to remove")
        .setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName("ticketrename")
    .setDescription("Rename the current ticket channel.")
    .addStringOption((opt) =>
      opt
        .setName("name")
        .setDescription("New ticket channel name")
        .setMaxLength(80)
        .setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName("ticketinfo")
    .setDescription("Show details for the current ticket."),

  new SlashCommandBuilder()
    .setName("ticketstats")
    .setDescription("Show ticket system stats.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  new SlashCommandBuilder()
    .setName("rolepanel")
    .setDescription("Post a role selection menu.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addChannelOption((opt) =>
      opt
        .setName("channel")
        .setDescription("Where the panel should be posted")
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(true)
    )
    .addRoleOption((opt) =>
      opt
        .setName("role_1")
        .setDescription("First selectable role")
        .setRequired(true)
    )
    .addRoleOption((opt) =>
      opt
        .setName("role_2")
        .setDescription("Second selectable role")
        .setRequired(false)
    )
    .addRoleOption((opt) =>
      opt
        .setName("role_3")
        .setDescription("Third selectable role")
        .setRequired(false)
    ),

  new SlashCommandBuilder()
    .setName("event")
    .setDescription("Create an event post with RSVP buttons.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addChannelOption((opt) =>
      opt
        .setName("channel")
        .setDescription("Where the event should be posted")
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(true)
    )
    .addStringOption((opt) =>
      opt
        .setName("title")
        .setDescription("Event name")
        .setMaxLength(100)
        .setRequired(true)
    )
    .addStringOption((opt) =>
      opt
        .setName("time")
        .setDescription("When it happens, for example Friday 8 PM")
        .setMaxLength(80)
        .setRequired(true)
    )
    .addStringOption((opt) =>
      opt
        .setName("description")
        .setDescription("Short event description")
        .setMaxLength(900)
        .setRequired(false)
    ),

  new SlashCommandBuilder()
    .setName("member")
    .setDescription("Show a community profile for a member.")
    .addUserOption((opt) =>
      opt
        .setName("user")
        .setDescription("Member")
        .setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName("serverinfo")
    .setDescription("Show server information with interactive detail lists."),

  new SlashCommandBuilder()
    .setName("rank")
    .setDescription("Show a member's level, XP and prestige.")
    .addUserOption((opt) =>
      opt
        .setName("user")
        .setDescription("Member")
        .setRequired(false)
    ),

  new SlashCommandBuilder()
    .setName("leaderboard")
    .setDescription("Show the server prestige leaderboard."),

  new SlashCommandBuilder()
    .setName("settings")
    .setDescription("Show Beacon settings for this server.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  new SlashCommandBuilder()
    .setName("status")
    .setDescription("Show bot status, uptime and system info."),
].map((cmd) => cmd.toJSON());

async function syncGuildCommands(rest, guildId) {
  await rest.put(Routes.applicationGuildCommands(client.application.id, guildId), { body: commands });
  console.log(`[commands] Synced ${commands.length} guild slash commands for ${guildId}`);
}

const COMMAND_GUILD_IDS = ["1583864425776021664", "1579477686290481242"];

async function syncCachedGuildCommands(rest) {
  for (const guildId of new Set([...COMMAND_GUILD_IDS, ...client.guilds.cache.keys()])) {
    try {
      await syncGuildCommands(rest, guildId);
    } catch (err) {
      console.error(`[commands] Failed to sync guild commands for ${guildId}: ${err.message}`);
    }
  }
}

async function registerCommands() {
  const rest = new REST({ version: "10" }).setToken(TOKEN);
  await rest.put(Routes.applicationCommands(client.application.id), { body: [] });
  console.log("[commands] Cleared global slash commands; using immediate guild commands");
  await syncCachedGuildCommands(rest);
}

function isServerBooster(member) {
  return member.guild.id === BOOSTER_GUILD_ID && (
    Boolean(member.premiumSince) || member.roles.cache.has(BOOSTER_ROLE_ID)
  );
}

async function syncServerBoosterBadges() {
  const guild = client.guilds.cache.get(BOOSTER_GUILD_ID);
  if (!guild) return;
  const members = await guild.members.fetch();
  let checked = 0;
  for (const member of members.values()) {
    if (member.user.bot || !isServerBooster(member)) continue;
    checked += 1;
    await awardBadge(member.user, "server-booster", "booster-sync", "You boosted the official Beacon server or already have its Server Booster role.");
  }
  console.log(`[badges] Checked ${checked} existing Server Booster member(s).`);
}

client.once("clientReady", async () => {
  console.log(`Beacon is online as ${client.user.tag}`);
  client.user.setPresence({
    activities: [{ name: BOT_STATUS, type: BOT_STATUS_TYPE }],
    status: "online",
  });

  startStatsSync();
  startTicketConfigSync();
  scheduleExistingGiveaways();
  scheduleExistingTasks();

  try {
    await registerCommands();
    await syncServerBoosterBadges().catch((error) => console.error(`[badges] Booster sync failed: ${error.message}`));
    await syncDiscordStats();
    scheduleExistingPolls();
    await postStartupStatus();
  } catch (err) {
    console.error(`[commands] Failed to register slash commands: ${err.message}`);
  }
});

function sendJson(response, status, value) {
  const body = JSON.stringify(value);
  response.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  response.end(body);
}

function startProfileSyncServer() {
  const server = http.createServer((request, response) => {
    if (request.method !== "POST" || request.url !== "/api/profile-sync") return sendJson(response, 404, { error: "Not found" });
    if (request.headers.authorization !== `Bearer ${PROFILE_SYNC_AUTH}`) return sendJson(response, 401, { error: "Unauthorized" });
    let raw = "";
    request.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 12 * 1024 * 1024) request.destroy();
    });
    request.on("error", () => {});
    request.on("end", async () => {
      try {
        const input = JSON.parse(raw || "{}");
        const guildId = String(input.guildId || "");
        if (!/^\d{17,22}$/.test(guildId)) return sendJson(response, 400, { error: "Invalid guild ID" });
        if (!client.isReady()) return sendJson(response, 503, { error: "Beacon is still connecting to Discord" });
        const guild = await client.guilds.fetch(guildId);
        const member = await guild.members.fetchMe();
        const changes = {};
        for (const field of ["avatar", "banner", "bio"]) {
          if (Object.prototype.hasOwnProperty.call(input, field)) changes[field] = input[field];
        }
        if (!Object.keys(changes).length) return sendJson(response, 400, { error: "No profile changes" });
        const updated = await member.edit(changes);
        return sendJson(response, 200, { ok: true, message: "Beacon's server profile was updated by the bot.", profile: {
          avatar: updated.avatar || null, banner: updated.banner || null, bio: updated.bio || "", userId: client.user.id,
        } });
      } catch (error) {
        console.error("[profile-sync] failed", error);
        return sendJson(response, 502, { error: error?.message || "Discord profile update failed" });
      }
    });
  });
  server.listen(PROFILE_SYNC_PORT, "0.0.0.0", () => console.log(`[profile-sync] Listening on port ${PROFILE_SYNC_PORT}`));
}

client.on("guildCreate", async (guild) => {
  console.log(`[guild-join] Joined new guild: ${guild.name} (${guild.id}) with ${guild.memberCount} members`);
  guildData(guild.id); // Initialize guild data
  saveData();
  try {
    const rest = new REST({ version: "10" }).setToken(TOKEN);
    await syncGuildCommands(rest, guild.id);
  } catch (err) {
    console.error(`[commands] Failed to sync guild commands for ${guild.id}: ${err.message}`);
  }
  await syncDiscordStats(); // Immediately sync stats
});

client.on("guildDelete", async (guild) => {
  console.log(`[guild-leave] Left guild: ${guild.name} (${guild.id})`);
  await syncDiscordStats(); // Immediately sync stats
});

let memberSyncTimeout;

function debounceMemberSync() {
  clearTimeout(memberSyncTimeout);
  memberSyncTimeout = setTimeout(() => {
    syncDiscordStats();
  }, 2000);
}

client.on("messageReactionAdd", (reaction) => handleStarboardReaction(reaction).catch((err) => console.error(`[starboard] ${err.message}`)));
client.on("messageReactionRemove", (reaction) => handleStarboardReaction(reaction).catch((err) => console.error(`[starboard] ${err.message}`)));

client.on("guildMemberAdd", async (member) => {
  const data = guildData(member.guild.id);
  if (await handleAntiraidJoin(member, data).catch(() => false)) return;
  data.stats.joinsWeek += 1;
  data.members[member.id] = {
    joinedAt: new Date().toISOString(),
    messages: 0,
    warnings: 0,
    notes: [],
  };
  saveData();

  if (data.settings.memberRoleId) {
    const role = member.guild.roles.cache.get(data.settings.memberRoleId);
    if (role) await member.roles.add(role).catch(() => null);
  }

  const welcomeChannel = member.guild.channels.cache.get(data.settings.welcomeChannelId);
  if (welcomeChannel) {
    await welcomeChannel.send({ components: [welcomeContainer(data, member.guild, false, member)], flags: MessageFlags.IsComponentsV2 }).catch(() => null);
  }

  if (data.settings.dmWelcomeEnabled) {
    await sendJoinDm(member, data);
  }

  await log(member.guild, "Member joined", `${member.user.tag} joined the server.`);
  debounceMemberSync(); // Sync stats after member join
});

client.on("guildMemberUpdate", async (oldMember, newMember) => {
  if (newMember.user.bot || !isServerBooster(newMember)) return;
  const wasBooster = Boolean(oldMember.premiumSince) || oldMember.roles.cache.has(BOOSTER_ROLE_ID);
  if (wasBooster) return;
  await awardBadge(newMember.user, "server-booster", "booster-event", "You boosted the official Beacon server or received its Server Booster role.");
});

client.on("guildMemberRemove", async (member) => {
  const data = guildData(member.guild.id);
  data.stats.leavesWeek += 1;
  saveData();
  await log(member.guild, "Member left", `${member.user.tag} left the server.`);
  debounceMemberSync(); // Sync stats after member leave
});

client.on("messageCreate", async (message) => {
  if (!message.guild || message.author.bot) return;

  const data = guildData(message.guild.id);
  if (await handleHoneypotMessage(message, data)) return;
  await handleAfkMessage(message, data).catch(() => null);
  await refreshStickiesForChannel(message.guild, message.channel.id);
  if (data.settings.automodEnabled) {
    const channelScope = !data.settings.automodChannels.length || data.settings.automodChannels.includes(message.channel.id);
    const now = Date.now(); const recent = data.automodRecent[message.author.id] || [];
    const fingerprint = normalizedContent(message).slice(0, 180); const recentMessages = recent.filter((item) => now - item.at < 8000);
    const spam = data.settings.automodSpam && (recentMessages.length >= 5 || (fingerprint && recentMessages.filter((item) => item.text === fingerprint).length >= 2));
    const violation = channelScope && (spam || (data.settings.automodLinks && hasLink(message)) || (data.settings.automodImages && hasImageOrFile(message)) || (data.settings.automodMentions && hasMention(message) && (message.mentions.users.size + message.mentions.roles.size >= 4 || message.mentions.everyone)));
    data.automodRecent[message.author.id] = [...recentMessages, { at: now, text: fingerprint }].slice(-12);
    if (violation) {
      const wasAlreadyTimedOut = Number(message.member?.communicationDisabledUntilTimestamp || 0) > now;
      if (data.settings.automodAction === "delete") await message.delete().catch(() => null);
      const timeoutSeconds = data.settings.automodAction === "timeout" ? data.settings.automodDuration : data.settings.automodWarningTimeout;
      let timeoutApplied = wasAlreadyTimedOut;
      if (!wasAlreadyTimedOut && (data.settings.automodAction === "delete" || data.settings.automodAction === "timeout")) timeoutApplied = Boolean(await message.member?.timeout(timeoutSeconds * 1000, data.settings.automodAction === "delete" ? "Beacon automod warning" : "Beacon automod violation").then(() => true).catch(() => false));
      if (data.settings.automodAction === "kick") await message.member?.kick("Beacon automod violation").catch(() => null);
      if (data.settings.automodAction === "ban") await message.member?.ban({ reason: "Beacon automod violation" }).catch(() => null);
      if (data.settings.automodAction === "delete") await sendAutomodWarningDm(message, timeoutSeconds, timeoutApplied && !wasAlreadyTimedOut, wasAlreadyTimedOut).catch(() => null);
      await log(message.guild, "Automod action", `${message.author.tag} triggered automod in #${message.channel.name}. Action: ${data.settings.automodAction}; timeout: ${wasAlreadyTimedOut ? "already active" : `${timeoutSeconds}s`}.`).catch(() => null);
      saveData(); return;
    }
  }
  resetDailyIfNeeded(data);

  data.stats.messagesToday += 1;
  data.stats.messagesWeek += 1;

  if (!data.stats.channelActivity[message.channel.id]) {
    data.stats.channelActivity[message.channel.id] = { week: 0 };
  }
  data.stats.channelActivity[message.channel.id].week += 1;

  if (!data.stats.userActivity[message.author.id]) {
    data.stats.userActivity[message.author.id] = { week: 0, total: 0 };
  }
  data.stats.userActivity[message.author.id].week += 1;
  data.stats.userActivity[message.author.id].total += 1;

  const profile = ensureMemberProfile(data, message.author.id);
  profile.messages += 1;

  const cooldownKey = `${message.guild.id}:${message.author.id}`;
  const now = Date.now();
  const lastXpAt = xpCooldowns.get(cooldownKey) || 0;

  if (now - lastXpAt >= XP_COOLDOWN_MS) {
    xpCooldowns.set(cooldownKey, now);
    const earned = randomXpAmount();
    profile.xp += earned;
    profile.totalXp += earned;

    let leveledUp = false;
    while (profile.level < PRESTIGE_LEVEL_REQUIREMENT && profile.xp >= xpForNextLevel(profile.level, profile.prestige)) {
      profile.xp -= xpForNextLevel(profile.level, profile.prestige);
      profile.level += 1;
      leveledUp = true;
    }

    if (profile.level >= PRESTIGE_LEVEL_REQUIREMENT) {
      profile.level = PRESTIGE_LEVEL_REQUIREMENT;
      profile.xp = Math.min(profile.xp, xpForNextLevel(profile.level, profile.prestige));
    }

    if (leveledUp) {
      const embed = successEmbed(
        "Level up",
        `${message.author} reached **Level ${profile.level}**.`
      ).addFields(
        { name: "Prestige", value: `${profile.prestige}`, inline: true },
        { name: "Rank", value: `#${rankPosition(data, message.author.id) || "-"}`, inline: true },
        { name: "Next step", value: profile.level >= PRESTIGE_LEVEL_REQUIREMENT ? "You reached the level cap." : "Keep chatting to earn more XP.", inline: false }
      );

      await message.channel.send(withBrandFiles({ embeds: [embed] })).catch(() => null);
    }
  }

  saveData();
});

client.on("interactionCreate", async (interaction) => {
  try {
    if (interaction.isChatInputCommand()) {
      await handleCommand(interaction);
      return;
    }

    if (interaction.isButton()) {
      await handleButton(interaction);
      return;
    }

    if (interaction.isChannelSelectMenu()) {
      await handleHoneypotChannelSelect(interaction);
      return;
    }

    if (interaction.isStringSelectMenu()) {
      await handleSelect(interaction);
      return;
    }

    if (interaction.isModalSubmit()) {
      await handleModal(interaction);
      return;
    }
  } catch (err) {
    console.error(err);
    const payload = { embeds: [errorEmbed("Something broke. Check the bot permissions and console logs.")], ephemeral: true };
    if (interaction.deferred || interaction.replied) await interaction.followUp(withBrandFiles(payload)).catch(() => null);
    else await interaction.reply(withBrandFiles(payload)).catch(() => null);
  }
});

async function handleCommand(interaction) {
  const command = interaction.commandName;
  const data = guildData(interaction.guild.id);
  addBotLog(interaction.guild, "Command executed", `${interaction.user.tag} used /${command}.`);
  sendAuditLog(interaction.guild, "Command executed", `${interaction.user.tag} used /${command} in <#${interaction.channelId}>.`, `command-${command}.txt`).catch(() => null);

  if (Math.random() < 0.0001) {
    await awardBadge(interaction.user, "lucky-signal", "slash-command-drop", `You hit the 0.01% Lucky Signal drop while using /${command}.`);
  }

  if (command === "welcome-create") return welcomeCreate(interaction, data);
  if (command === "welcome-configure") return welcomeConfigure(interaction, data);
  if (command === "welcome-remove") return welcomeRemove(interaction, data);
  if (command === "welcome-preview") return welcomePreview(interaction, data);
  if (command === "sticky-create") return stickyCreate(interaction, data);
  if (command === "sticky-list") return stickyList(interaction, data);
  if (command === "sticky-configure") return stickyConfigure(interaction, data, interaction.options.getString("sticky_id", true));
  if (command === "sticky-remove") return stickyRemove(interaction, data, interaction.options.getString("sticky_id", true));
  if (command === "automod-configure") return automodConfigure(interaction, data);
  if (command === "automod-status") return interaction.reply({ components: [v2Notice("Automod status", automodSummary(data))], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral });
  if (command === "automod-enable" || command === "automod-disable") return automodCommand(interaction, data);

  if (command === "poll-create") return pollCreate(interaction, data);
  if (command === "poll-edit") return pollEdit(interaction, data);
  if (command === "poll-delete") return pollDelete(interaction, data);
  if (command === "ban") return banCommand(interaction);
  if (command === "ban-id") return banIdCommand(interaction);
  if (command === "timeout") return timeoutCommand(interaction);
  if (command === "unban") return unbanCommand(interaction);
  if (command === "unban-id") return unbanIdCommand(interaction);
  if (command === "kick") return kickCommand(interaction);
  if (command === "untimeout") return untimeoutCommand(interaction);
  if (command === "warn") return warnCommand(interaction, data);
  if (command === "warnings") return warningsCommand(interaction, data);
  if (command === "warn-clear") return warnClearCommand(interaction, data);
  if (command === "lock") return lockCommand(interaction, true);
  if (command === "unlock") return lockCommand(interaction, false);
  if (command === "slowmode") return slowmodeCommand(interaction);
  if (command === "giveaway") return giveawayCommand(interaction, data);
  if (command === "say") return sayCommand(interaction);
  if (command === "tempban") return tempbanCommand(interaction);
  if (command === "softban") return softbanCommand(interaction);
  if (command === "warn-config") return warnConfigCommand(interaction, data);
  if (command === "userinfo") return userInfoCommand(interaction);
  if (command === "avatar") return avatarCommand(interaction);
  if (command === "roleinfo") return roleInfoCommand(interaction);
  if (command === "remind") return remindCommand(interaction, data);
  if (command === "afk") return afkCommand(interaction, data);
  if (command === "suggest") return suggestCommand(interaction, data);
  if (command === "suggestion") return suggestionCommand(interaction, data);
  if (command === "starboard") return starboardCommand(interaction, data);
  if (command === "verify") return verifyCommand(interaction, data);
  if (command === "antiraid") return antiraidCommand(interaction, data);
  if (command === "help") return sendHelp(interaction);
  if (command === "badges") return badges(interaction);
  if (command === "quickstart") return quickStart(interaction, data);
  if (command === "setup") return setup(interaction, data);
  if (command === "honeypot-setup") return honeypotSetup(interaction, data);
  if (command === "honeypot-disable") return honeypotDisable(interaction, data);
  if (command === "honeypot-configure") return honeypotConfigure(interaction, data);
  if (command === "dmca-info") return dmcaInfo(interaction);
  if (command === "health") return health(interaction, data);
  if (command === "dashboard") return dashboard(interaction, data);
  if (command === "emoji-steal") return prepareEmojiSteal(interaction, false, beaconUi());
  if (command === "emoji-steal-bulk") return prepareEmojiSteal(interaction, true, beaconUi());
  if (command === "purge" || command.startsWith("purge-")) return handlePurgeCommand(interaction, beaconUi());
  if (command === "announce") return announce(interaction);
  if (command === "onboarding") return onboarding(interaction, data);
  if (command === "dmwelcome") return dmWelcome(interaction, data);
  if (command === "ticketsetup") return ticketHandlers.ticketSetup(interaction, data, beaconUi());
  if (command === "ticketpanel") return ticketHandlers.ticketPanel(interaction, data, beaconUi());
  if (command === "ticket") return handleTicketCommand(interaction, data, beaconUi());
  if (command === "ticketclose") return ticketHandlers.ticketClose(interaction, data, beaconUi());
  if (command === "ticketadd") return ticketHandlers.ticketAdd(interaction, data, beaconUi());
  if (command === "ticketremove") return ticketHandlers.ticketRemove(interaction, data, beaconUi());
  if (command === "ticketrename") return ticketHandlers.ticketRename(interaction, data, beaconUi());
  if (command === "ticketinfo") return ticketHandlers.ticketInfo(interaction, data, beaconUi());
  if (command === "ticketstats") return ticketHandlers.ticketStats(interaction, data, beaconUi());
  if (command === "rolepanel") return rolePanel(interaction, data);
  if (command === "event") return eventPost(interaction, data);
  if (command === "member") return memberProfile(interaction, data);
  if (command === "serverinfo") return serverInfo(interaction);
  if (command === "rank") return rank(interaction, data);
  if (command === "leaderboard") return leaderboard(interaction, data);
  if (command === "settings") return settings(interaction, data);
  if (command === "log-setup") return logSetup(interaction, data);
  if (command === "status") return status(interaction);
}

const helpPages = [
  {
    title: "Core tools",
    description: "The essentials for running a healthy Beacon server.",
    commands: [
      ["/poll-create /poll-edit /poll-delete", "Create and manage live V2 polls with participant counts."],
      ["/quickstart", "See the recommended setup flow."],
      ["/setup", "Configure welcome, logs, onboarding and the member role."],
      ["/health", "See the community health score and next actions."],
      ["/dashboard", "Open a live server snapshot."],
      ["/status", "Check uptime, ping, servers and memory."],
      ["/settings", "View the current Beacon configuration."],
      ["/log-setup", "Choose a central audit channel for commands, moderation, tickets, DMs and deletions with TXT records."],
    ],
  },
  {
    title: "Community tools",
    description: "Build engagement with onboarding, events and progression.",
    commands: [
      ["/welcome-create / /welcome-configure / /welcome-preview", "Post and customize a Components V2 welcome panel with an uploaded thumbnail."],
      ["/welcome-remove", "Disable automatic V2 welcome panels."],
      ["/sticky-create / /sticky-configure / /sticky-remove / /sticky-list", "Create, edit, remove and browse V2 sticky panels from the media library."],
      ["/automod-enable / /automod-disable / /automod-configure / /automod-status", "Moderate spam, links, images and spam pings with configurable actions and durations."],
      ["/onboarding", "Post a button-based onboarding panel."],
      ["/dmwelcome", "Configure private welcome messages."],
      ["/announce", "Post a clean announcement."],
      ["/event", "Create an event post with RSVP buttons."],
      ["/member", "View a member's community profile."],
      ["/serverinfo", "Inspect server stats, roles, members, channels, bots and emojis with private detail buttons."],
      ["/rank", "View level, XP and prestige progress."],
      ["/leaderboard", "Show the server prestige leaderboard."],
    ],
  },
  {
    title: "Support and moderation",
    description: "Keep support organized and moderation fast.",
    commands: [
      ["/ticketsetup", "Customize roles, text, limits and transcript DMs."],
      ["/ticketpanel", "Post the public panel that opens private tickets."],
      ["/ticket priority / transfer / rating / archive", "Set priority, transfer ownership, request reviews or archive tickets."],
      ["/ticketclose", "Close a ticket and create its transcript."],
      ["/ticketadd / /ticketremove", "Manage people in the current ticket."],
      ["/ticketrename", "Rename the current ticket channel."],
      ["/ticketinfo / /ticketstats", "Inspect ticket ownership and workload."],
      ["/rolepanel", "Create a selectable role menu."],
      ["/purge", "Clean recent messages with filters."],
      ["/ban / /ban-id", "Ban members or pre-ban a Discord user ID after a V2 confirmation."],
      ["/unban / /unban-id", "Unban by user or Discord user ID after a V2 confirmation."],
      ["/kick / /untimeout", "Kick members or lift a timeout early after a V2 confirmation."],
      ["/warn / /warnings / /warn-clear", "Warn members, view their history and remove warnings."],
      ["/lock / /unlock / /slowmode", "Lock channels during raids or slow down busy chats."],
      ["/say", "Let Beacon send a message in any channel (logged, no pings unless enabled)."],
      ["/giveaway", "Start, edit, pause, resume, end, reroll, cancel, delete and list giveaways with requirements and bonus entries."],
      ["/emoji-steal / bulk", "Copy custom emojis with a confirmation step."],
      ["/honeypot-setup / /honeypot-configure / /honeypot-disable", "Protect a channel from spam and raid bots with configurable moderation."],
      ["/dmca-info", "Show the official domain-verification guidance; no automatic takedown claims are made."],
    ],
  },
  {
    title: "Advanced moderation",
    description: "Stronger tools for keeping your server safe.",
    commands: [
      ["/tempban", "Ban for a set time; Beacon unbans automatically, even after a restart."],
      ["/softban", "Remove a member and wipe their recent messages; they can rejoin."],
      ["/warn-config", "Automatic timeout, kick or ban when members collect warnings."],
      ["/antiraid", "Detect join waves, raise the verification level and handle raid joiners."],
      ["/verify", "Button verification panel with optional minimum account age."],
    ],
  },
  {
    title: "Engagement",
    description: "Fun and useful tools for your members.",
    commands: [
      ["/suggest / /suggestion", "Members post ideas with up/down votes; staff approve, deny or consider them."],
      ["/starboard", "Popular messages get highlighted in a starboard channel."],
      ["/remind", "Personal reminders via DM or in the channel."],
      ["/afk", "Set an AFK status; Beacon replies when someone pings you."],
      ["/userinfo / /avatar / /roleinfo", "Look up users, avatars and roles."],
    ],
  },
];

function badgePageContainer(pageIndex) {
  const badgeIds = Object.keys(BADGE_CATALOG);
  const pageSize = 5;
  const pageCount = Math.ceil(badgeIds.length / pageSize);
  const currentPage = Math.max(0, Math.min(pageCount - 1, Number(pageIndex) || 0));
  const pageBadges = badgeIds.slice(currentPage * pageSize, (currentPage + 1) * pageSize);
  const container = new ContainerBuilder()
    .setAccentColor(BRAND_COLOR)
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(
      `## Beacon Badges\nBrowse the badge collection and see what each one means.\n-# Page ${currentPage + 1}/${pageCount}`
    ))
    .addSeparatorComponents(new SeparatorBuilder().setDivider(true));

  for (const badgeId of pageBadges) {
    const badge = BADGE_CATALOG[badgeId];
    container.addSectionComponents(
      new SectionBuilder()
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### ${badge.name}\n${badge.description}`))
        .setThumbnailAccessory(new ThumbnailBuilder().setURL(badgeAssetUrl(badgeId)).setDescription(badge.name))
    );
  }

  return container
    .addSeparatorComponents(new SeparatorBuilder().setDivider(true))
    .addActionRowComponents(new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`badges_page:${currentPage - 1}`).setLabel("Previous").setStyle(ButtonStyle.Secondary).setDisabled(currentPage === 0),
      new ButtonBuilder().setCustomId(`badges_page:${currentPage + 1}`).setLabel(`Page ${currentPage + 1}/${pageCount}`).setStyle(ButtonStyle.Primary).setDisabled(currentPage === pageCount - 1),
      new ButtonBuilder().setLabel("View dashboard").setStyle(ButtonStyle.Link).setURL(`${DASHBOARD_URL}/dashboard`),
      new ButtonBuilder().setLabel("Badge website").setStyle(ButtonStyle.Link).setURL(BADGES_URL),
    ));
}

async function badges(interaction) {
  await interaction.reply({ components: [badgePageContainer(0)], flags: MessageFlags.IsComponentsV2 });
}

function helpPageContainer(pageIndex) {
  const page = helpPages[pageIndex] || helpPages[0];
  const lines = page.commands.map(([name, description]) => `**${name}**\n${description}`).join("\n\n");
  const navigation = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`beacon_help_page:${pageIndex - 1}`).setLabel("Previous").setStyle(ButtonStyle.Secondary).setDisabled(pageIndex === 0),
    new ButtonBuilder().setCustomId(`beacon_help_page:${pageIndex + 1}`).setLabel(`Page ${pageIndex + 1}/${helpPages.length}`).setStyle(ButtonStyle.Primary).setDisabled(pageIndex === helpPages.length - 1),
    new ButtonBuilder().setLabel("Web Dashboard").setStyle(ButtonStyle.Link).setURL(DASHBOARD_URL)
  );

  return new ContainerBuilder()
    .setAccentColor(BRAND_COLOR)
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(`## Beacon Help\n### ${page.title}\n${page.description}`),
      new TextDisplayBuilder().setContent(lines),
      new TextDisplayBuilder().setContent(`-# Page ${pageIndex + 1} of ${helpPages.length} · Everyone can use the buttons to browse.`)
    )
    .addSeparatorComponents(new SeparatorBuilder().setDivider(true))
    .addActionRowComponents(navigation);
}

async function sendHelp(interaction) {
  await interaction.reply({
    components: [helpPageContainer(0)],
    flags: MessageFlags.IsComponentsV2,
  });
}

async function quickStart(interaction, data) {
  const checks = [
    { label: "Welcome channel", done: Boolean(data.settings.welcomeChannelId), value: data.settings.welcomeChannelId ? `<#${data.settings.welcomeChannelId}>` : "Run `/setup welcome:#channel`" },
    { label: "Log channel", done: Boolean(data.settings.logChannelId), value: data.settings.logChannelId ? `<#${data.settings.logChannelId}>` : "Run `/setup logs:#channel`" },
    { label: "Onboarding", done: Boolean(data.settings.onboardingChannelId), value: data.settings.onboardingChannelId ? `<#${data.settings.onboardingChannelId}>` : "Run `/onboarding channel:#channel`" },
    { label: "Join DMs", done: data.settings.dmWelcomeEnabled, value: data.settings.dmWelcomeEnabled ? "Enabled" : "Run `/dmwelcome enabled:true message:...`" },
  ];

  const embed = brandEmbed(
    "Beacon Quickstart",
    "Fast setup path for a new server. Do these once, then let Beacon track the pulse."
  ).addFields(
    checks.map((item) => ({
      name: `${item.done ? "Ready" : "Todo"} - ${item.label}`,
      value: item.value,
      inline: true,
    }))
  ).addFields(
    { name: "Suggested first hour", value: "1. Configure channels\n2. Post onboarding\n3. Enable join DMs\n4. Run `/health`\n5. Create your first event" }
  );

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("beacon_refresh_settings").setLabel("Settings").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId("beacon_refresh_dashboard").setLabel("Dashboard").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId("beacon_refresh_health").setLabel("Health Check").setStyle(ButtonStyle.Secondary)
  );

  await interaction.reply(withBrandFiles({ embeds: [embed], components: [row], ephemeral: true }));
}

async function setup(interaction, data) {
  const welcome = interaction.options.getChannel("welcome");
  const logs = interaction.options.getChannel("logs");
  const onboardingChannel = interaction.options.getChannel("onboarding");
  const memberRole = interaction.options.getRole("member_role");

  if (welcome) data.settings.welcomeChannelId = welcome.id;
  if (logs) data.settings.logChannelId = logs.id;
  if (onboardingChannel) data.settings.onboardingChannelId = onboardingChannel.id;
  if (memberRole) data.settings.memberRoleId = memberRole.id;
  saveData();

  const embed = successEmbed("Setup saved", "Beacon is ready to watch this server properly.")
    .addFields(
      { name: "Welcome", value: data.settings.welcomeChannelId ? `<#${data.settings.welcomeChannelId}>` : "Not set", inline: true },
      { name: "Logs", value: data.settings.logChannelId ? `<#${data.settings.logChannelId}>` : "Not set", inline: true },
      { name: "Onboarding", value: data.settings.onboardingChannelId ? `<#${data.settings.onboardingChannelId}>` : "Not set", inline: true },
      { name: "Member role", value: data.settings.memberRoleId ? `<@&${data.settings.memberRoleId}>` : "Not set", inline: true }
    );

  await interaction.reply(withBrandFiles({ embeds: [embed], ephemeral: true }));
}

async function health(interaction, data) {
  const score = calculateHealth(interaction.guild, data);
  const recs = recommendationList(interaction.guild, data, score);

  const embed = brandEmbed(
    "Community Health Score",
    `**${percent(score.overall)} - ${scoreLabel(score.overall)}**\n${progressBar(score.overall)}\n\nActivity, retention, channel coverage and setup quality in one read.`
  ).addFields(
    { name: "Activity", value: `${percent(score.activityScore)}\n${progressBar(score.activityScore, 10)}`, inline: true },
    { name: "Retention", value: `${percent(score.retentionScore)}\n${progressBar(score.retentionScore, 10)}`, inline: true },
    { name: "Channels", value: `${percent(score.channelScore)}\n${progressBar(score.channelScore, 10)}`, inline: true },
    { name: "Setup", value: `${percent(score.setupScore)}\n${progressBar(score.setupScore, 10)}`, inline: true },
    { name: "This week", value: `${score.messages} messages\n${score.joins} joins\n${score.leaves} leaves`, inline: true },
    { name: "Coverage", value: `${score.activeChannels}/${score.totalTextChannels} text channels active`, inline: true },
    { name: "Recommended moves", value: recs.map((x, i) => `**${i + 1}.** ${x}`).join("\n") }
  );

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("beacon_refresh_health").setLabel("Refresh Score").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId("beacon_refresh_dashboard").setLabel("View Dashboard").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setLabel("Web Dashboard").setStyle(ButtonStyle.Link).setURL(DASHBOARD_URL)
  );

  await interaction.reply(withBrandFiles({ embeds: [embed], components: [row] }));
}

async function dashboard(interaction, data) {
  const score = calculateHealth(interaction.guild, data);
  const channels = topChannels(interaction.guild, data);
  const members = topMembers(interaction.guild, data);

  const embed = brandEmbed(
    "Beacon Dashboard",
    `**${interaction.guild.name}**\nHealth, activity and setup in one panel.`
  )
    .addFields(
      { name: "Health", value: `**${percent(score.overall)} - ${scoreLabel(score.overall)}**\n${progressBar(score.overall, 14)}`, inline: false },
      { name: "Messages today", value: `${data.stats.messagesToday}`, inline: true },
      { name: "Messages this week", value: `${data.stats.messagesWeek}`, inline: true },
      { name: "Active channels", value: `${score.activeChannels}/${score.totalTextChannels}`, inline: true },
      { name: "Joins / Leaves", value: `${score.joins} joined\n${score.leaves} left`, inline: true },
      { name: "Join DMs", value: data.settings.dmWelcomeEnabled ? "Enabled" : "Disabled", inline: true },
      { name: "Onboarding", value: data.settings.onboardingChannelId ? `<#${data.settings.onboardingChannelId}>` : "Not set", inline: true },
      {
        name: "Top Channels",
        value: channels.length ? channels.map((x, i) => `**${i + 1}.** ${x.channel} - ${x.week}`).join("\n") : "No data yet.",
        inline: true,
      },
      {
        name: "Top Members",
        value: members.length ? members.map((x, i) => `**${i + 1}.** <@${x.userId}> - ${x.week}`).join("\n") : "No data yet.",
        inline: true,
      },
      {
        name: "Next move",
        value: recommendationList(interaction.guild, data, score)[0],
        inline: false,
      },
      {
        name: "Panel actions",
        value: "`Refresh` updates this view\n`Health Check` opens the score breakdown\n`Web Dashboard` opens Beacon outside Discord",
        inline: false,
      }
    );

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("beacon_refresh_dashboard").setLabel("Refresh").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId("beacon_refresh_health").setLabel("Health Check").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setLabel("Web Dashboard").setStyle(ButtonStyle.Link).setURL(DASHBOARD_URL)
  );

  await interaction.reply(withBrandFiles({ embeds: [embed], components: [row] }));
}

async function announce(interaction) {
  const channel = interaction.options.getChannel("channel");
  const title = interaction.options.getString("title");
  const message = interaction.options.getString("message");
  const pingEveryone = interaction.options.getBoolean("ping_everyone") || false;

  if (pingEveryone && !interaction.member.permissions.has(PermissionFlagsBits.MentionEveryone)) {
    await interaction.reply(withBrandFiles({ embeds: [errorEmbed("You need the Mention Everyone permission for that.")], ephemeral: true }));
    return;
  }

  const embed = brandEmbed(title, message);

  const sent = await channel.send(withBrandFiles({
    content: pingEveryone ? "@everyone" : null,
    embeds: [embed],
    allowedMentions: pingEveryone ? { parse: ["everyone"] } : { parse: [] },
  }));

  await interaction.reply(withBrandFiles({
    embeds: [successEmbed("Announcement sent", `Posted in ${channel}.\n[Open message](${sent.url})`)],
    ephemeral: true,
  }));
}

async function onboarding(interaction, data) {
  const channel = interaction.options.getChannel("channel");
  data.settings.onboardingChannelId = channel.id;
  saveData();

  const embed = brandEmbed(
    "Start here",
    "Pick your first step below. Beacon will keep onboarding simple and help new members find the right place fast."
  ).addFields(
    { name: "New here", value: "Get the basics and your starter role.", inline: true },
    { name: "Interests", value: "Choose what you came here for.", inline: true },
    { name: "Support", value: "Find rules, help and useful links.", inline: true }
  );

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("onboarding_start").setLabel("Start").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId("onboarding_rules").setLabel("Rules").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId("onboarding_support").setLabel("Support").setStyle(ButtonStyle.Secondary)
  );

  await channel.send(withBrandFiles({ embeds: [embed], components: [row] }));
  await interaction.reply(withBrandFiles({ embeds: [successEmbed("Onboarding posted", `The panel is live in ${channel}.`)], ephemeral: true }));
}

async function dmWelcome(interaction, data) {
  const enabled = interaction.options.getBoolean("enabled");
  const message = interaction.options.getString("message");

  data.settings.dmWelcomeEnabled = enabled;
  if (message) data.settings.dmWelcomeMessage = message;
  saveData();

  const preview = renderTemplate(data.settings.dmWelcomeMessage, {
    user: interaction.user,
    guild: interaction.guild,
  });

  const embed = successEmbed(
    enabled ? "Join DMs enabled" : "Join DMs disabled",
    enabled
      ? "Beacon will DM new members when they join."
      : "Beacon will no longer DM new members when they join."
  ).addFields(
    { name: "Message preview", value: preview.slice(0, 1024) || "No message set." },
    { name: "Placeholders", value: "`{user}` `{server}` `{memberCount}`", inline: false }
  );

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("beacon_test_dm").setLabel("Send Test DM").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId("beacon_refresh_settings").setLabel("View Settings").setStyle(ButtonStyle.Secondary)
  );

  await interaction.reply(withBrandFiles({ embeds: [embed], components: [row], ephemeral: true }));
}

async function rolePanel(interaction, data) {
  const channel = interaction.options.getChannel("channel");
  const roles = [
    interaction.options.getRole("role_1"),
    interaction.options.getRole("role_2"),
    interaction.options.getRole("role_3"),
  ].filter(Boolean);

  const customId = `rolepanel_${Date.now()}`;
  data.rolePanels[customId] = roles.map((role) => role.id);
  saveData();

  const embed = brandEmbed(
    "Choose your roles",
    "Pick the roles that fit you. Select a role again later to remove it."
  );

  const menu = new StringSelectMenuBuilder()
    .setCustomId(customId)
    .setPlaceholder("Choose a role")
    .setMinValues(1)
    .setMaxValues(1)
    .addOptions(
      roles.map((role) => ({
        label: role.name.slice(0, 100),
        value: role.id,
        description: `Toggle ${role.name}`.slice(0, 100),
      }))
    );

  await channel.send(withBrandFiles({ embeds: [embed], components: [new ActionRowBuilder().addComponents(menu)] }));
  await interaction.reply(withBrandFiles({ embeds: [successEmbed("Role panel posted", `The panel is live in ${channel}.`)], ephemeral: true }));
}

async function eventPost(interaction, data) {
  const channel = interaction.options.getChannel("channel");
  const title = interaction.options.getString("title");
  const time = interaction.options.getString("time");
  const description = interaction.options.getString("description") || "No description added.";
  const id = `event_${Date.now()}`;

  data.events.push({
    id,
    title,
    time,
    description,
    yes: [],
    maybe: [],
    no: [],
  });
  saveData();

  const embed = brandEmbed(title, description)
    .addFields(
      { name: "Time", value: time, inline: true },
      { name: "Going", value: "0", inline: true },
      { name: "Maybe", value: "0", inline: true }
    );

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`${id}_yes`).setLabel("Going").setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(`${id}_maybe`).setLabel("Maybe").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId(`${id}_no`).setLabel("Can't make it").setStyle(ButtonStyle.Secondary)
  );

  const sent = await channel.send(withBrandFiles({ embeds: [embed], components: [row] }));
  await interaction.reply(withBrandFiles({
    embeds: [successEmbed("Event posted", `Posted in ${channel}.\n[Open message](${sent.url})`)],
    ephemeral: true,
  }));
}

async function memberProfile(interaction, data) {
  const user = interaction.options.getUser("user");
  const member = await interaction.guild.members.fetch(user.id).catch(() => null);
  const profile = ensureMemberProfile(data, user.id);
  const weekly = data.stats.userActivity[user.id]?.week || 0;
  const needed = xpForNextLevel(profile.level, profile.prestige);
  const progress = profile.level >= PRESTIGE_LEVEL_REQUIREMENT ? 100 : (profile.xp / needed) * 100;

  const embed = brandEmbed("Member Profile", `${user}`)
    .setThumbnail(user.displayAvatarURL({ size: 256 }))
    .addFields(
      { name: "Name", value: user.tag, inline: true },
      { name: "Joined Discord", value: `<t:${Math.floor(user.createdTimestamp / 1000)}:R>`, inline: true },
      { name: "Joined Server", value: member?.joinedTimestamp ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:R>` : "Unknown", inline: true },
      { name: "Prestige", value: `${profile.prestige} - ${prestigeTitle(profile.prestige)}`, inline: true },
      { name: "Level", value: `${profile.level}/${PRESTIGE_LEVEL_REQUIREMENT}`, inline: true },
      { name: "Rank", value: `#${rankPosition(data, user.id) || "-"}`, inline: true },
      { name: "XP", value: profile.level >= PRESTIGE_LEVEL_REQUIREMENT ? "Ready to prestige" : `${profile.xp}/${needed}\n${progressBar(progress, 10)}`, inline: false },
      { name: "Messages this week", value: `${weekly}`, inline: true },
      { name: "Messages total", value: `${profile.messages}`, inline: true },
      { name: "Warnings", value: `${profile.warnings || 0}`, inline: true }
    );

  await interaction.reply(withBrandFiles({ embeds: [embed], ephemeral: true }));
}

async function rank(interaction, data) {
  const user = interaction.options.getUser("user") || interaction.user;
  const profile = ensureMemberProfile(data, user.id);
  const needed = xpForNextLevel(profile.level, profile.prestige);
  const progress = profile.level >= PRESTIGE_LEVEL_REQUIREMENT ? 100 : (profile.xp / needed) * 100;
  const placement = rankPosition(data, user.id);

  const embed = brandEmbed("Beacon Rank", `${user}`)
    .setThumbnail(user.displayAvatarURL({ size: 256 }))
    .addFields(
      { name: "Prestige", value: `${profile.prestige}`, inline: true },
      { name: "Title", value: prestigeTitle(profile.prestige), inline: true },
      { name: "Leaderboard", value: placement ? `#${placement}` : "Unranked", inline: true },
      { name: "Level", value: `${profile.level}/${PRESTIGE_LEVEL_REQUIREMENT}`, inline: true },
      { name: "Total XP", value: `${profile.totalXp}`, inline: true },
      { name: "Messages", value: `${profile.messages}`, inline: true },
      {
        name: "Progress",
        value: profile.level >= PRESTIGE_LEVEL_REQUIREMENT
          ? "You reached the level cap."
          : `${profile.xp}/${needed} XP\n${progressBar(progress, 14)}`,
        inline: false,
      }
    );

  await interaction.reply(withBrandFiles({ embeds: [embed] }));
}

async function leaderboard(interaction, data) {
  const rows = rankMembers(data).slice(0, 10);
  const description = rows.length
    ? rows.map((item, index) => {
        return `**${index + 1}.** <@${item.userId}> - P${item.prestige} L${item.level} - ${item.totalXp} XP`;
      }).join("\n")
    : "No ranked members yet. Send messages to start earning XP.";

  const embed = brandEmbed("Prestige Leaderboard", description)
    .addFields(
      { name: "Level cap", value: `${PRESTIGE_LEVEL_REQUIREMENT}`, inline: true },
      { name: "XP cooldown", value: `${Math.round(XP_COOLDOWN_MS / 1000)}s`, inline: true },
      { name: "XP per message", value: `${XP_MIN_PER_MESSAGE}-${XP_MAX_PER_MESSAGE}`, inline: true }
    );

  await interaction.reply(withBrandFiles({ embeds: [embed] }));
}

async function prestige(interaction, data) {
  const profile = ensureMemberProfile(data, interaction.user.id);

  if (profile.level < PRESTIGE_LEVEL_REQUIREMENT) {
    const needed = xpForNextLevel(profile.level, profile.prestige);
    const remaining = Math.max(0, needed - profile.xp);
    await interaction.reply(withBrandFiles({
      embeds: [errorEmbed(`You need Level ${PRESTIGE_LEVEL_REQUIREMENT} before you can prestige. You are Level ${profile.level}; ${remaining} XP to the next level.`)],
      ephemeral: true,
    }));
    return;
  }

  profile.prestige += 1;
  profile.level = 1;
  profile.xp = 0;
  saveData();

  const embed = successEmbed(
    "Prestige gained",
    `${interaction.user} reached **Prestige ${profile.prestige}** and became **${prestigeTitle(profile.prestige)}**.`
  ).addFields(
    { name: "Level reset", value: `Back to Level 1`, inline: true },
    { name: "Leaderboard", value: `#${rankPosition(data, interaction.user.id) || "-"}`, inline: true },
    { name: "Next climb", value: `Reach Level ${PRESTIGE_LEVEL_REQUIREMENT} again to prestige higher.`, inline: false }
  );

  await interaction.reply(withBrandFiles({ embeds: [embed] }));
}

async function settings(interaction, data) {
  const embed = brandEmbed("Beacon Settings", "Current configuration for this server.")
    .addFields(
      { name: "Welcome", value: data.settings.welcomeChannelId ? `<#${data.settings.welcomeChannelId}>` : "Not set", inline: true },
      { name: "Logs", value: data.settings.logChannelId ? `<#${data.settings.logChannelId}>` : "Not set", inline: true },
      { name: "Onboarding", value: data.settings.onboardingChannelId ? `<#${data.settings.onboardingChannelId}>` : "Not set", inline: true },
      { name: "Member role", value: data.settings.memberRoleId ? `<@&${data.settings.memberRoleId}>` : "Not set", inline: true },
      { name: "Join DMs", value: data.settings.dmWelcomeEnabled ? "Enabled" : "Disabled", inline: true },
      { name: "DM message", value: data.settings.dmWelcomeMessage.slice(0, 1024) || "Not set", inline: false },
      { name: "Ticket category", value: data.settings.ticketCategoryId ? `<#${data.settings.ticketCategoryId}>` : "Not set", inline: true },
      { name: "Support role", value: data.settings.ticketSupportRoleId ? `<@&${data.settings.ticketSupportRoleId}>` : "Not set", inline: true },
      { name: "Ticket log channel", value: data.settings.ticketLogChannelId ? `<#${data.settings.ticketLogChannelId}>` : "Not set", inline: true },
      { name: "Review channel", value: data.settings.ticketReviewChannelId ? `<#${data.settings.ticketReviewChannelId}>` : "Not set", inline: true },
      { name: "Archive category", value: data.settings.ticketArchiveCategoryId ? `<#${data.settings.ticketArchiveCategoryId}>` : "Not set", inline: true },
      { name: "Archive on close", value: data.settings.ticketArchiveOnClose ? "Enabled" : "Disabled", inline: true },
      { name: "Ticket limit", value: `${data.settings.ticketMaxOpenPerUser} open per member`, inline: true },
      { name: "Transcript DM", value: data.settings.ticketDmTranscript ? "Enabled" : "Disabled", inline: true },
      { name: "Ticket ratings", value: data.settings.ticketRatingEnabled ? "Enabled" : "Disabled", inline: true },
      { name: "Honeypot", value: data.settings.honeypotEnabled && data.settings.honeypotChannelId ? `<#${data.settings.honeypotChannelId}> · Enabled` : "Disabled", inline: true },
      { name: "Honeypot action", value: `${data.settings.honeypotBanEnabled ? "Ban" : "Log only"} / ${data.settings.honeypotDeleteMessage ? "Delete" : "Keep message"}`, inline: true },
      { name: "Ticket panel", value: `**${data.settings.ticketPanelTitle}**\n${data.settings.ticketPanelMessage.slice(0, 800)}`, inline: false },
      { name: "Ticket rules", value: data.settings.ticketPanelRules.slice(0, 800), inline: false },
      { name: "Ticket buttons", value: `${data.settings.ticketButtonLabel} / ${data.settings.ticketClaimButtonLabel} / ${data.settings.ticketCloseButtonLabel}`, inline: true },
      { name: "Ticket name format", value: `\`${data.settings.ticketNameFormat}\``, inline: true },
      { name: "Dashboard", value: DASHBOARD_URL, inline: false }
    );

  await interaction.reply(withBrandFiles({ embeds: [embed], ephemeral: true }));
}

function statusContainer() {
  const uptime = formatUptime(process.uptime());
  const memory = process.memoryUsage();
  const memoryMb = Math.round(memory.rss / 1024 / 1024);
  const guildCount = client.guilds.cache.size;
  const memberCount = client.guilds.cache.reduce((sum, guild) => sum + (guild.memberCount || 0), 0);

  const header = new SectionBuilder()
    .addTextDisplayComponents(new TextDisplayBuilder().setContent("## Beacon Status\nOnline and tracking community signals."))
    .setButtonAccessory(new ButtonBuilder().setCustomId("beacon_refresh_status").setLabel("Reload").setStyle(ButtonStyle.Secondary));

  return new ContainerBuilder()
    .setAccentColor(BRAND_COLOR)
    .addSectionComponents(header)
    .addSeparatorComponents(new SeparatorBuilder().setDivider(true))
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(
      `**Status**\nOnline\n\n**Uptime**\n${uptime}\n\n**Ping**\n${client.ws.ping}ms\n\n` +
      `**Servers**\n${guildCount}\n\n**Visible members**\n${memberCount}\n\n**RAM**\n${memoryMb} MB\n\n` +
      `**Node.js**\n${process.version}\n\n**Presence**\n${BOT_STATUS}`
    ))
    .addTextDisplayComponents(new TextDisplayBuilder().setContent("-# Press Reload to fetch the latest status."));
}

async function status(interaction) {
  await interaction.reply({
    components: [statusContainer()],
    flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
  });
}

function formatUptime(seconds) {
  const total = Math.floor(seconds);
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);

  if (days > 0) return `${days}d ${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

async function handleModal(interaction) {
  const data = guildData(interaction.guild.id);

  if (interaction.customId === "ticket_open_modal") {
    const subject = interaction.fields.getTextInputValue("ticket_subject");
    const details = interaction.fields.getTextInputValue("ticket_details");
    await ticketHandlers.openTicket(interaction, data, subject, details, beaconUi());
    return;
  }

  if (interaction.customId === "welcome_customize_modal") {
    const title = interaction.fields.getTextInputValue("welcome_title");
    const message = interaction.fields.getTextInputValue("welcome_message");
    const thumbnail = interaction.fields.getTextInputValue("welcome_thumbnail").trim();
    if (title) data.settings.welcomeTitle = title;
    if (message) data.settings.welcomeMessage = message;
    if (thumbnail && /^https:\/\//i.test(thumbnail)) data.settings.welcomeThumbnail = thumbnail;
    saveData();
    await interaction.reply({ components: [v2Notice("Welcome updated", "The V2 welcome configuration was saved. Use /welcome-create to post it again.")], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral });
    return;
  }

  if (interaction.customId.startsWith("sticky_modal:")) {
    const id = interaction.customId.split(":")[1]; const sticky = findSticky(data, id);
    if (!sticky) return interaction.reply({ components: [v2Notice("Sticky not found", "That item no longer exists.", Colors.Red)], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral });
    sticky.title = interaction.fields.getTextInputValue("sticky_title"); sticky.message = interaction.fields.getTextInputValue("sticky_message");
    const thumbnail = interaction.fields.getTextInputValue("sticky_thumbnail").trim(); if (thumbnail && /^https:\/\//i.test(thumbnail)) sticky.thumbnail = thumbnail; if (!thumbnail) sticky.thumbnail = null;
    const channel = await interaction.guild.channels.fetch(sticky.channelId).catch(() => null); const message = sticky.messageId ? await channel?.messages.fetch(sticky.messageId).catch(() => null) : null;
    if (message) await message.edit({ components: [stickyContainer(sticky, interaction.guild)] }).catch(() => null); saveData();
    await interaction.reply({ components: [v2Notice("Sticky updated", `\`${id}\` was saved.`)], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral });
  }

}

function serverInfoIconUrl(guild) {
  return guild?.iconURL({ extension: "png", size: 256 }) || null;
}

function serverInfoPageItems(guild, kind) {
  if (kind === "roles") {
    return [...guild.roles.cache.values()].sort((a, b) => b.position - a.position);
  }
  if (kind === "members") {
    return [...guild.members.cache.values()].sort((a, b) => (a.user.bot === b.user.bot ? a.displayName.localeCompare(b.displayName) : a.user.bot ? 1 : -1));
  }
  if (kind === "channels") {
    return [...guild.channels.cache.values()].sort((a, b) => (a.rawPosition || 0) - (b.rawPosition || 0));
  }
  if (kind === "bots") {
    return [...guild.members.cache.values()].filter((member) => member.user.bot).sort((a, b) => a.displayName.localeCompare(b.displayName));
  }
  if (kind === "emojis") {
    return [...guild.emojis.cache.values()].sort((a, b) => a.name.localeCompare(b.name));
  }
  return [];
}

function serverInfoItemText(kind, item) {
  if (kind === "roles") return item.id === item.guild.roles.everyone.id ? `@everyone | ${item.members.size}` : `${item} | ${item.members.size} members`;
  if (kind === "members" || kind === "bots") return `${item}`;
  if (kind === "channels") return `${item} | ${item.type === ChannelType.GuildCategory ? "Category" : item.type === ChannelType.GuildVoice ? "Voice" : "Text"}`;
  if (kind === "emojis") return `${item} ${item.name}`;
  return String(item);
}

function serverInfoDetailContainer(guild, kind, page = 0) {
  const labels = { roles: "Roles", members: "Members", channels: "Channels", bots: "Bots", emojis: "Emojis" };
  const label = labels[kind] || "Details";
  const items = serverInfoPageItems(guild, kind);
  const pageSize = kind === "channels" ? 25 : 20;
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
  const currentPage = Math.max(0, Math.min(Number(page) || 0, pageCount - 1));
  const pageItems = items.slice(currentPage * pageSize, (currentPage + 1) * pageSize);
  const lines = pageItems.length ? pageItems.map((item, index) => `${currentPage * pageSize + index + 1}. ${serverInfoItemText(kind, item)}`).join("\n") : "Nothing to show.";
  const icon = serverInfoIconUrl(guild);
  const header = new SectionBuilder().addTextDisplayComponents(new TextDisplayBuilder().setContent(`## ${label} | ${guild.name}\n${items.length} total | ${currentPage + 1}/${pageCount}`));
  if (icon) header.setThumbnailAccessory(new ThumbnailBuilder().setURL(icon).setDescription(`${guild.name} icon`));

  return new ContainerBuilder()
    .setAccentColor(BRAND_COLOR)
    .addSectionComponents(header)
    .addSeparatorComponents(new SeparatorBuilder().setDivider(true))
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(lines))
    .addActionRowComponents(new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("serverinfo:back").setLabel("Back").setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId(`serverinfo:${kind}:${currentPage - 1}`).setLabel("Previous").setStyle(ButtonStyle.Secondary).setDisabled(currentPage === 0),
      new ButtonBuilder().setCustomId(`serverinfo:${kind}:${currentPage}:current`).setLabel(`${currentPage + 1}/${pageCount}`).setStyle(ButtonStyle.Primary).setDisabled(true),
      new ButtonBuilder().setCustomId(`serverinfo:${kind}:${currentPage + 1}`).setLabel("Next").setStyle(ButtonStyle.Secondary).setDisabled(currentPage >= pageCount - 1)
    ))
    .addTextDisplayComponents(new TextDisplayBuilder().setContent("-# Private"));
}

function serverInfoContainer(guild) {
  const members = guild.memberCount || guild.members.cache.size;
  const humans = guild.members.cache.filter((member) => !member.user.bot).size;
  const bots = guild.members.cache.filter((member) => member.user.bot).size;
  const channels = guild.channels.cache;
  const textChannels = channels.filter((channel) => channel.type === ChannelType.GuildText).size;
  const voiceChannels = channels.filter((channel) => channel.type === ChannelType.GuildVoice).size;
  const timestamp = Math.floor(guild.createdTimestamp / 1000);
  const icon = serverInfoIconUrl(guild);
  const header = new SectionBuilder().addTextDisplayComponents(new TextDisplayBuilder().setContent(`## ${guild.name}\nServer info`));
  if (icon) header.setThumbnailAccessory(new ThumbnailBuilder().setURL(icon).setDescription(`${guild.name} icon`));

  return new ContainerBuilder()
    .setAccentColor(BRAND_COLOR)
    .addSectionComponents(header)
    .addSeparatorComponents(new SeparatorBuilder().setDivider(true))
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(
      `Owner: <@${guild.ownerId}>\n` +
      `Members: ${members} (${humans} human, ${bots} bots)\n` +
      `Channels: ${channels.size} (${textChannels} text, ${voiceChannels} voice)\n` +
      `Roles: ${guild.roles.cache.size}`
    ))
    .addActionRowComponents(new ActionRowBuilder().addComponents(serverInfoMenu()))
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(
      `Emojis: ${guild.emojis.cache.size}\n` +
      `Created: <t:${timestamp}:D>\n` +
      `Boosts: ${guild.premiumSubscriptionCount || 0} | Level ${guild.premiumTier || 0}`
    ))
    .addSeparatorComponents(new SeparatorBuilder().setDivider(true))
    .addActionRowComponents(new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("serverinfo:refresh").setLabel("Refresh").setStyle(ButtonStyle.Secondary)
    ))
    .addTextDisplayComponents(new TextDisplayBuilder().setContent("-# Choose a button"));
}

async function serverInfo(interaction) {
  await interaction.reply({ components: [serverInfoContainer(interaction.guild)], flags: MessageFlags.IsComponentsV2 });
}

function serverInfoMenu() {
  return new StringSelectMenuBuilder()
    .setCustomId("serverinfo_menu")
    .setPlaceholder("Choose what to view")
    .addOptions(
      { label: "Roles", value: "roles", description: "View every server role" },
      { label: "Members", value: "members", description: "View the member list" },
      { label: "Channels", value: "channels", description: "View server channels" },
      { label: "Bots", value: "bots", description: "View bots in this server" },
      { label: "Emojis", value: "emojis", description: "View custom emojis" },
      { label: "Security", value: "security", description: "View security settings" }
    );
}

async function serverInfoSecurity(interaction) {
  const guild = interaction.guild;
  const levels = ["None", "Low", "Medium", "High", "Very High"];
  const text = `## Security | ${guild.name}\n\nVerification: ${levels[guild.verificationLevel] || guild.verificationLevel}\n2FA: ${guild.mfaLevel ? "Enabled" : "Not required"}\nFilter: ${guild.explicitContentFilter ?? "Unknown"}\nFeatures: ${guild.features.length ? guild.features.map((feature) => `\`${feature}\``).join(", ") : "None"}`;
  const container = new ContainerBuilder().setAccentColor(BRAND_COLOR).addTextDisplayComponents(new TextDisplayBuilder().setContent(text)).addActionRowComponents(new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("serverinfo:back").setLabel("Back").setStyle(ButtonStyle.Secondary))).addTextDisplayComponents(new TextDisplayBuilder().setContent("-# Private"));
  await interaction.reply({ components: [container], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral });
}
function activeHoneypotDraft(interaction, data) {
  const key = honeypotDraftKey(interaction);
  const draft = honeypotSetupDrafts.get(key) || honeypotDraftFromSettings(data);
  honeypotSetupDrafts.set(key, draft);
  return draft;
}

async function handleHoneypotChannelSelect(interaction) {
  if (interaction.customId !== "honeypot_setup_channel") {
    await interaction.reply(withBrandFiles({ embeds: [errorEmbed("Unknown channel menu.")], ephemeral: true }));
    return;
  }

  const data = guildData(interaction.guild.id);
  const draft = activeHoneypotDraft(interaction, data);
  draft.channelId = interaction.values[0] || null;

  await interaction.update({
    components: [honeypotSetupContainer(data, draft)],
    flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
  });
}

async function handleHoneypotSetupSelect(interaction, data) {
  if (!interaction.customId.startsWith("honeypot_setup_")) return false;

  const draft = activeHoneypotDraft(interaction, data);
  const value = interaction.values[0];

  if (interaction.customId === "honeypot_setup_enabled") draft.enabled = value === "true";
  if (interaction.customId === "honeypot_setup_action") draft.action = value || "ban";
  if (interaction.customId === "honeypot_setup_delete") draft.deleteMessage = value !== "false";

  await interaction.update({
    components: [honeypotSetupContainer(data, draft)],
    flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
  });
  return true;
}

async function saveHoneypotSetup(interaction, data) {
  const key = honeypotDraftKey(interaction);
  const draft = honeypotSetupDrafts.get(key);

  if (!draft || !draft.channelId) {
    await interaction.update({
      components: [honeypotNoticeContainer("Pick a channel first", "Choose the text channel Beacon should protect, then press **Save Changes** again.")],
      flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
    });
    return;
  }

  const channel = await interaction.guild.channels.fetch(draft.channelId).catch(() => null);
  if (!channel || channel.type !== ChannelType.GuildText) {
    await interaction.update({
      components: [honeypotNoticeContainer("Channel unavailable", "That text channel no longer exists. Run `/honeypot-setup` and choose another one.")],
      flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
    });
    return;
  }

  const botMember = interaction.guild.members.me || await interaction.guild.members.fetchMe().catch(() => null);
  const permissions = channel.permissionsFor(botMember);
  if (!permissions?.has(PermissionFlagsBits.ViewChannel) || !permissions?.has(PermissionFlagsBits.SendMessages)) {
    await interaction.update({
      components: [honeypotNoticeContainer("Missing channel permissions", `Beacon needs **View Channel** and **Send Messages** in ${channel}.`)],
      flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
    });
    return;
  }

  data.settings.honeypotChannelId = channel.id;
  data.settings.honeypotEnabled = draft.enabled;
  data.settings.honeypotAction = draft.action;
  data.settings.honeypotBanEnabled = draft.action === "ban";
  data.settings.honeypotDeleteMessage = draft.deleteMessage;
  saveData();

  const panel = await channel.send({
    components: [honeypotContainer(data)],
    flags: MessageFlags.IsComponentsV2,
  }).catch(() => null);

  if (!panel) {
    await interaction.update({
      components: [honeypotNoticeContainer("Could not post panel", `Beacon could not send the honeypot message in ${channel}. Check channel permissions and try again.`)],
      flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
    });
    return;
  }

  data.settings.honeypotMessageId = panel.id;
  saveData();
  honeypotSetupDrafts.delete(key);

  await interaction.update({
    components: [honeypotNoticeContainer("Honeypot saved", `The Components V2 honeypot panel was posted in ${channel}.\nProtection: **${draft.enabled ? "Enabled" : "Disabled"}** | Action: **${honeypotActionLabel(draft.action)}**`)],
    flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
  });
}

async function handleButton(interaction) {
  if (interaction.customId.startsWith("ticket_rating:")) {
    await handleTicketRatingButton(interaction);
    return;
  }

  if (interaction.customId === "beacon_status_refresh") {
    const stats = await fetchPublicStatusStats();
    await interaction.update({
      components: [statusV2Container(interaction.guild || null, stats, true)],
      flags: MessageFlags.IsComponentsV2,
    });
    return;
  }

  if (interaction.customId === "serverinfo:refresh") {
    await interaction.update({ components: [serverInfoContainer(interaction.guild)], flags: MessageFlags.IsComponentsV2 });
    return;
  }

  if (interaction.customId === "serverinfo:security") {
    await serverInfoSecurity(interaction);
    return;
  }

  if (interaction.customId === "serverinfo:back") {
    await interaction.update({ components: [serverInfoContainer(interaction.guild)], flags: MessageFlags.IsComponentsV2 });
    return;
  }

  if (interaction.customId.startsWith("serverinfo:")) {
    const [, kind, pageValue] = interaction.customId.split(":");
    if (["roles", "members", "channels", "bots", "emojis"].includes(kind)) {
      const payload = {
        components: [serverInfoDetailContainer(interaction.guild, kind, Number(pageValue) || 0)],
        flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
      };
      if (interaction.message?.flags?.has(MessageFlags.Ephemeral)) await interaction.update(payload);
      else await interaction.reply(payload);
      return;
    }
  }

  const data = guildData(interaction.guild.id);

  if (interaction.customId === "welcome_start") {
    if (data.settings.memberRoleId && interaction.member?.roles) await interaction.member.roles.add(data.settings.memberRoleId).catch(() => null);
    await interaction.reply({ components: [v2Notice("You’re in", "Take a look around, introduce yourself, and enjoy the server.")], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral });
    return;
  }

  if (interaction.customId === "welcome_customize") {
    const modal = new ModalBuilder().setCustomId("welcome_customize_modal").setTitle("Customize welcome").addComponents(
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("welcome_title").setLabel("Title").setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(100).setValue(data.settings.welcomeTitle || "")),
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("welcome_message").setLabel("Message").setStyle(TextInputStyle.Paragraph).setRequired(false).setMaxLength(1800).setValue(data.settings.welcomeMessage || "")),
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("welcome_thumbnail").setLabel("Thumbnail HTTPS URL").setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(500).setValue(data.settings.welcomeThumbnail || ""))
    );
    await interaction.showModal(modal); return;
  }

  if (interaction.customId.startsWith("sticky_remove:")) {
    await stickyRemove(interaction, data, interaction.customId.split(":")[1]); return;
  }
  if (interaction.customId.startsWith("sticky_configure:")) {
    const id = interaction.customId.split(":")[1]; const sticky = findSticky(data, id);
    if (!sticky) return interaction.reply({ components: [v2Notice("Sticky not found", "That item was removed from the library.", Colors.Red)], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral });
    const modal = new ModalBuilder().setCustomId(`sticky_modal:${id}`).setTitle("Configure sticky").addComponents(
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("sticky_title").setLabel("Title").setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(100).setValue(sticky.title)),
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("sticky_message").setLabel("Message").setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(1800).setValue(sticky.message)),
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("sticky_thumbnail").setLabel("Thumbnail HTTPS URL (optional)").setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(500).setValue(sticky.thumbnail || ""))
    ); await interaction.showModal(modal); return;
  }

  if (interaction.customId === "honeypot_setup_save") {
    await saveHoneypotSetup(interaction, data);
    return;
  }

  if (interaction.customId === "honeypot_setup_cancel") {
    honeypotSetupDrafts.delete(honeypotDraftKey(interaction));
    await interaction.update({
      components: [honeypotNoticeContainer("Honeypot setup cancelled", "No changes were saved.")],
      flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
    });
    return;
  }

  if (interaction.customId.startsWith("mod_action_confirm:")) {
    await confirmModerationAction(interaction, interaction.customId.split(":")[1]);
    return;
  }

  if (interaction.customId.startsWith("mod_action_cancel:")) {
    await cancelModerationAction(interaction, interaction.customId.split(":")[1]);
    return;
  }

  if (interaction.customId === "beacon_verify") {
    await handleVerifyButton(interaction, data);
    return;
  }

  if (interaction.customId.startsWith("suggest_vote:")) {
    await handleSuggestionVote(interaction, data);
    return;
  }

  if (interaction.customId.startsWith("giveaway_join:")) {
    await handleGiveawayJoin(interaction, data);
    return;
  }

  if (interaction.customId.startsWith("poll_vote:")) {
    await handlePollVote(interaction, data);
    return;
  }

  if (interaction.customId.startsWith("emoji_steal_confirm:")) {
    await confirmEmojiSteal(interaction, interaction.customId.split(":")[1], beaconUi());
    return;
  }

  if (interaction.customId.startsWith("emoji_steal_cancel:")) {
    await cancelEmojiSteal(interaction, interaction.customId.split(":")[1], beaconUi());
    return;
  }

  if (interaction.customId.startsWith("beacon_help_page:")) {
    const pageIndex = Number(interaction.customId.split(":")[1]);
    await interaction.update({
      components: [helpPageContainer(Number.isInteger(pageIndex) ? pageIndex : 0)],
      flags: MessageFlags.IsComponentsV2,
    });
    return;
  }

  if (interaction.customId.startsWith("badges_page:")) {
    const pageIndex = Number(interaction.customId.split(":")[1]);
    await interaction.update({
      components: [badgePageContainer(Number.isInteger(pageIndex) ? pageIndex : 0)],
      flags: MessageFlags.IsComponentsV2,
    });
    return;
  }

  if (interaction.customId === "beacon_refresh_health") {
    return health(interaction, data);
  }

  if (interaction.customId === "beacon_refresh_dashboard") {
    return dashboard(interaction, data);
  }

  if (interaction.customId === "beacon_refresh_settings") {
    return settings(interaction, data);
  }

  if (interaction.customId === "beacon_refresh_status") {
    await interaction.update({
      components: [statusContainer()],
      flags: MessageFlags.IsComponentsV2,
    });
    return;
  }

  if (interaction.customId === "beacon_test_dm") {
    const fakeMember = {
      user: interaction.user,
      guild: interaction.guild,
      send: (payload) => interaction.user.send(payload),
    };

    const sent = await sendJoinDm(fakeMember, data);

    if (sent) {
      await interaction.reply(withBrandFiles({ embeds: [successEmbed("Test DM sent", "Check your DMs from Beacon.")], ephemeral: true }));
    } else {
      await interaction.reply(withBrandFiles({ embeds: [errorEmbed("I could not DM you. Make sure your DMs are open.")], ephemeral: true }));
    }
    return;
  }

  if (interaction.customId === "ticket_open" || interaction.customId.startsWith("ticket_open:")) {
    await ticketHandlers.showTicketModal(interaction, data, beaconUi());
    return;
  }

  if (interaction.customId === "ticket_claim") {
    await ticketHandlers.claimTicket(interaction, data, beaconUi());
    return;
  }

  if (interaction.customId === "ticket_close") {
    await ticketHandlers.closeTicket(interaction, data, "Closed from ticket controls.", beaconUi());
    return;
  }

  if (interaction.customId === "onboarding_start") {
    if (data.settings.memberRoleId) {
      const role = interaction.guild.roles.cache.get(data.settings.memberRoleId);
      if (role) await interaction.member.roles.add(role).catch(() => null);
    }

    const embed = successEmbed(
      "You're in",
      "Introduce yourself, pick your interests, and start with the channels that matter most."
    ).addFields(
      { name: "Quick tip", value: "Servers with active introductions usually keep new members longer." }
    );
    await interaction.reply(withBrandFiles({ embeds: [embed], ephemeral: true }));
    return;
  }

  if (interaction.customId === "onboarding_rules") {
    await interaction.reply(withBrandFiles({
      embeds: [brandEmbed("Rules", "Be respectful, avoid spam, keep self-promo where it belongs, and use the right channel for the topic.")],
      ephemeral: true,
    }));
    return;
  }

  if (interaction.customId === "onboarding_support") {
    await interaction.reply(withBrandFiles({
      embeds: [brandEmbed("Support", "Need help? Ask the team or use the server's support channel.")],
      ephemeral: true,
    }));
    return;
  }

  if (interaction.customId.startsWith("event_")) {
    await handleEventButton(interaction, data);
  }
}

async function handleEventButton(interaction, data) {
  const parts = interaction.customId.split("_");
  const eventId = `${parts[0]}_${parts[1]}`;
  const choice = parts[2];
  const event = data.events.find((item) => item.id === eventId);

  if (!event) {
    await interaction.reply(withBrandFiles({ embeds: [errorEmbed("That event is no longer registered.")], ephemeral: true }));
    return;
  }

  event.yes = event.yes.filter((id) => id !== interaction.user.id);
  event.maybe = event.maybe.filter((id) => id !== interaction.user.id);
  event.no = event.no.filter((id) => id !== interaction.user.id);
  event[choice].push(interaction.user.id);
  saveData();

  const embed = brandEmbed(event.title, event.description)
    .addFields(
      { name: "Time", value: event.time, inline: true },
      { name: "Going", value: `${event.yes.length}`, inline: true },
      { name: "Maybe", value: `${event.maybe.length}`, inline: true }
    );

  await interaction.update(withBrandFiles({ embeds: [embed] }));
}

async function handleSelect(interaction) {
  const data = guildData(interaction.guild.id);

  if (await handleHoneypotSetupSelect(interaction, data)) return;

  if (interaction.customId === "sticky_library") {
    const sticky = findSticky(data, interaction.values[0]);
    if (!sticky) return interaction.reply({ components: [v2Notice("Sticky not found", "That media-library item no longer exists.", Colors.Red)], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral });
    await interaction.reply({ components: [stickyContainer(sticky, interaction.guild, true)], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral }); return;
  }

  if (interaction.customId === "serverinfo_menu") {
    const kind = interaction.values[0];
    if (kind === "security") {
      await serverInfoSecurity(interaction);
      return;
    }
    if (["roles", "members", "channels", "bots", "emojis"].includes(kind)) {
      await interaction.reply({
        components: [serverInfoDetailContainer(interaction.guild, kind, 0)],
        flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
      });
      return;
    }
  }

  if (interaction.customId === "ticket_open_dropdown") {
    await ticketHandlers.showTicketModal(interaction, data, beaconUi());
    return;
  }

  if (interaction.customId === "ticket_setup_panel_select") {
    await interaction.update({
      components: [
        new ContainerBuilder()
          .setAccentColor(BRAND_COLOR)
          .addTextDisplayComponents(new TextDisplayBuilder().setContent("## Ticket panel selected\nBeacon will use the selected panel when /ticketpanel is posted."))
      ],
      flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
    });
    return;
  }

  const roles = data.rolePanels[interaction.customId];

  if (!roles) {
    await interaction.reply(withBrandFiles({ embeds: [errorEmbed("That role panel is no longer registered.")], ephemeral: true }));
    return;
  }

  const roleId = interaction.values[0];
  if (!roles.includes(roleId)) {
    await interaction.reply(withBrandFiles({ embeds: [errorEmbed("That role does not belong to this panel.")], ephemeral: true }));
    return;
  }

  const role = interaction.guild.roles.cache.get(roleId);
  if (!role) {
    await interaction.reply(withBrandFiles({ embeds: [errorEmbed("That role no longer exists.")], ephemeral: true }));
    return;
  }

  if (interaction.member.roles.cache.has(roleId)) {
    await interaction.member.roles.remove(role).catch(() => null);
    await interaction.reply(withBrandFiles({ embeds: [successEmbed("Role removed", `${role} was removed from your profile.`)], ephemeral: true }));
  } else {
    await interaction.member.roles.add(role).catch(() => null);
    await interaction.reply(withBrandFiles({ embeds: [successEmbed("Role added", `${role} was added to your profile.`)], ephemeral: true }));
  }
}

function addBotLog(guild, title, description) {
  const data = guildData(guild.id);
  data.botLogs.unshift({
    title: String(title || "Bot action").slice(0, 100),
    description: String(description || "").slice(0, 300),
    at: new Date().toISOString(),
  });
  data.botLogs = data.botLogs.slice(0, 100);
  saveData();
}

async function log(guild, title, description) {
  addBotLog(guild, title, description);
  await sendAuditLog(guild, title, description, `${String(title || "event").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "event"}.txt`);
}

async function sendAuditLog(guild, title, description, filename = "beacon-event.txt") {
  const data = guildData(guild.id);
  if (!data.settings.logChannelEnabled || !data.settings.logChannelId) return false;
  const channel = guild.channels.cache.get(data.settings.logChannelId) || await guild.channels.fetch(data.settings.logChannelId).catch(() => null);
  if (!channel?.isTextBased()) return false;
  const auditText = ["Beacon audit event", `Guild: ${guild.name} (${guild.id})`, `Event: ${title}`, `Time: ${new Date().toISOString()}`, "", String(description || "")].join("\n");
  await channel.send(withBrandFiles({ embeds: [brandEmbed(title, description)], files: [new AttachmentBuilder(Buffer.from(auditText, "utf8"), { name: filename.slice(0, 90).replace(/[^a-zA-Z0-9._-]/g, "-") })] })).catch((error) => console.error(`[audit] Could not write log: ${error.message}`));
  return true;
}

process.on("SIGINT", () => {
  saveData();
  process.exit(0);
});

startProfileSyncServer();
client.login(TOKEN)
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
