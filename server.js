// server.ts
import express from "express";
import path2 from "path";
import { fileURLToPath } from "url";
import { Router } from "express";
import crypto2 from "crypto";
import fs from "fs";
import path from "path";
import crypto from "crypto";

var DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), "data"));
var DB_FILE = path.join(DATA_DIR, "freelancer_platform.json");

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}
function verifyPassword(password, stored) {
  if (typeof stored !== "string") return false;
  if (stored.startsWith("scrypt:")) {
    const [, salt, expected] = stored.split(":");
    const actual = Buffer.from(crypto.scryptSync(password, salt, 64).toString("hex"), "hex");
    const expectedBuf = Buffer.from(expected || "", "hex");
    return actual.length === expectedBuf.length && crypto.timingSafeEqual(actual, expectedBuf);
  }
  // Backward-compatible login for old local demo data; upgrade occurs on successful login.
  const legacy = crypto.createHash("sha256").update(password).digest("hex");
  const a = Buffer.from(legacy); const b = Buffer.from(stored);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

var DEFAULT_CONFIG = {
  operatingCountry: "EG",
  currency: "USD",
  platformCommissionPercent: 10,
  gatewayFeePercent: 2.5,
  supportedGateways: [
    { id: "paymob", nameAr: "\u0628\u0627\u064A \u0645\u0648\u0628 (\u0628\u0637\u0627\u0642\u0627\u062A \u0628\u0646\u0643\u064A\u0629 \u0648\u0645\u064A\u0632\u0629)", nameEn: "Paymob (Cards & Meeza)", icon: "\u{1F4B3}" },
    { id: "fawry", nameAr: "\u0641\u0648\u0631\u064A (Fawry Pay)", nameEn: "Fawry Pay", icon: "\u{1F3EA}" },
    { id: "vodafone_cash", nameAr: "\u0645\u062D\u0627\u0641\u0638 \u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A\u0629 (\u0641\u0648\u062F\u0627\u0641\u0648\u0646 \u0643\u0627\u0634)", nameEn: "Smart Wallets (Vodafone Cash)", icon: "\u{1F4F1}" },
    { id: "mada", nameAr: "\u0645\u062F\u0649 (Mada - \u0627\u0644\u0633\u0639\u0648\u062F\u064A\u0629)", nameEn: "Mada (KSA)", icon: "\u{1F1F8}\u{1F1E6}" },
    { id: "stc_pay", nameAr: "STC Pay", nameEn: "STC Pay", icon: "\u26A1" },
    { id: "stripe", nameAr: "\u0633\u062A\u0631\u0627\u064A\u0628 / \u0628\u0637\u0627\u0642\u0627\u062A \u0627\u0626\u062A\u0645\u0627\u0646 \u062F\u0648\u0644\u064A\u0629", nameEn: "Stripe / Credit Cards", icon: "\u{1F310}" }
  ]
};

var DatabaseManager = class {
  constructor() {
    this.remoteStateUrl = String(process.env.SUPABASE_STATE_URL || "").trim();
    this.remoteAppToken = String(process.env.SUPABASE_APP_TOKEN || "");
    this.remoteEnabled = Boolean(this.remoteStateUrl || this.remoteAppToken);
    if (this.remoteEnabled && (!this.remoteStateUrl || !this.remoteAppToken)) {
      throw new Error("Both SUPABASE_STATE_URL and SUPABASE_APP_TOKEN must be configured.");
    }
    this.saveQueue = Promise.resolve();
    this.lastPersistenceError = null;
    this.data = this.remoteEnabled ? null : this.loadData();
  }
  async initialize() {
    if (!this.remoteEnabled) return;
    const response = await fetch(this.remoteStateUrl, {
      method: "GET",
      headers: {
        "x-app-token": this.remoteAppToken,
        "apikey": process.env.SUPABASE_PUBLISHABLE_KEY || ""
      }
    });
    if (!response.ok) throw new Error("Supabase state store is unavailable (HTTP " + response.status + ").");
    const payload = await response.json();
    if (payload.data && typeof payload.data === "object" && !Array.isArray(payload.data)) {
      const loaded = payload.data;
      loaded.users ||= [];
      loaded.freelancers ||= [];
      loaded.projects ||= [];
      loaded.proposals ||= [];
      loaded.messages ||= [];
      loaded.offers ||= [];
      loaded.reviews ||= [];
      loaded.transactions ||= [];
      loaded.communityPosts ||= [];
      loaded.communityGroups ||= [];
      loaded.paymentConfig ||= DEFAULT_CONFIG;
      this.data = loaded;
      await this.persistRemote(loaded);
      return;
    }
    // Preserve the project's existing clean-install and local-data migration behavior.
    this.data = this.loadData();
    await this.flush();
  }
  persistRemote(data) {
    const snapshot = JSON.parse(JSON.stringify(data));
    this.saveQueue = this.saveQueue.then(async () => {
      const response = await fetch(this.remoteStateUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-app-token": this.remoteAppToken,
          "apikey": process.env.SUPABASE_PUBLISHABLE_KEY || ""
        },
        body: JSON.stringify({ data: snapshot })
      });
      if (!response.ok) throw new Error("Supabase state write failed (HTTP " + response.status + ").");
      this.lastPersistenceError = null;
    }).catch((error) => {
      this.lastPersistenceError = error;
      console.error("Persistent database write failed:", error.message);
    });
    return this.saveQueue;
  }
  async flush() {
    await this.saveQueue;
    if (this.lastPersistenceError) throw this.lastPersistenceError;
  }
  loadData() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      if (fs.existsSync(DB_FILE)) {
        const content = fs.readFileSync(DB_FILE, "utf-8");
        const loaded = JSON.parse(content);
        loaded.users ||= []; loaded.freelancers ||= []; loaded.projects ||= []; loaded.proposals ||= [];
        loaded.messages ||= []; loaded.offers ||= []; loaded.reviews ||= []; loaded.transactions ||= []; loaded.communityPosts ||= []; loaded.communityGroups ||= [];
        loaded.paymentConfig ||= DEFAULT_CONFIG;
        // Remove the known insecure sample administrator from older local copies.
        const oldDefaultHash = crypto.createHash("sha256").update("admin123").digest("hex");
        const oldLength = loaded.users.length;
        loaded.users = loaded.users.filter((u) => !(u.id === "usr-admin" && u.email === "admin@freelancer.com" && u.passwordHash === oldDefaultHash));
        const adminEmail = String(process.env.ADMIN_EMAIL || "").trim().toLowerCase();
        const adminPassword = String(process.env.ADMIN_PASSWORD || "");
        if (adminEmail && adminPassword.length >= 12 && !loaded.users.some((u) => u.role === "admin")) {
          loaded.users.push({ id: "usr-admin-" + crypto.randomUUID().slice(0, 8), name: "مدير المنصة", email: adminEmail, passwordHash: hashPassword(adminPassword), role: "admin", avatar: "AD", country: "EG", balance: 0, createdAt: new Date().toISOString() });
        }
        this.saveData(loaded);
        return loaded;
      }
    } catch (e) {
      console.error("Error loading database; refusing to continue with an empty replacement database.", e);
      if (fs.existsSync(DB_FILE)) {
        throw new Error("The existing database could not be read. Startup stopped to protect existing data.", { cause: e });
      }
      throw e;
    }

    // No hard-coded administrator credentials. Configure ADMIN_EMAIL and ADMIN_PASSWORD locally if needed.
    const adminEmail = String(process.env.ADMIN_EMAIL || "").trim().toLowerCase();
    const adminPassword = String(process.env.ADMIN_PASSWORD || "");
    const initial = {
      users: adminEmail && adminPassword.length >= 12 ? [{
        id: "usr-admin", name: "مدير المنصة", email: adminEmail,
        passwordHash: hashPassword(adminPassword), role: "admin", avatar: "AD",
        country: "EG", balance: 0, createdAt: new Date().toISOString()
      }] : [],
      freelancers: [],
      projects: [],
      proposals: [],
      messages: [],
      offers: [],
      reviews: [],
      transactions: [],
      communityPosts: [],
      communityGroups: [],
      paymentConfig: DEFAULT_CONFIG
    };
    
    this.saveData(initial);
    return initial;
  }
  saveData(data) {
    if (this.remoteEnabled) {
      this.persistRemote(data);
      return;
    }
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tempFile = DB_FILE + ".tmp";
    try {
      fs.writeFileSync(tempFile, JSON.stringify(data, null, 2), "utf-8");
      fs.renameSync(tempFile, DB_FILE);
    } catch (err) {
      try { if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile); } catch {}
      console.error("Error saving database; the write did not complete.", err);
      throw err;
    }
  }
  getSnapshot() {
    return this.data;
  }
  mutate(mutator) {
    mutator(this.data);
    this.saveData(this.data);
    return this.data;
  }
};
var dbManager = new DatabaseManager();

// src/server/routes.ts
var apiRouter = Router();
apiRouter.get("/health", (req, res) => res.json({ ok: true }));
var sessions = /* @__PURE__ */ new Map();

function getAuthUser(req) {
  const authHeader = req.headers.authorization;
  const token = authHeader?.replace("Bearer ", "") || req.headers["x-session-token"];
  if (!token) return null;
  const userId = sessions.get(token);
  if (!userId) return null;
  const db = dbManager.getSnapshot();
  return db.users.find((u) => u.id === userId) || null;
}
function requireAuth(req, res) {
  const user = getAuthUser(req);
  if (!user) { res.status(401).json({ error: "سجل الدخول أولاً." }); return null; }
  return user;
}
function requireRole(req, res, roles) {
  const user = requireAuth(req, res);
  if (!user) return null;
  if (!roles.includes(user.role)) { res.status(403).json({ error: "ليس لديك صلاحية لتنفيذ هذه العملية." }); return null; }
  return user;
}

function serializeCommunityPost(post, viewerId) {
  const likes = Array.isArray(post.likes) ? post.likes : [];
  const comments = Array.isArray(post.comments) ? post.comments : [];
  return {
    id: post.id, authorName: post.authorName, authorRole: post.authorRole, authorAvatar: post.authorAvatar,
    content: post.content,
    image: typeof post.image === "string" && /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(post.image) ? post.image : null,
    createdAt: post.createdAt, updatedAt: post.updatedAt,
    isMine: post.authorId === viewerId, likeCount: likes.length, likedByMe: likes.includes(viewerId),
    shareCount: Number(post.shareCount) || 0, commentCount: comments.length,
    comments: comments.map((comment) => ({
      id: comment.id, authorName: comment.authorName, authorRole: comment.authorRole,
      authorAvatar: comment.authorAvatar, content: comment.content, createdAt: comment.createdAt,
      isMine: comment.authorId === viewerId, canDelete: comment.authorId === viewerId || post.authorId === viewerId
    }))
  };
}

function communityAuthorAvatar(user) {
  const value = typeof user.avatar === "string" ? user.avatar.trim() : "";
  if (value && !value.startsWith("data:") && value.length <= 8) return value;
  return String(user.name || "FF").trim().split(/\s+/).map((part) => part[0] || "").join("").slice(0, 2).toUpperCase() || "FF";
}

apiRouter.get("/community/posts", (req, res) => {
  const user = requireRole(req, res, ["client", "freelancer"]); if (!user) return;
  const roleFilter = String(req.query.role || "all").toLowerCase();
  if (!["all", "client", "freelancer"].includes(roleFilter)) return res.status(400).json({ error: "Invalid community feed filter." });
  const db = dbManager.getSnapshot();
  const posts = (db.communityPosts || [])
    .filter((post) => roleFilter === "all" || post.authorRole === roleFilter)
    .slice()
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .map((post) => serializeCommunityPost(post, user.id));
  res.json({ posts });
});

apiRouter.post("/community/posts", (req, res) => {
  const user = requireRole(req, res, ["client", "freelancer"]); if (!user) return;
  const content = String(req.body?.content || "").trim();
  const image = req.body?.image == null ? null : String(req.body.image);
  if (!content || content.length > 2000) return res.status(400).json({ error: "Write a post containing 1 to 2000 characters." });
  if (image && (image.length > 600000 || !/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(image))) {
    return res.status(400).json({ error: "Use a supported image smaller than the upload limit." });
  }
  const post = {
    id: "post-" + crypto2.randomUUID().slice(0, 12),
    authorId: user.id, authorName: user.name, authorRole: user.role, authorAvatar: communityAuthorAvatar(user),
    content, image, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    likes: [], comments: [], shareCount: 0
  };
  dbManager.mutate((data) => { data.communityPosts ||= []; data.communityPosts.unshift(post); });
  res.status(201).json({ post: serializeCommunityPost(post, user.id) });
});

apiRouter.delete("/community/posts/:id", (req, res) => {
  const user = requireRole(req, res, ["client", "freelancer"]); if (!user) return;
  const post = (dbManager.getSnapshot().communityPosts || []).find((item) => item.id === req.params.id);
  if (!post) return res.status(404).json({ error: "Post not found." });
  if (post.authorId !== user.id) return res.status(403).json({ error: "You can delete only your own posts." });
  dbManager.mutate((data) => { data.communityPosts = (data.communityPosts || []).filter((item) => item.id !== req.params.id); });
  res.json({ success: true });
});

apiRouter.post("/community/posts/:id/like", (req, res) => {
  const user = requireRole(req, res, ["client", "freelancer"]); if (!user) return;
  const post = (dbManager.getSnapshot().communityPosts || []).find((item) => item.id === req.params.id);
  if (!post) return res.status(404).json({ error: "Post not found." });
  let liked = false;
  dbManager.mutate((data) => {
    const target = data.communityPosts.find((item) => item.id === req.params.id);
    target.likes = Array.isArray(target.likes) ? target.likes : [];
    const index = target.likes.indexOf(user.id);
    if (index >= 0) target.likes.splice(index, 1);
    else { target.likes.push(user.id); liked = true; }
  });
  const updated = (dbManager.getSnapshot().communityPosts || []).find((item) => item.id === req.params.id);
  res.json({ liked, likeCount: (updated.likes || []).length });
});

apiRouter.post("/community/posts/:id/comments", (req, res) => {
  const user = requireRole(req, res, ["client", "freelancer"]); if (!user) return;
  const content = String(req.body?.content || "").trim();
  if (!content || content.length > 800) return res.status(400).json({ error: "Write a comment containing 1 to 800 characters." });
  const post = (dbManager.getSnapshot().communityPosts || []).find((item) => item.id === req.params.id);
  if (!post) return res.status(404).json({ error: "Post not found." });
  const comment = {
    id: "comment-" + crypto2.randomUUID().slice(0, 12),
    authorId: user.id, authorName: user.name, authorRole: user.role,
    authorAvatar: communityAuthorAvatar(user), content, createdAt: new Date().toISOString()
  };
  dbManager.mutate((data) => {
    const target = data.communityPosts.find((item) => item.id === req.params.id);
    target.comments = Array.isArray(target.comments) ? target.comments : [];
    target.comments.push(comment);
  });
  res.status(201).json({ comment: {
    id: comment.id, authorName: comment.authorName, authorRole: comment.authorRole, authorAvatar: comment.authorAvatar,
    content: comment.content, createdAt: comment.createdAt, isMine: true, canDelete: true
  }});
});

apiRouter.delete("/community/posts/:postId/comments/:commentId", (req, res) => {
  const user = requireRole(req, res, ["client", "freelancer"]); if (!user) return;
  const db = dbManager.getSnapshot();
  const post = (db.communityPosts || []).find((item) => item.id === req.params.postId);
  if (!post) return res.status(404).json({ error: "Post not found." });
  const comment = (post.comments || []).find((item) => item.id === req.params.commentId);
  if (!comment) return res.status(404).json({ error: "Comment not found." });
  if (comment.authorId !== user.id && post.authorId !== user.id) return res.status(403).json({ error: "You cannot delete this comment." });
  dbManager.mutate((data) => {
    const target = data.communityPosts.find((item) => item.id === req.params.postId);
    target.comments = (target.comments || []).filter((item) => item.id !== req.params.commentId);
  });
  res.json({ success: true });
});

apiRouter.post("/community/posts/:id/share", (req, res) => {
  const user = requireRole(req, res, ["client", "freelancer"]); if (!user) return;
  const post = (dbManager.getSnapshot().communityPosts || []).find((item) => item.id === req.params.id);
  if (!post) return res.status(404).json({ error: "Post not found." });
  let shareCount = 0;
  dbManager.mutate((data) => {
    const target = data.communityPosts.find((item) => item.id === req.params.id);
    target.shareCount = (Number(target.shareCount) || 0) + 1;
    shareCount = target.shareCount;
  });
  res.json({ success: true, shareCount });
});


function serializeCommunityGroup(group, viewerId) {
  const members = Array.isArray(group.members) ? group.members : [];
  return {
    id: group.id, name: group.name, description: group.description,
    topic: group.topic || "", creatorName: group.creatorName, creatorRole: group.creatorRole,
    createdAt: group.createdAt, isMine: group.creatorId === viewerId,
    memberCount: members.length, joinedByMe: members.includes(viewerId)
  };
}
apiRouter.get("/community/groups", (req, res) => {
  const user = requireRole(req, res, ["client", "freelancer"]); if (!user) return;
  const groups = (dbManager.getSnapshot().communityGroups || []).slice()
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .map((group) => serializeCommunityGroup(group, user.id));
  res.json({ groups });
});
apiRouter.post("/community/groups", (req, res) => {
  const user = requireRole(req, res, ["client", "freelancer"]); if (!user) return;
  const name = String(req.body?.name || "").trim();
  const description = String(req.body?.description || "").trim();
  const topic = String(req.body?.topic || "").trim();
  if (name.length < 3 || name.length > 60) return res.status(400).json({ error: "Group name must contain 3 to 60 characters." });
  if (description.length < 10 || description.length > 500) return res.status(400).json({ error: "Group description must contain 10 to 500 characters." });
  if (topic.length > 60) return res.status(400).json({ error: "Group topic must be 60 characters or fewer." });
  const now = new Date().toISOString();
  const group = {
    id: "group-" + crypto2.randomUUID().slice(0, 12), name, description, topic,
    creatorId: user.id, creatorName: user.name, creatorRole: user.role,
    createdAt: now, members: [user.id]
  };
  dbManager.mutate((data) => { data.communityGroups ||= []; data.communityGroups.unshift(group); });
  res.status(201).json({ group: serializeCommunityGroup(group, user.id) });
});
apiRouter.post("/community/groups/:id/join", (req, res) => {
  const user = requireRole(req, res, ["client", "freelancer"]); if (!user) return;
  const existing = (dbManager.getSnapshot().communityGroups || []).find((group) => group.id === req.params.id);
  if (!existing) return res.status(404).json({ error: "Group not found." });
  let joined = false;
  let memberCount = 0;
  dbManager.mutate((data) => {
    const group = (data.communityGroups || []).find((item) => item.id === req.params.id);
    group.members = Array.isArray(group.members) ? group.members : [];
    const index = group.members.indexOf(user.id);
    if (index >= 0) group.members.splice(index, 1);
    else { group.members.push(user.id); joined = true; }
    memberCount = group.members.length;
  });
  res.json({ success: true, joined, memberCount });
});

apiRouter.post("/auth/register", (req, res) => {
  const { name, email, password, role, country } = req.body;
  if (!name || !email || !password || !role) {
    res.status(400).json({ error: "Name, email, password, and role are required" }); return;
  }
  if (role !== "client" && role !== "freelancer") {
    res.status(403).json({ error: "Administrator accounts cannot be created through public registration." }); return;
  }
  if (String(name).trim().length < 2 || String(name).trim().length > 80 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim()) || String(password).length < 8 || String(password).length > 128) {
    res.status(400).json({ error: "Enter a valid name/email and a password between 8 and 128 characters." }); return;
  }
  const db = dbManager.getSnapshot();
  if (db.users.some((u) => u.email.toLowerCase() === String(email).trim().toLowerCase())) {
    res.status(409).json({ error: "User with this email already exists" });
    return;
  }
  const userId = "usr-" + crypto2.randomUUID().slice(0, 8);
  const initials = name.trim().split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase() || "FF";
  const newUser = {
    id: userId,
    name: name.trim(),
    email: email.trim().toLowerCase(),
    passwordHash: hashPassword(password),
    role,
    onboardingCompleted: role !== "freelancer",
    avatar: initials,
    country: country || "EG",
    balance: 0, // Demo balances are never credited automatically
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  dbManager.mutate((data) => {
    data.users.push(newUser);
    if (newUser.role === "freelancer") {
      data.freelancers.push({
        id: "fl-" + crypto2.randomUUID().slice(0, 8),
        userId: newUser.id,
        name: newUser.name,
        avatar: newUser.avatar,
        titleAr: "\u0645\u0633\u062A\u0642\u0644 \u0645\u062D\u062A\u0631\u0641 \u0641\u064A \u0627\u0644\u0645\u0646\u0635\u0629",
        titleEn: "Verified Platform Freelancer",
        experienceAr: "3 \u0633\u0646\u0648\u0627\u062A \u062E\u0628\u0631\u0629",
        experienceEn: "3 years experience",
        rating: 5,
        reviewCount: 0,
        hourlyRate: 35,
        completedProjects: 0,
        responseTimeAr: "\u062E\u0644\u0627\u0644 \u0633\u0627\u0639\u0629",
        responseTimeEn: "Within 1 hour",
        bioAr: "\u062E\u0628\u064A\u0631 \u0645\u0633\u062A\u0642\u0644 \u0623\u0633\u0639\u0649 \u0644\u062A\u0642\u062F\u064A\u0645 \u0623\u0641\u0636\u0644 \u062C\u0648\u062F\u0629 \u0639\u0645\u0644 \u0645\u0639 \u0627\u0644\u0627\u0644\u062A\u0632\u0627\u0645 \u0628\u0627\u0644\u0645\u0648\u0627\u0639\u064A\u062F \u0648\u0627\u0644\u0645\u0648\u0627\u0635\u0641\u0627\u062A.",
        bioEn: "Independent expert delivering high-end work aligned with timelines and briefs.",
        skills: ["Web", "UI/UX", "Development"],
        country: newUser.country
      });
    }
  });
  const sessionToken = crypto2.randomUUID();
  sessions.set(sessionToken, newUser.id);
  const { passwordHash, ...userSafe } = newUser;
  if (userSafe.role === "freelancer") userSafe.onboardingCompleted = false;
  res.status(201).json({ user: userSafe, token: sessionToken });
});

apiRouter.post("/auth/login", (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    res.status(400).json({ error: "Email and password are required" });
    return;
  }
  const db = dbManager.getSnapshot();
  const user = db.users.find((u) => u.email.toLowerCase() === email.toLowerCase());
  if (!user || !verifyPassword(String(password), user.passwordHash)) {
    res.status(401).json({ error: "Invalid email or password" }); return;
  }
  if (!String(user.passwordHash).startsWith("scrypt:")) {
    dbManager.mutate((data) => { const current = data.users.find((u) => u.id === user.id); if (current) current.passwordHash = hashPassword(String(password)); });
  }
  const sessionToken = crypto2.randomUUID();
  sessions.set(sessionToken, user.id);
  const { passwordHash, ...userSafe } = user;
  if (userSafe.role === "freelancer") {
    const profile = db.freelancers.find((f) => f.userId === user.id);
    userSafe.onboardingCompleted = Boolean(profile?.profileComplete);
  }
  res.json({ user: userSafe, token: sessionToken });
});

apiRouter.get("/auth/me", (req, res) => {
  const user = getAuthUser(req);
  if (!user) {
    res.status(401).json({ error: "Unauthorized or invalid session" });
    return;
  }
  const { passwordHash, ...userSafe } = user;
  if (userSafe.role === "freelancer") {
    const profile = dbManager.getSnapshot().freelancers.find((f) => f.userId === user.id);
    userSafe.onboardingCompleted = Boolean(profile?.profileComplete);
  }
  res.json({ user: userSafe });
});

apiRouter.post("/auth/logout", (req, res) => {
  const authHeader = req.headers.authorization;
  const token = authHeader?.replace("Bearer ", "") || req.headers["x-session-token"];
  if (token) sessions.delete(token);
  res.json({ success: true });
});

apiRouter.get("/projects", (req, res) => {
  const { category, status, query } = req.query;
  const db = dbManager.getSnapshot();
  const user = getAuthUser(req);
  let results = [...db.projects];
  if (user?.role === "client") {
    results = results.filter((p) => p.clientId === user.id);
  } else if (user?.role === "freelancer") {
    results = results
      .filter((p) => p.status === "open" || p.selectedFreelancerId === user.id)
      // Expose only project-listing fields to freelancers, never internal client IDs or escrow data.
      .map((p) => ({
        id: p.id,
        title: p.title,
        category: p.category,
        budget: p.budget,
        currency: p.currency,
        deadline: p.deadline,
        status: p.status,
        details: p.details,
        clientName: p.clientName,
        createdAt: p.createdAt,
        hasSubmittedProposal: db.proposals.some((proposal) => proposal.projectId === p.id && proposal.freelancerId === user.id)
      }));
  } else if (user?.role !== "admin") {
    results = results.filter((p) => p.status === "open");
    // Anonymous listing requests receive the same limited, public fields as open project cards.
    results = results.map((p) => ({
      id: p.id,
      title: p.title,
      category: p.category,
      budget: p.budget,
      currency: p.currency,
      deadline: p.deadline,
      status: p.status,
      details: p.details,
      clientName: p.clientName,
      createdAt: p.createdAt
    }));
  }
  if (status && status !== "all") {
    results = results.filter((p) => p.status === status);
  }
  if (category && category !== "all") {
    results = results.filter((p) => p.category.toLowerCase().includes(String(category).toLowerCase()));
  }
  if (query) {
    const q = String(query).toLowerCase();
    results = results.filter(
      (p) => p.title.toLowerCase().includes(q) || p.details.toLowerCase().includes(q) || p.clientName.toLowerCase().includes(q)
    );
  }
  res.json({ projects: results });
});

apiRouter.get("/projects/:id", (req, res) => {
  const { id } = req.params;
  const db = dbManager.getSnapshot();
  const project = db.projects.find((p) => p.id === id);
  if (!project) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const user = getAuthUser(req);
  const canViewInternalFields = Boolean(user && (
    user.role === "admin" ||
    project.clientId === user.id ||
    project.selectedFreelancerId === user.id
  ));
  if (!canViewInternalFields && project.status !== "open") {
    return res.status(404).json({ error: "Project not found" });
  }
  if (canViewInternalFields) return res.json({ project });
  const publicProject = {
    id: project.id,
    title: project.title,
    category: project.category,
    budget: project.budget,
    currency: project.currency,
    deadline: project.deadline,
    status: project.status,
    details: project.details,
    clientName: project.clientName,
    createdAt: project.createdAt
  };
  res.json({ project: publicProject });
});

apiRouter.post("/projects", (req, res) => {
  const user = requireRole(req, res, ["client", "admin"]); if (!user) return;
  const { title, category, budget, deadline, details } = req.body;
  if (!title || !category || !budget || !deadline || !details || !Number.isFinite(Number(budget)) || Number(budget) <= 0 || String(title).length > 160 || String(details).length > 10000) {
    res.status(400).json({ error: "All project fields are required" });
    return;
  }
  const clientId = user.id;
  const clientName = user.name;
  const db = dbManager.getSnapshot();
  const commission = Math.round(Number(budget) * (db.paymentConfig.platformCommissionPercent / 100));
  const newProject = {
    id: "proj-" + crypto2.randomUUID().slice(0, 8),
    clientId,
    clientName,
    title: title.trim(),
    category,
    budget: Number(budget),
    currency: "USD",
    deadline,
    status: "open",
    details: details.trim(),
    escrowFunded: false,
    escrowAmount: 0,
    platformCommission: commission,
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  dbManager.mutate((data) => {
    data.projects.unshift(newProject);
  });
  res.status(201).json({ project: newProject });
});

apiRouter.get("/projects/:id/proposals", (req, res) => {
  const user = requireRole(req, res, ["client", "admin"]); if (!user) return;
  const db = dbManager.getSnapshot();
  const project = db.projects.find((p) => p.id === req.params.id);
  if (!project) return res.status(404).json({ error: "Project not found" });
  if (user.role !== "admin" && project.clientId !== user.id) {
    return res.status(403).json({ error: "Only the project owner can view its proposals." });
  }
  const proposals = db.proposals.filter((proposal) => proposal.projectId === project.id);
  res.json({ proposals });
});

apiRouter.post("/projects/:id/proposals", (req, res) => {
  const user = requireRole(req, res, ["freelancer"]); if (!user) return;
  const { id: projectId } = req.params;
  const { bidAmount, deliveryDays, coverLetter } = req.body;
  if (!bidAmount || !deliveryDays || !coverLetter) {
    res.status(400).json({ error: "Bid amount, delivery days, and cover letter are required" });
    return;
  }
  const db = dbManager.getSnapshot();
  const project = db.projects.find((p) => p.id === projectId);
  if (!project) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  if (project.status !== "open" || project.clientId === user.id) return res.status(400).json({ error: "This project is not accepting proposals." });
  if (!Number.isFinite(Number(bidAmount)) || Number(bidAmount) <= 0 || !Number.isInteger(Number(deliveryDays)) || Number(deliveryDays) < 1 || String(coverLetter).length > 5000) return res.status(400).json({ error: "Invalid proposal details." });
  if (db.proposals.some((p) => p.projectId === projectId && p.freelancerId === user.id)) return res.status(409).json({ error: "You have already submitted a proposal." });
  const freelancerId = user.id;
  const freelancerName = user.name;
  const freelancerAvatar = user.avatar || "FF";
  const newProposal = {
    id: "prop-" + crypto2.randomUUID().slice(0, 8),
    projectId,
    freelancerId,
    freelancerName,
    freelancerAvatar,
    freelancerRating: 5,
    bidAmount: Number(bidAmount),
    deliveryDays: Number(deliveryDays),
    coverLetter: coverLetter.trim(),
    status: "submitted",
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  dbManager.mutate((data) => {
    data.proposals.push(newProposal);
  });
  res.status(201).json({ proposal: newProposal });
});

apiRouter.post("/proposals/:id/accept", (req, res) => {
  const user = requireRole(req, res, ["client", "admin"]); if (!user) return;
  const { id: proposalId } = req.params;
  const { gatewayProvider = "paymob", countryCode = "EG" } = req.body;
  const db = dbManager.getSnapshot();
  const proposal = db.proposals.find((p) => p.id === proposalId);
  if (!proposal) {
    res.status(404).json({ error: "Proposal not found" });
    return;
  }
  const project = db.projects.find((p) => p.id === proposal.projectId);
  if (!project) {
    res.status(404).json({ error: "Associated project not found" });
    return;
  }
  if (user.role !== "admin" && project.clientId !== user.id) return res.status(403).json({ error: "Only the project owner can accept proposals." });
  if (project.status !== "open") return res.status(409).json({ error: "Project is no longer open." });
  const commission = Math.round(proposal.bidAmount * (db.paymentConfig.platformCommissionPercent / 100));
  const refNum = "ESC-" + Math.floor(1e6 + Math.random() * 9e6);
  dbManager.mutate((data) => {
    data.proposals.forEach((p) => {
      if (p.projectId === project.id) {
        p.status = p.id === proposalId ? "accepted" : "rejected";
      }
    });
    const targetProject = data.projects.find((p) => p.id === project.id);
    if (targetProject) {
      targetProject.status = "in-progress";
      targetProject.escrowFunded = false; // Demo mode: no real funds are collected or held.
      targetProject.demoEscrowAmount = proposal.bidAmount;
      targetProject.platformCommission = commission;
      targetProject.selectedFreelancerId = proposal.freelancerId;
      targetProject.selectedFreelancerName = proposal.freelancerName;
    }
    const depositTx = {
      id: "tx-" + crypto2.randomUUID().slice(0, 8),
      projectId: project.id,
      projectTitle: project.title,
      userId: project.clientId,
      userName: project.clientName,
      userRole: "client",
      type: "escrow_deposit",
      amount: proposal.bidAmount,
      currency: "USD",
      status: "demo_only",
      gatewayProvider: "demo_simulation",
      countryCode,
      referenceNumber: refNum,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    data.transactions.unshift(depositTx);
    data.messages.push({
      id: "msg-" + crypto2.randomUUID().slice(0, 8),
      projectId: project.id,
      senderId: "system",
      senderName: "Freelancer Finder Escrow",
      senderRole: "admin",
      recipientId: proposal.freelancerId,
      content: `\u{1F389} \u062A\u0645 \u0642\u0628\u0648\u0644 \u0627\u0644\u0639\u0631\u0636 \u0648\u0625\u064A\u062F\u0627\u0639 \u0645\u0628\u0644\u063A \u0627\u0644\u0645\u0634\u0631\u0648\u0639 ($${proposal.bidAmount}) \u0641\u064A \u062D\u0633\u0627\u0628 \u0627\u0644\u0636\u0645\u0627\u0646 \u0628\u0623\u0645\u0627\u0646 \u0639\u0628\u0631 ${gatewayProvider}. \u0628\u0625\u0645\u0643\u0627\u0646\u0643 \u0627\u0644\u0628\u062F\u0621 \u0627\u0644\u0622\u0646!`,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    });
  });
  res.json({ success: true, demoMode: true, message: "Proposal accepted in demo mode. No payment was collected and no escrow was funded." });
});

apiRouter.post("/projects/:id/release-milestone", (req, res) => {
  const user = requireRole(req, res, ["client", "admin"]); if (!user) return;
  const { id: projectId } = req.params;
  const db = dbManager.getSnapshot();
  const project = db.projects.find((p) => p.id === projectId);
  if (!project) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  if (user.role !== "admin" && project.clientId !== user.id) return res.status(403).json({ error: "Only the project owner can complete this project." });
  if (project.status === "completed") {
    res.status(400).json({ error: "Project already completed" });
    return;
  }
  const commission = project.platformCommission;
  const freelancerPayout = 0; // Demo mode: never create real-money credits.
  if (project.status !== "in-progress") return res.status(409).json({ error: "Project is not in progress." });
  const refNum = "REL-" + Math.floor(1e6 + Math.random() * 9e6);
  dbManager.mutate((data) => {
    const p = data.projects.find((proj) => proj.id === projectId);
    if (p) p.status = "completed";
    if (project.selectedFreelancerId) {
      const flUser = data.users.find((u) => u.id === project.selectedFreelancerId);
      if (flUser) flUser.balance += freelancerPayout;
      const fl = data.freelancers.find((f) => f.userId === project.selectedFreelancerId);
      if (fl) fl.completedProjects += 1;
    }
    const adminUser = data.users.find((u) => u.role === "admin");
    if (adminUser) adminUser.balance += commission;
    data.transactions.unshift({
      id: "tx-" + crypto2.randomUUID().slice(0, 8),
      projectId: project.id,
      projectTitle: project.title,
      userId: project.selectedFreelancerId || "freelancer",
      userName: project.selectedFreelancerName || "Freelancer",
      userRole: "freelancer",
      type: "milestone_release",
      amount: freelancerPayout,
      currency: "USD",
      status: "demo_only",
      gatewayProvider: "demo_simulation",
      countryCode: "EG",
      referenceNumber: refNum,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    });
    data.transactions.unshift({
      id: "tx-" + crypto2.randomUUID().slice(0, 8),
      projectId: project.id,
      projectTitle: project.title,
      userId: adminUser?.id || "admin",
      userName: adminUser?.name || "Admin",
      userRole: "admin",
      type: "platform_commission",
      amount: commission,
      currency: "USD",
      status: "demo_only",
      gatewayProvider: "demo_simulation",
      countryCode: "EG",
      referenceNumber: "COMM-" + refNum,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    });
  });
  res.json({ success: true, demoMode: true, message: "Project marked complete in demo mode. No money was transferred." });
});

apiRouter.get("/projects/:id/messages", (req, res) => {
  const user = requireAuth(req, res); if (!user) return;
  const { id: projectId } = req.params;
  const db = dbManager.getSnapshot(); const project = db.projects.find((p) => p.id === projectId);
  if (!project) return res.status(404).json({ error: "Project not found" });
  if (user.role !== "admin" && project.clientId !== user.id && project.selectedFreelancerId !== user.id) return res.status(403).json({ error: "You cannot view this conversation." });
  const msgs = db.messages.filter((m) => m.projectId === projectId);
  res.json({ messages: msgs });
});

apiRouter.post("/projects/:id/messages", (req, res) => {
  const user = requireAuth(req, res); if (!user) return;
  const { id: projectId } = req.params;
  const { content } = req.body;
  if (!content || !content.trim()) {
    res.status(400).json({ error: "Message content cannot be empty" });
    return;
  }
  const db = dbManager.getSnapshot();
  const project = db.projects.find((p) => p.id === projectId);
  if (!project) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  if (user.role !== "admin" && project.clientId !== user.id && project.selectedFreelancerId !== user.id) return res.status(403).json({ error: "You cannot message participants of this project." });
  const senderId = user.id;
  const senderName = user.name;
  const senderRole = user.role;
  const recipientId = senderId === project.clientId ? project.selectedFreelancerId || "freelancer" : project.clientId;
  const newMsg = {
    id: "msg-" + crypto2.randomUUID().slice(0, 8),
    projectId,
    senderId,
    senderName,
    senderRole,
    recipientId,
    content: content.trim(),
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  dbManager.mutate((data) => {
    data.messages.push(newMsg);
  });
  res.status(201).json({ message: newMsg });
});

// Freelancer-owned portfolio projects (separate from client job requests).
apiRouter.get("/freelancer/portfolio", (req, res) => {
  const user = requireRole(req, res, ["freelancer"]); if (!user) return;
  const db = dbManager.getSnapshot();
  const projects = (db.freelancerPortfolioProjects || []).filter((p) => p.freelancerUserId === user.id);
  res.json({ projects });
});

apiRouter.get("/freelancers/:id/portfolio", (req, res) => {
  const db = dbManager.getSnapshot();
  const profile = (db.freelancers || []).find((f) => (f.id === req.params.id || f.userId === req.params.id) && f.profileComplete === true);
  if (!profile) return res.status(404).json({ error: "Freelancer not found" });
  const projects = (db.freelancerPortfolioProjects || []).filter((p) => p.freelancerUserId === profile.userId);
  res.json({ projects });
});

apiRouter.post("/freelancer/portfolio", (req, res) => {
  const user = requireRole(req, res, ["freelancer"]); if (!user) return;
  const { title, category, description, link = "" } = req.body || {};
  if (!String(title || "").trim() || String(title).trim().length > 160 || !String(category || "").trim() || String(category).trim().length > 100 || !String(description || "").trim() || String(description).trim().length > 3000) return res.status(400).json({ error: "اكتب اسم المشروع ومجاله ووصفه بشكل صحيح." });
  const cleanLink = String(link || "").trim();
  if (cleanLink && (!/^https?:\/\/\S+$/i.test(cleanLink) || cleanLink.length > 500)) return res.status(400).json({ error: "رابط المشروع يجب أن يبدأ بـ http:// أو https://." });
  const project = { id: "port-" + crypto2.randomUUID().slice(0, 8), freelancerUserId: user.id, freelancerName: user.name, title: String(title).trim(), category: String(category).trim(), description: String(description).trim(), link: cleanLink, createdAt: new Date().toISOString() };
  dbManager.mutate((data) => { data.freelancerPortfolioProjects ||= []; data.freelancerPortfolioProjects.unshift(project); });
  res.status(201).json({ project });
});

apiRouter.delete("/freelancer/portfolio/:id", (req, res) => {
  const user = requireRole(req, res, ["freelancer"]); if (!user) return;
  const current = dbManager.getSnapshot().freelancerPortfolioProjects || [];
  const project = current.find((p) => p.id === req.params.id);
  if (!project) return res.status(404).json({ error: "المشروع غير موجود." });
  if (project.freelancerUserId !== user.id) return res.status(403).json({ error: "لا يمكنك حذف مشروع لا يخصك." });
  dbManager.mutate((data) => { data.freelancerPortfolioProjects = (data.freelancerPortfolioProjects || []).filter((p) => p.id !== req.params.id); });
  res.json({ success: true });
});

// Client-to-freelancer offers and private direct messages.
apiRouter.get("/offers", (req, res) => {
  const user = requireAuth(req, res); if (!user) return;
  const db = dbManager.getSnapshot();
  const offers = (db.offers || []).filter((o) => user.role === "admin" || o.clientId === user.id || o.freelancerUserId === user.id);
  res.json({ offers });
});

apiRouter.post("/offers", (req, res) => {
  const user = requireRole(req, res, ["client"]); if (!user) return;
  const { freelancerUserId, title, details, budget = 0 } = req.body || {};
  const db = dbManager.getSnapshot();
  const freelancer = db.freelancers.find((f) => f.userId === String(freelancerUserId || "") && f.profileComplete === true);
  if (!freelancer) return res.status(404).json({ error: "الفريلانسر غير موجود أو لم يكمل ملفه بعد." });
  if (!String(title || "").trim() || String(title).trim().length > 160 || !String(details || "").trim() || String(details).trim().length > 5000) return res.status(400).json({ error: "اكتب عنوان العرض وتفاصيله بشكل صحيح." });
  if (!Number.isFinite(Number(budget)) || Number(budget) < 0) return res.status(400).json({ error: "الميزانية غير صحيحة." });
  const offer = {
    id: "off-" + crypto2.randomUUID().slice(0, 8), clientId: user.id, clientName: user.name,
    freelancerUserId: freelancer.userId, freelancerName: freelancer.name,
    title: String(title).trim(), details: String(details).trim(), budget: Number(budget),
    status: "new", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
  };
  dbManager.mutate((data) => { data.offers ||= []; data.offers.unshift(offer); });
  res.status(201).json({ offer });
});

apiRouter.post("/offers/:id/submit-offer", (req, res) => {
  const user = requireRole(req, res, ["freelancer"]); if (!user) return;
  const { amount, deliveryDays, message } = req.body || {};
  if (!Number.isFinite(Number(amount)) || Number(amount) <= 0 || !Number.isInteger(Number(deliveryDays)) || Number(deliveryDays) < 1 || Number(deliveryDays) > 365 || !String(message || "").trim() || String(message).trim().length > 3000) return res.status(400).json({ error: "اكتب السعر ومدة التنفيذ ورسالة العرض بشكل صحيح." });
  const existing = (dbManager.getSnapshot().offers || []).find((o) => o.id === req.params.id);
  if (!existing) return res.status(404).json({ error: "الطلب غير موجود." });
  if (existing.freelancerUserId !== user.id) return res.status(403).json({ error: "هذا الطلب ليس موجّهًا إليك." });
  if (existing.status !== "new") return res.status(409).json({ error: "تم تقديم عرض على هذا الطلب بالفعل أو تغيرت حالته." });
  let updated;
  dbManager.mutate((data) => {
    const target = data.offers.find((o) => o.id === req.params.id);
    target.freelancerOfferAmount = Number(amount);
    target.freelancerDeliveryDays = Number(deliveryDays);
    target.freelancerOfferMessage = String(message).trim();
    target.status = "offered";
    target.updatedAt = new Date().toISOString();
    updated = { ...target };
  });
  res.status(200).json({ offer: updated });
});

apiRouter.patch("/offers/:id", (req, res) => {
  const user = requireAuth(req, res); if (!user) return;
  const { status } = req.body || {};
  if (!['accepted', 'declined', 'in_progress', 'completed'].includes(status)) return res.status(400).json({ error: "حالة العرض غير صحيحة." });
  const offer = (dbManager.getSnapshot().offers || []).find((o) => o.id === req.params.id);
  if (!offer) return res.status(404).json({ error: "العرض غير موجود." });
  if (user.role === 'freelancer') {
    return res.status(403).json({ error: "الفريلانسر يرسل عرضه من نموذج تقديم العرض، والعميل هو من يقرر قبوله أو رفضه." });
  } else if (user.role === 'client') {
    const allowedTransition = offer.clientId === user.id && (
      (['accepted', 'declined'].includes(status) && offer.status === 'offered') ||
      (status === 'in_progress' && offer.status === 'accepted') ||
      (status === 'completed' && offer.status === 'in_progress')
    );
    if (!allowedTransition) return res.status(403).json({ error: "لا يمكنك تغيير حالة هذا الطلب في المرحلة الحالية." });
  } else if (user.role !== 'admin') return res.status(403).json({ error: "ليس لديك صلاحية." });
  let updated;
  dbManager.mutate((data) => { const target = data.offers.find((o) => o.id === req.params.id); target.status = status; target.updatedAt = new Date().toISOString(); updated = { ...target }; });
  res.json({ offer: updated });
});

apiRouter.get("/messages", (req, res) => {
  const user = requireAuth(req, res); if (!user) return;
  const otherId = String(req.query.with || "");
  if (!otherId || otherId === user.id) return res.status(400).json({ error: "حدد الطرف الآخر في المحادثة." });
  const db = dbManager.getSnapshot();
  const other = db.users.find((u) => u.id === otherId);
  if (!other || !['client', 'freelancer'].includes(user.role) || !['client', 'freelancer'].includes(other.role) || other.role === user.role) return res.status(404).json({ error: "المستخدم غير موجود أو لا يمكن مراسلته." });
  const allowed = (db.offers || []).some((o) => (o.clientId === user.id && o.freelancerUserId === otherId) || (o.clientId === otherId && o.freelancerUserId === user.id))
    || (user.role === 'client' && db.freelancers.some((f) => f.userId === otherId && f.profileComplete === true))
    || db.projects.some((p) => (p.clientId === user.id && p.selectedFreelancerId === otherId) || (p.clientId === otherId && (p.selectedFreelancerId === user.id || user.role === 'freelancer' && p.status === 'open')));
  const hasConversation = (db.messages || []).some((m) => (m.fromId === user.id && m.toId === otherId) || (m.fromId === otherId && m.toId === user.id));
  if (!allowed && !hasConversation) return res.status(403).json({ error: "ابدأ التواصل من ملف فريلانسر أو مشروع متاح." });
  const messages = (db.messages || []).filter((m) => (m.fromId === user.id && m.toId === otherId) || (m.fromId === otherId && m.toId === user.id)).sort((a,b)=>new Date(a.createdAt)-new Date(b.createdAt));
  res.json({ messages });
});

apiRouter.get("/conversations", (req, res) => {
  const user = requireRole(req, res, ["client", "freelancer"]); if (!user) return;
  const db = dbManager.getSnapshot();
  const contacts = new Map();
  for (const offer of db.offers || []) {
    if (offer.clientId === user.id) contacts.set(offer.freelancerUserId, { id: offer.freelancerUserId, name: offer.freelancerName });
    if (offer.freelancerUserId === user.id) contacts.set(offer.clientId, { id: offer.clientId, name: offer.clientName });
  }
  for (const project of db.projects || []) {
    if (project.clientId === user.id && project.selectedFreelancerId) {
      const f = db.users.find((u) => u.id === project.selectedFreelancerId);
      if (f) contacts.set(f.id, { id: f.id, name: f.name });
    }
    if (project.clientId !== user.id && user.role === "freelancer" && (project.status === "open" || project.selectedFreelancerId === user.id)) {
      const c = db.users.find((u) => u.id === project.clientId);
      if (c) contacts.set(c.id, { id: c.id, name: c.name });
    }
  }
  for (const message of db.messages || []) {
    if (message.fromId === user.id) contacts.set(message.toId, { id: message.toId, name: message.toName || "مستخدم" });
    if (message.toId === user.id) contacts.set(message.fromId, { id: message.fromId, name: message.fromName || "مستخدم" });
  }
  res.json({ contacts: [...contacts.values()] });
});

apiRouter.post("/messages", (req, res) => {
  const user = requireRole(req, res, ["client", "freelancer"]); if (!user) return;
  const { toId, message } = req.body || {};
  const content = String(message || "").trim();
  if (!toId || toId === user.id || !content || content.length > 3000) return res.status(400).json({ error: "اكتب رسالة من 1 إلى 3000 حرف وحدد المستلم." });
  const db = dbManager.getSnapshot();
  const recipient = db.users.find((u) => u.id === String(toId));
  if (!recipient || !['client', 'freelancer'].includes(recipient.role) || recipient.role === user.role) return res.status(404).json({ error: "المستلم غير موجود." });
  const freelancerUserId = user.role === 'freelancer' ? user.id : recipient.id;
  const freelancerProfile = db.freelancers.find((f) => f.userId === freelancerUserId && f.profileComplete === true);
  const hasOffer = (db.offers || []).some((o) => (o.clientId === user.id && o.freelancerUserId === recipient.id) || (o.clientId === recipient.id && o.freelancerUserId === user.id));
  const hasProject = db.projects.some((p) => (p.clientId === user.id && (p.selectedFreelancerId === recipient.id || (user.role === 'client' && freelancerProfile))) || (p.clientId === recipient.id && (p.selectedFreelancerId === user.id || (user.role === 'freelancer' && p.status === 'open'))));
  const hasPreviousMessage = (db.messages || []).some((m) => (m.fromId === user.id && m.toId === recipient.id) || (m.fromId === recipient.id && m.toId === user.id));
  if (!(user.role === 'client' && freelancerProfile) && !hasOffer && !hasProject && !hasPreviousMessage) return res.status(403).json({ error: "يمكنك بدء المحادثة من ملف فريلانسر أو مشروع متاح فقط." });
  const newMessage = { id: "msg-" + crypto2.randomUUID().slice(0, 8), fromId: user.id, fromName: user.name, fromRole: user.role, toId: recipient.id, toName: recipient.name, message: content, createdAt: new Date().toISOString() };
  dbManager.mutate((data) => { data.messages ||= []; data.messages.push(newMessage); });
  res.status(201).json({ message: newMessage });
});


apiRouter.post("/freelancer/avatar", (req, res) => {
  const user = requireRole(req, res, ["freelancer"]);
  if (!user) return;
  const avatar = req.body?.avatar;
  if (typeof avatar !== "string" || avatar.length > 700000) {
    return res.status(400).json({ error: "حجم الصورة كبير جدًا أو صيغة الملف غير صالحة." });
  }
  const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(avatar);
  if (!match) return res.status(400).json({ error: "اختار صورة JPG أو PNG أو WebP صالحة." });
  const image = Buffer.from(match[2], "base64");
  if (!image.length || image.length > 512 * 1024) return res.status(400).json({ error: "حجم الصورة بعد الضغط يجب ألا يتجاوز 512 كيلوبايت." });
  const mime = match[1];
  const validSignature = mime === "jpeg"
    ? image.length >= 3 && image[0] === 0xff && image[1] === 0xd8 && image[2] === 0xff
    : mime === "png"
      ? image.length >= 8 && image.subarray(0, 8).equals(Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]))
      : image.length >= 12 && image.toString("ascii", 0, 4) === "RIFF" && image.toString("ascii", 8, 12) === "WEBP";
  if (!validSignature) return res.status(400).json({ error: "ملف الصورة لا يطابق صيغة الصورة المختارة." });
  dbManager.mutate((data) => {
    const profile = data.freelancers.find((entry) => entry.userId === user.id);
    if (profile) {
      profile.avatar = avatar;
      profile.avatarUpdatedAt = new Date().toISOString();
    }
    const dbUser = data.users.find((entry) => entry.id === user.id);
    if (dbUser) dbUser.avatar = avatar;
  });
  return res.json({ success: true, avatar });
});

apiRouter.get("/freelancer/profile", (req, res) => {
  const user = getAuthUser(req);
  if (!user) return res.status(401).json({ error: "سجل الدخول أولاً." });
  if (user.role !== "freelancer") return res.status(403).json({ error: "هذه الصفحة مخصصة للفريلانسر." });
  const profile = dbManager.getSnapshot().freelancers.find((f) => f.userId === user.id);
  return res.json({ profile: profile || null, onboardingCompleted: Boolean(profile?.profileComplete) });
});

apiRouter.post("/freelancer/profile", (req, res) => {
  const user = getAuthUser(req);
  if (!user) return res.status(401).json({ error: "انتهت جلسة الدخول. سجّل الدخول مرة أخرى." });
  if (user.role !== "freelancer") return res.status(403).json({ error: "هذه الصفحة مخصصة للفريلانسر." });

  const body = req.body || {};
  const required = ["name", "title", "skills", "experience", "rate", "availability", "bio", "category", "tools", "workSamples", "workType", "languages", "responseTime"];
  const missing = required.filter((key) => body[key] === undefined || body[key] === null || String(body[key]).trim() === "");
  if (missing.length) return res.status(400).json({ error: "من فضلك أكمل كل الحقول المطلوبة قبل الحفظ." });
  if (!Number.isFinite(Number(body.rate)) || Number(body.rate) < 0) {
    return res.status(400).json({ error: "اكتب سعرًا صحيحًا أكبر من أو يساوي صفر." });
  }

  const list = (value) => Array.isArray(value) ? value.map((v) => String(v).trim()).filter(Boolean) : String(value || "").split(",").map((v) => v.trim()).filter(Boolean);
  const skills = list(body.skills);
  const tools = list(body.tools);
  const languages = list(body.languages);
  if (body.communicationPreference && (!Array.isArray(body.services) || body.services.length === 0)) {
    return res.status(400).json({ error: "اختار خدمة واحدة على الأقل." });
  }
  const portfolio = String(body.portfolio || "").trim();
  if (portfolio && !/^https?:\/\/\S+/i.test(portfolio)) {
    return res.status(400).json({ error: "رابط معرض الأعمال يجب أن يبدأ بـ https:// أو http://." });
  }

  let savedProfile;
  dbManager.mutate((data) => {
    let profile = data.freelancers.find((f) => f.userId === user.id);
    if (!profile) {
      profile = { id: "fl-" + crypto2.randomUUID().slice(0, 8), userId: user.id, country: user.country || "EG", rating: 0, reviewCount: 0, completedProjects: 0 };
      data.freelancers.push(profile);
    }
    Object.assign(profile, {
      name: String(body.name).trim(),
      avatar: profile.avatar || String(body.name).trim().split(/\s+/).map((n) => n[0]).join("").slice(0, 2).toUpperCase(),
      titleAr: String(body.title).trim(),
      titleEn: String(body.title).trim(),
      skills,
      experienceAr: String(body.experience).trim(),
      experienceEn: String(body.experience).trim(),
      hourlyRate: Number(body.rate),
      availability: String(body.availability).trim(),
      bioAr: String(body.bio).trim(),
      bioEn: String(body.bio).trim(),
      portfolio,
      category: String(body.category).trim(),
      services: body.services === undefined ? (profile.services || []) : list(body.services),
      englishLevel: String(body.englishLevel || "").trim(),
      weeklyHours: String(body.weeklyHours || "").trim(),
      communicationPreference: String(body.communicationPreference || profile.communicationPreference || "").trim(),
      tools,
      education: String(body.education || "").trim(),
      workSamples: String(body.workSamples).trim(),
      workType: String(body.workType).trim(),
      languages,
      responseTimeAr: String(body.responseTime).trim(),
      responseTimeEn: String(body.responseTime).trim(),
      profileComplete: true,
      profileUpdatedAt: new Date().toISOString()
    });
    const dbUser = data.users.find((u) => u.id === user.id);
    if (dbUser) {
      dbUser.name = String(body.name).trim();
      dbUser.avatar = profile.avatar;
      dbUser.onboardingCompleted = true;
    }
    savedProfile = { ...profile };
  });
  return res.json({ success: true, profile: savedProfile, user: { id: user.id, name: savedProfile.name, email: user.email, role: user.role, avatar: savedProfile.avatar, country: user.country, onboardingCompleted: true } });
});

apiRouter.get("/freelancers", (req, res) => {
  const { query, skill, country } = req.query;
  const db = dbManager.getSnapshot();
  let results = (db.freelancers || []).filter((f) => f.profileComplete === true).map((f) => ({
    ...f, title: f.titleAr || f.titleEn || f.category || "", experience: f.experienceAr || f.experienceEn || "",
    rate: Number(f.hourlyRate ?? f.rate ?? 0), bio: f.bioAr || f.bioEn || "",
    skills: Array.isArray(f.skills) ? f.skills.join(", ") : String(f.skills || ""),
    tools: Array.isArray(f.tools) ? f.tools.join(", ") : String(f.tools || ""),
    languages: Array.isArray(f.languages) ? f.languages.join(", ") : String(f.languages || ""),
    responseTime: f.responseTimeAr || f.responseTimeEn || ""
  }));
  if (query) {
    const q = String(query).toLowerCase();
    results = results.filter(
      (f) => String(f.name || "").toLowerCase().includes(q) || String(f.title || "").toLowerCase().includes(q) || String(f.titleAr || "").toLowerCase().includes(q) || String(f.titleEn || "").toLowerCase().includes(q) || String(f.skills || "").toLowerCase().includes(q)
    );
  }
  if (skill && skill !== "all") {
    results = results.filter((f) => String(f.skills || "").toLowerCase().includes(String(skill).toLowerCase()));
  }
  if (country && country !== "all") {
    results = results.filter((f) => f.country === country);
  }
  res.json({ freelancers: results });
});

apiRouter.get("/freelancers/:id", (req, res) => {
  const { id } = req.params;
  const db = dbManager.getSnapshot();
  const rawFl = db.freelancers.find((f) => (f.id === id || f.userId === id) && f.profileComplete === true);
  const fl = rawFl ? { ...rawFl, title: rawFl.titleAr || rawFl.titleEn || rawFl.category || "", experience: rawFl.experienceAr || rawFl.experienceEn || "", rate: Number(rawFl.hourlyRate ?? rawFl.rate ?? 0), bio: rawFl.bioAr || rawFl.bioEn || "", skills: Array.isArray(rawFl.skills) ? rawFl.skills.join(", ") : String(rawFl.skills || ""), tools: Array.isArray(rawFl.tools) ? rawFl.tools.join(", ") : String(rawFl.tools || ""), languages: Array.isArray(rawFl.languages) ? rawFl.languages.join(", ") : String(rawFl.languages || ""), responseTime: rawFl.responseTimeAr || rawFl.responseTimeEn || "" } : null;
  if (!fl) {
    res.status(404).json({ error: "Freelancer not found" });
    return;
  }
  const reviews = db.reviews.filter((r) => r.targetUserId === fl.userId);
  res.json({ freelancer: fl, reviews });
});

apiRouter.post("/reviews", (req, res) => {
  const user = requireRole(req, res, ["client"]); if (!user) return;
  const { projectId, targetUserId, rating, comment } = req.body;
  if (!projectId || !targetUserId || !rating || !comment) {
    res.status(400).json({ error: "Project, target user, rating, and comment are required" });
    return;
  }
  const db = dbManager.getSnapshot();
  const project = db.projects.find((p) => p.id === projectId);
  if (!project || project.clientId !== user.id || project.selectedFreelancerId !== targetUserId || project.status !== "completed") return res.status(403).json({ error: "Reviews are only allowed for the freelancer on your completed project." });
  if (!Number.isInteger(Number(rating)) || Number(rating) < 1 || Number(rating) > 5 || String(comment).length > 3000) return res.status(400).json({ error: "Rating must be between 1 and 5 and comment must be under 3000 characters." });
  if (db.reviews.some((r) => r.projectId === projectId && r.authorId === user.id)) return res.status(409).json({ error: "You have already reviewed this project." });
  const newReview = {
    id: "rev-" + crypto2.randomUUID().slice(0, 8),
    projectId,
    targetUserId,
    authorId: user.id,
    authorName: user.name,
    rating: Number(rating),
    comment: comment.trim(),
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  dbManager.mutate((data) => {
    data.reviews.push(newReview);
    const fl = data.freelancers.find((f) => f.userId === targetUserId);
    if (fl) {
      const userReviews = data.reviews.filter((r) => r.targetUserId === targetUserId);
      const total = userReviews.reduce((sum, r) => sum + r.rating, 0);
      fl.rating = Number((total / userReviews.length).toFixed(1));
      fl.reviewCount = userReviews.length;
    }
  });
  res.status(201).json({ review: newReview });
});

apiRouter.get("/transactions", (req, res) => {
  const user = requireRole(req, res, ["admin"]); if (!user) return;
  const db = dbManager.getSnapshot();
  res.json({ transactions: db.transactions });
});

apiRouter.get("/payments/config", (req, res) => {
  const db = dbManager.getSnapshot();
  res.json({ config: db.paymentConfig });
});

apiRouter.put("/payments/config", (req, res) => {
  const user = requireRole(req, res, ["admin"]); if (!user) return;
  const { operatingCountry, platformCommissionPercent, currency } = req.body;
  if (platformCommissionPercent !== undefined && (!Number.isFinite(Number(platformCommissionPercent)) || Number(platformCommissionPercent) < 0 || Number(platformCommissionPercent) > 50)) return res.status(400).json({ error: "Commission must be between 0 and 50 percent." });
  dbManager.mutate((data) => {
    if (operatingCountry) data.paymentConfig.operatingCountry = operatingCountry;
    if (platformCommissionPercent) data.paymentConfig.platformCommissionPercent = Number(platformCommissionPercent);
    if (currency) data.paymentConfig.currency = currency;
  });
  const db = dbManager.getSnapshot();
  res.json({ success: true, config: db.paymentConfig });
});

// server start
var __filename = fileURLToPath(import.meta.url);
var __dirname = path2.dirname(__filename);
async function startServer() {
  await dbManager.initialize();
  const app = express();
  const port = Number(process.env.PORT) || 4173;
  const isProd = process.env.NODE_ENV === "production";
  app.use(express.json({ limit: "1mb" }));
  app.use("/api", apiRouter);
  
  if (!isProd && process.env.NODE_ENV !== "test") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else if (isProd) {
    // Serve the built multi-page app. Missing routes stay 404 instead of
    // sending visitors back to the sign-in page.
    app.use(express.static(path2.resolve(__dirname, "dist")));
  }
  
  const server = app.listen(port, "0.0.0.0", () => {
    console.log(`Freelancer Finder full-stack server running on http://0.0.0.0:${port}`);
  });
  const shutdown = (signal) => {
    console.log(`Received ${signal}; closing server and flushing persistent data.`);
    server.close(async () => {
      try {
        await dbManager.flush();
        process.exit(0);
      } catch (error) {
        console.error("Final database flush failed:", error.message);
        process.exit(1);
      }
    });
  };
  process.once("SIGTERM", () => shutdown("SIGTERM"));
  process.once("SIGINT", () => shutdown("SIGINT"));
}
startServer();