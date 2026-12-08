import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import {
  DEFAULT_OPPORTUNITIES,
  DEFAULT_RECRUITMENT_STAGES,
  DEFAULT_SYSTEM_SETTINGS,
  DRIVE_ROOT_FOLDER_NAME,
  DRIVE_ROOT_SUBFOLDERS,
  DRIVE_APPLICANT_SUBFOLDERS,
} from './src/data/defaults.ts';
import type {
  ActivityLog,
  AdminNote,
  AdministratorAccount,
  AgreementRecord,
  ApplicantProfile,
  ApplicantStageProgress,
  ApplicationSubmission,
  DocumentRecord,
  DriveFileRecord,
  NotificationItem,
  Opportunity,
  PaymentRecord,
  RecruitmentStage,
  ReminderItem,
  SystemSettings,
  UserRole,
} from './src/types.ts';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.cwd(), 'data');
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
const DB_FILE = path.join(DATA_DIR, 'portal-db.json');
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

let firebaseWebApiKey = '';
try {
  const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    firebaseWebApiKey = cfg.apiKey || '';
  }
} catch {
  firebaseWebApiKey = '';
}

interface StoredCredential {
  id: string;
  email: string;
  passwordHash: string;
  salt: string;
  mustChangePassword: boolean;
}

interface LoginAttemptState {
  count: number;
  lockedUntil: number;
}

interface PortalDatabase {
  adminCredential: StoredCredential | null;
  applicantCredentials: Record<string, StoredCredential>;
  loginAttempts: Record<string, LoginAttemptState>;
  administrators: AdministratorAccount[];
  opportunities: Opportunity[];
  recruitmentStages: RecruitmentStage[];
  systemSettings: SystemSettings;
  applications: ApplicationSubmission[];
  applicants: ApplicantProfile[];
  applicantStageProgress: ApplicantStageProgress[];
  documents: DocumentRecord[];
  payments: PaymentRecord[];
  agreements: AgreementRecord[];
  notifications: NotificationItem[];
  activityLogs: ActivityLog[];
  adminNotes: AdminNote[];
  reminders: ReminderItem[];
  driveFiles: DriveFileRecord[];
}

interface SessionPayload {
  sub: string;
  role: UserRole;
  email: string;
  fullName: string;
  applicantId?: string;
  exp: number;
}

interface AuthedRequest extends Request {
  session?: SessionPayload;
}

function hashPassword(password: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}

function verifyPassword(password: string, storedHash: string, salt: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(storedHash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function signToken(payload: SessionPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): SessionPayload | null {
  try {
    const [encoded, sig] = token.split('.');
    if (!encoded || !sig) return null;
    const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!decoded.exp || decoded.exp < Date.now()) return null;
    return decoded;
  } catch {
    return null;
  }
}

function createInitialDb(): PortalDatabase {
  return {
    adminCredential: null,
    applicantCredentials: {},
    loginAttempts: {},
    administrators: [
      {
        uid: 'ADMIN',
        adminCode: 'ADMIN',
        fullName: 'Smart Teach Principal Administrator',
        email: 'smartteachconsultancy@gmail.com',
        role: 'SUPER_ADMIN',
        permissions: ['ALL'],
        active: true,
        mustChangePassword: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ],
    opportunities: DEFAULT_OPPORTUNITIES,
    recruitmentStages: DEFAULT_RECRUITMENT_STAGES,
    systemSettings: DEFAULT_SYSTEM_SETTINGS,
    applications: [],
    applicants: [],
    applicantStageProgress: [],
    documents: [],
    payments: [],
    agreements: [],
    notifications: [],
    activityLogs: [],
    adminNotes: [],
    reminders: [],
    driveFiles: [],
  };
}

function loadDb(): PortalDatabase {
  try {
    if (!fs.existsSync(DB_FILE)) {
      const init = createInitialDb();
      fs.writeFileSync(DB_FILE, JSON.stringify(init, null, 2));
      return init;
    }
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PortalDatabase>;
    const defaults = createInitialDb();
    return {
      ...defaults,
      ...parsed,
      opportunities: parsed.opportunities?.length ? parsed.opportunities : defaults.opportunities,
      recruitmentStages: parsed.recruitmentStages?.length
        ? parsed.recruitmentStages
        : defaults.recruitmentStages,
      systemSettings: parsed.systemSettings || defaults.systemSettings,
    };
  } catch {
    return createInitialDb();
  }
}

function saveDb(db: PortalDatabase): void {
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2));
  fs.renameSync(tmpFile, DB_FILE);
}

function generateUniqueApplicantId(db: PortalDatabase): string {
  const prefix = (db.systemSettings?.applicantIdPrefix || 'STC').replace(/[^A-Z0-9]/gi, '').toUpperCase() || 'STC';
  const existingIds = new Set<string>([
    ...db.applications.map((a) => a.applicantId),
    ...db.applicants.map((a) => a.applicantId),
  ]);
  let num = 1;
  while (num < 999999) {
    const candidate = `${prefix}-${String(num).padStart(4, '0')}`;
    if (!existingIds.has(candidate)) return candidate;
    num += 1;
  }
  return `${prefix}-${Date.now()}`;
}

function sanitizeSafeSegment(val: string): string {
  return val.replace(/[^a-zA-Z0-9_\-]/g, '_').replace(/_+/g, '_').slice(0, 80);
}

function sanitizeFileName(name: string): string {
  return path.basename(name).replace(/[^a-zA-Z0-9._\-]/g, '_').slice(0, 140);
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const session = verifyToken(token);
  if (!session) {
    res.status(401).json({ error: 'Invalid or expired session' });
    return;
  }
  req.session = session;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.session || req.session.role !== 'ADMIN') {
    res.status(403).json({ error: 'Administrator privileges required' });
    return;
  }
  next();
}

function createInitialProgressForApplicant(
  applicant: ApplicantProfile,
  stages: RecruitmentStage[],
  updatedBy: string
): ApplicantStageProgress[] {
  const sorted = [...stages].filter((s) => s.isActive).sort((a, b) => a.stepNumber - b.stepNumber);
  return sorted.map((stage, idx) => ({
    id: `${applicant.applicantId}_stage_${String(stage.stepNumber).padStart(2, '0')}`,
    applicantId: applicant.applicantId,
    applicantEmail: applicant.email.toLowerCase(),
    stageId: stage.id,
    stepNumber: stage.stepNumber,
    stageTitle: stage.title,
    status: idx === 0 ? (stage.requiresUpload ? 'Upload Required' : 'Action Required') : 'Locked',
    subStatus: stage.stepNumber === 4 ? 'Waiting for Referral' : undefined,
    updatedBy,
    updatedAt: new Date().toISOString(),
  }));
}

function calculateProgressPercent(progressList: ApplicantStageProgress[]): { percent: number; currentStage: number } {
  if (!progressList.length) return { percent: 0, currentStage: 1 };
  const sorted = [...progressList].sort((a, b) => a.stepNumber - b.stepNumber);
  const completedCount = sorted.filter((p) => p.status === 'Completed' || p.status === 'Approved').length;
  const activeStage = sorted.find((p) => p.status !== 'Completed' && p.status !== 'Approved' && p.status !== 'Locked')
    || sorted.find((p) => p.status !== 'Completed' && p.status !== 'Approved')
    || sorted[sorted.length - 1];
  return {
    percent: Math.round((completedCount / sorted.length) * 100),
    currentStage: activeStage?.stepNumber || 1,
  };
}

// --- Google Drive API Helpers ---
async function driveRequest(accessToken: string, url: string, options: RequestInit = {}) {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    ...(options.headers as Record<string, string> | undefined),
  };
  const resp = await fetch(url, { ...options, headers });
  if (!resp.ok) {
    const errText = await resp.text();
    const err = new Error(`Google Drive API error (${resp.status}): ${errText}`);
    (err as Error & { statusCode?: number }).statusCode = resp.status;
    throw err;
  }
  return resp.json();
}

async function findOrCreateDriveFolder(
  accessToken: string,
  name: string,
  parentId?: string
): Promise<{ id: string; name: string; webViewLink: string }> {
  const escapedName = name.replace(/'/g, "\\'");
  const parentClause = parentId ? ` and '${parentId}' in parents` : ` and 'root' in parents`;
  const q = encodeURIComponent(
    `name = '${escapedName}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false${parentClause}`
  );
  const searchRes = (await driveRequest(
    accessToken,
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,webViewLink)&spaces=drive`
  )) as { files?: Array<{ id: string; name: string; webViewLink: string }> };

  if (searchRes.files && searchRes.files.length > 0) {
    return searchRes.files[0];
  }

  const metadata: Record<string, unknown> = {
    name,
    mimeType: 'application/vnd.google-apps.folder',
  };
  if (parentId) metadata.parents = [parentId];

  const created = (await driveRequest(
    accessToken,
    'https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(metadata),
    }
  )) as { id: string; name: string; webViewLink: string };
  return created;
}

async function ensureRootDriveStructure(accessToken: string, db: PortalDatabase) {
  const root = await findOrCreateDriveFolder(accessToken, DRIVE_ROOT_FOLDER_NAME);
  const folderMap: Record<string, string> = { ...(db.systemSettings.driveFolderMap || {}) };
  for (const sub of DRIVE_ROOT_SUBFOLDERS) {
    const created = await findOrCreateDriveFolder(accessToken, sub, root.id);
    folderMap[sub] = created.id;
  }
  db.systemSettings.driveRootFolderId = root.id;
  db.systemSettings.driveFolderMap = folderMap;
  db.systemSettings.updatedAt = new Date().toISOString();
  saveDb(db);
  return { rootFolderId: root.id, folderMap };
}

async function ensureApplicantDriveFolders(
  accessToken: string,
  applicant: ApplicantProfile,
  db: PortalDatabase
) {
  const { folderMap } = await ensureRootDriveStructure(accessToken, db);
  const parentApplicantsId = folderMap['01_APPLICANTS'];
  const folderName = `${applicant.applicantId}_${sanitizeSafeSegment(applicant.fullName)}`;
  const appFolder = await findOrCreateDriveFolder(accessToken, folderName, parentApplicantsId);
  const subfolders: Record<string, string> = { ...(applicant.driveSubfolders || {}) };
  for (const sub of DRIVE_APPLICANT_SUBFOLDERS) {
    const subFolder = await findOrCreateDriveFolder(accessToken, sub, appFolder.id);
    subfolders[sub] = subFolder.id;
  }
  applicant.driveFolderId = appFolder.id;
  applicant.driveFolderUrl = appFolder.webViewLink || `https://drive.google.com/drive/folders/${appFolder.id}`;
  applicant.driveSubfolders = subfolders;
  applicant.updatedAt = new Date().toISOString();
  saveDb(db);
  return {
    folderId: applicant.driveFolderId,
    folderUrl: applicant.driveFolderUrl,
    subfolders,
  };
}

async function uploadBufferToDrive(
  accessToken: string,
  folderId: string,
  fileName: string,
  mimeType: string,
  buffer: Buffer
): Promise<{ id: string; webViewLink: string; alreadyExisted: boolean }> {
  const escaped = fileName.replace(/'/g, "\\'");
  const q = encodeURIComponent(`name = '${escaped}' and '${folderId}' in parents and trashed = false`);
  const existingSearch = (await driveRequest(
    accessToken,
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,webViewLink)`
  )) as { files?: Array<{ id: string; webViewLink: string }> };

  if (existingSearch.files && existingSearch.files.length > 0) {
    return {
      id: existingSearch.files[0].id,
      webViewLink:
        existingSearch.files[0].webViewLink ||
        `https://drive.google.com/file/d/${existingSearch.files[0].id}/view`,
      alreadyExisted: true,
    };
  }

  const boundary = `stc_boundary_${crypto.randomBytes(12).toString('hex')}`;
  const metadataPart = JSON.stringify({ name: fileName, parents: [folderId] });
  const headerBuf = Buffer.from(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadataPart}\r\n` +
      `--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`,
    'utf8'
  );
  const footerBuf = Buffer.from(`\r\n--${boundary}--`, 'utf8');
  const body = Buffer.concat([headerBuf, buffer, footerBuf]);

  const resp = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    }
  );
  if (!resp.ok) {
    const txt = await resp.text();
    throw new Error(`Drive upload failed (${resp.status}): ${txt}`);
  }
  const uploaded = (await resp.json()) as { id: string; webViewLink?: string };
  return {
    id: uploaded.id,
    webViewLink: uploaded.webViewLink || `https://drive.google.com/file/d/${uploaded.id}/view`,
    alreadyExisted: false,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '35mb' }));

  // --- Auth & Credential Status ---
  app.get('/api/auth/status', (_req, res) => {
    const db = loadDb();
    res.json({
      adminClaimed: Boolean(db.adminCredential?.passwordHash),
      envPasscodeSet: Boolean(process.env.ADMIN_INITIAL_PASSWORD),
    });
  });

  app.post('/api/auth/admin/claim', (req, res) => {
    const { password } = req.body as { password?: string };
    const db = loadDb();
    if (process.env.ADMIN_INITIAL_PASSWORD) {
      res.status(403).json({ error: 'Initial administrator password is set via server environment.' });
      return;
    }
    if (db.adminCredential?.passwordHash) {
      res.status(409).json({ error: 'Administrator password has already been initialized.' });
      return;
    }
    if (!password || typeof password !== 'string' || password.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters long.' });
      return;
    }
    const { hash, salt } = hashPassword(password);
    db.adminCredential = {
      id: 'ADMIN',
      email: 'smartteachconsultancy@gmail.com',
      passwordHash: hash,
      salt,
      mustChangePassword: false,
    };
    saveDb(db);
    const token = signToken({
      sub: 'ADMIN',
      role: 'ADMIN',
      email: 'smartteachconsultancy@gmail.com',
      fullName: 'Smart Teach Principal Administrator',
      exp: Date.now() + 1000 * 60 * 60 * 12,
    });
    res.json({
      token,
      role: 'ADMIN',
      userId: 'ADMIN',
      email: 'smartteachconsultancy@gmail.com',
      fullName: 'Smart Teach Principal Administrator',
      mustChangePassword: false,
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const { identifier, password, roleHint } = req.body as {
      identifier?: string;
      password?: string;
      roleHint?: UserRole;
    };
    if (!identifier || !password || typeof identifier !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Please enter your login ID/email and password.' });
      return;
    }
    const db = loadDb();
    const key = `${req.ip || 'local'}:${identifier.trim().toUpperCase()}`;
    const attempt = db.loginAttempts[key];
    if (attempt && attempt.lockedUntil > Date.now()) {
      const mins = Math.ceil((attempt.lockedUntil - Date.now()) / 60000);
      res.status(429).json({
        error: `Too many failed login attempts. Account temporarily locked for ${mins} minute(s).`,
      });
      return;
    }

    const recordFailure = () => {
      const prev = db.loginAttempts[key] || { count: 0, lockedUntil: 0 };
      const count = prev.count + 1;
      db.loginAttempts[key] = {
        count,
        lockedUntil: count >= 5 ? Date.now() + 15 * 60 * 1000 : 0,
      };
      saveDb(db);
    };

    const clearFailure = () => {
      if (db.loginAttempts[key]) {
        delete db.loginAttempts[key];
        saveDb(db);
      }
    };

    const normalized = identifier.trim();
    const isAdminAttempt =
      roleHint === 'ADMIN' ||
      normalized.toUpperCase() === 'ADMIN' ||
      normalized.toLowerCase() === 'smartteachconsultancy@gmail.com';

    if (isAdminAttempt) {
      let valid = false;
      let mustChange = false;
      const envInitPass = process.env.ADMIN_INITIAL_PASSWORD;
      if (db.adminCredential?.passwordHash) {
        valid = verifyPassword(password, db.adminCredential.passwordHash, db.adminCredential.salt);
        mustChange = db.adminCredential.mustChangePassword;
      } else if (envInitPass) {
        const a = Buffer.from(password);
        const b = Buffer.from(envInitPass);
        valid = a.length === b.length && crypto.timingSafeEqual(a, b);
        mustChange = true;
      } else {
        res.status(400).json({
          error: 'Administrator password not yet claimed. Set a password using First-Run Setup or sign in with Google.',
          needsClaim: true,
        });
        return;
      }

      if (!valid) {
        recordFailure();
        res.status(401).json({ error: 'Invalid administrator credentials.' });
        return;
      }
      clearFailure();
      const token = signToken({
        sub: 'ADMIN',
        role: 'ADMIN',
        email: 'smartteachconsultancy@gmail.com',
        fullName: 'Smart Teach Principal Administrator',
        exp: Date.now() + 1000 * 60 * 60 * 12,
      });
      res.json({
        token,
        role: 'ADMIN',
        userId: 'ADMIN',
        email: 'smartteachconsultancy@gmail.com',
        fullName: 'Smart Teach Principal Administrator',
        mustChangePassword: mustChange,
      });
      return;
    }

    // Applicant lookup by Applicant ID or email
    const upperId = normalized.toUpperCase();
    const lowerEmail = normalized.toLowerCase();
    const applicant = db.applicants.find(
      (a) => a.applicantId.toUpperCase() === upperId || a.email.toLowerCase() === lowerEmail
    );
    if (!applicant) {
      recordFailure();
      res.status(401).json({ error: 'Invalid Applicant ID, email, or password.' });
      return;
    }
    if (applicant.accountStatus === 'SUSPENDED' || applicant.accountStatus === 'ARCHIVED') {
      res.status(403).json({
        error: `This applicant account is currently ${applicant.accountStatus.toLowerCase()}. Please contact administration.`,
      });
      return;
    }
    const cred = db.applicantCredentials[applicant.applicantId];
    if (!cred || !verifyPassword(password, cred.passwordHash, cred.salt)) {
      recordFailure();
      res.status(401).json({ error: 'Invalid Applicant ID, email, or password.' });
      return;
    }
    clearFailure();
    const token = signToken({
      sub: applicant.applicantId,
      role: 'APPLICANT',
      email: applicant.email.toLowerCase(),
      fullName: applicant.fullName,
      applicantId: applicant.applicantId,
      exp: Date.now() + 1000 * 60 * 60 * 12,
    });
    res.json({
      token,
      role: 'APPLICANT',
      userId: applicant.applicantId,
      applicantId: applicant.applicantId,
      email: applicant.email.toLowerCase(),
      fullName: applicant.fullName,
      mustChangePassword: cred.mustChangePassword || applicant.mustChangePassword,
    });
  });

  app.post('/api/auth/google-link', async (req, res) => {
    const { idToken } = req.body as { idToken?: string };
    if (!idToken || !firebaseWebApiKey) {
      res.status(400).json({ error: 'Missing Firebase ID token or configuration.' });
      return;
    }
    try {
      const verifyResp = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseWebApiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken }),
        }
      );
      if (!verifyResp.ok) {
        res.status(401).json({ error: 'Failed to verify Google Firebase session.' });
        return;
      }
      const verifyData = (await verifyResp.json()) as {
        users?: Array<{ localId: string; email?: string; emailVerified?: boolean; displayName?: string }>;
      };
      const fbUser = verifyData.users?.[0];
      if (!fbUser || !fbUser.email || !fbUser.emailVerified) {
        res.status(403).json({ error: 'Verified Google email is required.' });
        return;
      }
      const db = loadDb();
      const emailLower = fbUser.email.toLowerCase();
      const isAdminEmail =
        emailLower === 'smartteachconsultancy@gmail.com' ||
        db.administrators.some((a) => a.active && a.email.toLowerCase() === emailLower);

      if (isAdminEmail) {
        const adminRec = db.administrators.find((a) => a.email.toLowerCase() === emailLower);
        const token = signToken({
          sub: fbUser.localId,
          role: 'ADMIN',
          email: emailLower,
          fullName: adminRec?.fullName || fbUser.displayName || 'Smart Teach Administrator',
          exp: Date.now() + 1000 * 60 * 60 * 12,
        });
        res.json({
          token,
          role: 'ADMIN',
          userId: fbUser.localId,
          email: emailLower,
          fullName: adminRec?.fullName || fbUser.displayName || 'Smart Teach Administrator',
          mustChangePassword: false,
        });
        return;
      }

      const applicant = db.applicants.find((a) => a.email.toLowerCase() === emailLower);
      if (!applicant) {
        res.status(403).json({
          error:
            'No active applicant portal account was found for this Google email. Please submit an application first or log in with the credentials issued by administration.',
        });
        return;
      }
      if (applicant.accountStatus === 'SUSPENDED' || applicant.accountStatus === 'ARCHIVED') {
        res.status(403).json({
          error: `Account is ${applicant.accountStatus.toLowerCase()}. Please contact administration.`,
        });
        return;
      }
      if (!applicant.authUid) {
        applicant.authUid = fbUser.localId;
        applicant.updatedAt = new Date().toISOString();
        saveDb(db);
      }
      const token = signToken({
        sub: fbUser.localId,
        role: 'APPLICANT',
        email: emailLower,
        fullName: applicant.fullName,
        applicantId: applicant.applicantId,
        exp: Date.now() + 1000 * 60 * 60 * 12,
      });
      res.json({
        token,
        role: 'APPLICANT',
        userId: fbUser.localId,
        applicantId: applicant.applicantId,
        email: emailLower,
        fullName: applicant.fullName,
        mustChangePassword: false,
      });
    } catch {
      res.status(500).json({ error: 'Unable to verify Google account.' });
    }
  });

  app.post('/api/auth/change-password', requireAuth, (req: AuthedRequest, res) => {
    const { newPassword } = req.body as { newPassword?: string };
    if (!newPassword || typeof newPassword !== 'string' || newPassword.length < 8) {
      res.status(400).json({ error: 'New password must be at least 8 characters.' });
      return;
    }
    const db = loadDb();
    const { hash, salt } = hashPassword(newPassword);
    if (req.session!.role === 'ADMIN') {
      db.adminCredential = {
        id: 'ADMIN',
        email: 'smartteachconsultancy@gmail.com',
        passwordHash: hash,
        salt,
        mustChangePassword: false,
      };
      const adminRow = db.administrators.find((a) => a.adminCode === 'ADMIN');
      if (adminRow) {
        adminRow.mustChangePassword = false;
        adminRow.updatedAt = new Date().toISOString();
      }
      saveDb(db);
      res.json({ success: true });
      return;
    }

    const appId = req.session!.applicantId!;
    const cred = db.applicantCredentials[appId];
    if (!cred) {
      res.status(404).json({ error: 'Applicant credentials not found.' });
      return;
    }
    cred.passwordHash = hash;
    cred.salt = salt;
    cred.mustChangePassword = false;
    const applicant = db.applicants.find((a) => a.applicantId === appId);
    if (applicant) {
      applicant.mustChangePassword = false;
      applicant.updatedAt = new Date().toISOString();
    }
    db.activityLogs.unshift({
      id: `log_${Date.now()}`,
      applicantId: appId,
      applicantEmail: req.session!.email,
      description: 'Applicant updated portal password.',
      responsibleUser: req.session!.fullName,
      responsibleRole: 'APPLICANT',
      timestamp: new Date().toISOString(),
    });
    saveDb(db);
    res.json({ success: true });
  });

  // --- Public Website Routes ---
  app.get('/api/public/bootstrap', (_req, res) => {
    const db = loadDb();
    res.json({
      opportunities: db.opportunities.filter((o) => o.isActive),
      stages: db.recruitmentStages.filter((s) => s.isActive).sort((a, b) => a.stepNumber - b.stepNumber),
      settings: db.systemSettings,
    });
  });

  app.post('/api/public/apply', (req, res) => {
    const body = req.body as Partial<ApplicationSubmission>;
    if (
      !body.fullName?.trim() ||
      !body.email?.trim() ||
      !body.whatsappNumber?.trim() ||
      !body.positionApplyingFor?.trim() ||
      body.privacyConsent !== true
    ) {
      res.status(400).json({
        error: 'Full name, email, WhatsApp number, position, and privacy consent are required.',
      });
      return;
    }
    const emailClean = body.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailClean)) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }
    const db = loadDb();
    const applicantId = generateUniqueApplicantId(db);
    const now = new Date().toISOString();
    const submission: ApplicationSubmission = {
      id: `app_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      applicantId,
      fullName: body.fullName.trim().slice(0, 150),
      email: emailClean.slice(0, 200),
      whatsappNumber: body.whatsappNumber.trim().slice(0, 40),
      country: (body.country || '').trim().slice(0, 100),
      dateOfBirth: (body.dateOfBirth || '').trim().slice(0, 30),
      educationalQualification: (body.educationalQualification || '').trim().slice(0, 250),
      subjectSpecialization: (body.subjectSpecialization || '').trim().slice(0, 150),
      yearsExperience: Number(body.yearsExperience || 0),
      employmentStatus: (body.employmentStatus || '').trim().slice(0, 100),
      currentlyTeaching: Boolean(body.currentlyTeaching),
      positionApplyingFor: body.positionApplyingFor.trim().slice(0, 180),
      opportunityId: (body.opportunityId || '').trim().slice(0, 128),
      additionalInfo: (body.additionalInfo || '').trim().slice(0, 3000),
      privacyConsent: true,
      status: 'NEW APPLICATION',
      submittedAt: now,
    };
    db.applications.unshift(submission);
    db.notifications.unshift({
      id: `notif_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      recipientRole: 'ADMIN',
      applicantId,
      applicantEmail: emailClean,
      title: `New Application Received (${applicantId})`,
      message: `${submission.fullName} applied for ${submission.positionApplyingFor}. Review and create portal credentials.`,
      category: 'APPLICATION',
      isRead: false,
      createdAt: now,
    });
    db.activityLogs.unshift({
      id: `log_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      applicantId,
      applicantEmail: emailClean,
      description: `Application submitted for ${submission.positionApplyingFor}.`,
      responsibleUser: submission.fullName,
      responsibleRole: 'APPLICANT',
      statusChange: 'NEW APPLICATION',
      timestamp: now,
    });
    saveDb(db);
    res.status(201).json({ application: submission, applicantId });
  });

  // --- File Upload & Protected Download ---
  const ALLOWED_EXTENSIONS = new Set([
    '.pdf',
    '.doc',
    '.docx',
    '.jpg',
    '.jpeg',
    '.png',
    '.mp4',
    '.mov',
    '.webm',
  ]);

  app.post('/api/files/upload', requireAuth, (req: AuthedRequest, res) => {
    const {
      applicantId,
      stageId,
      stepNumber,
      documentType,
      fileName,
      mimeType,
      base64Content,
      consentGiven,
    } = req.body as {
      applicantId?: string;
      stageId?: string;
      stepNumber?: number;
      documentType?: string;
      fileName?: string;
      mimeType?: string;
      base64Content?: string;
      consentGiven?: boolean;
    };

    const targetAppId =
      req.session!.role === 'ADMIN' ? applicantId || '' : req.session!.applicantId || '';
    if (!targetAppId || !fileName || !base64Content || !stageId || !documentType) {
      res.status(400).json({ error: 'Missing required upload fields.' });
      return;
    }
    const ext = path.extname(fileName).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      res.status(400).json({
        error: `Unsupported file type (${ext}). Allowed: PDF, DOC, DOCX, JPG, PNG, MP4, MOV, WEBM.`,
      });
      return;
    }

    const cleanBase64 = base64Content.includes(',') ? base64Content.split(',')[1] : base64Content;
    const buffer = Buffer.from(cleanBase64, 'base64');
    if (buffer.length > 26 * 1024 * 1024) {
      res.status(413).json({ error: 'File exceeds the 25MB maximum upload limit.' });
      return;
    }

    const db = loadDb();
    const applicant = db.applicants.find((a) => a.applicantId === targetAppId);
    if (!applicant) {
      res.status(404).json({ error: 'Applicant record not found.' });
      return;
    }

    const prog = db.applicantStageProgress.find(
      (p) => p.applicantId === applicant.applicantId && p.stageId === stageId
    );
    if (req.session!.role === 'APPLICANT') {
      if (applicant.accountStatus === 'SUSPENDED' || applicant.accountStatus === 'ARCHIVED') {
        res.status(403).json({ error: 'Your account cannot upload documents in its current status.' });
        return;
      }
      if (!prog || prog.status === 'Locked' || prog.status === 'Completed' || prog.status === 'Approved') {
        res.status(403).json({ error: 'This recruitment stage is currently locked or already completed.' });
        return;
      }
    }

    const safeAppDir = path.resolve(UPLOADS_DIR, sanitizeSafeSegment(targetAppId));
    if (!safeAppDir.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid applicant directory.' });
      return;
    }
    if (!fs.existsSync(safeAppDir)) fs.mkdirSync(safeAppDir, { recursive: true });

    const dateStr = new Date().toISOString().slice(0, 10);
    const standardizedFileName = `${applicant.applicantId}_${sanitizeSafeSegment(applicant.fullName)}_${sanitizeSafeSegment(documentType)}_${dateStr}${ext}`;
    const storedDiskName = `${Date.now()}_${sanitizeFileName(standardizedFileName)}`;
    const resolvedTarget = path.resolve(safeAppDir, storedDiskName);
    if (!resolvedTarget.startsWith(safeAppDir + path.sep)) {
      res.status(400).json({ error: 'Invalid file path.' });
      return;
    }

    fs.writeFileSync(resolvedTarget, buffer);

    const now = new Date().toISOString();
    const docRecord: DocumentRecord = {
      id: `doc_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      applicantId: applicant.applicantId,
      applicantName: applicant.fullName,
      applicantEmail: applicant.email.toLowerCase(),
      stageId,
      stepNumber: Number(prog?.stepNumber || stepNumber || 1),
      documentType: String(documentType).slice(0, 120),
      fileName: sanitizeFileName(fileName),
      standardizedFileName,
      mimeType: mimeType || 'application/octet-stream',
      fileSize: buffer.length,
      storageUrl: `/api/files/${encodeURIComponent(applicant.applicantId)}/${encodeURIComponent(storedDiskName)}`,
      status: 'AWAITING ADMIN APPROVAL',
      consentGiven: Boolean(consentGiven),
      driveSyncStatus: 'NOT_UPLOADED',
      uploadedAt: now,
    };

    db.documents.unshift(docRecord);

    // Update applicant stage progress to Awaiting Admin Approval (never auto-unlock next!)
    if (prog) {
      prog.status = 'Awaiting Admin Approval';
      prog.updatedBy = req.session!.fullName;
      prog.updatedAt = now;
    }

    db.notifications.unshift({
      id: `notif_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      recipientRole: 'ADMIN',
      applicantId: applicant.applicantId,
      applicantEmail: applicant.email.toLowerCase(),
      title: `Document Uploaded (${applicant.applicantId})`,
      message: `${applicant.fullName} uploaded ${documentType} (${docRecord.fileName}) for review.`,
      category: 'DOCUMENT',
      isRead: false,
      createdAt: now,
    });

    db.activityLogs.unshift({
      id: `log_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      applicantId: applicant.applicantId,
      applicantEmail: applicant.email.toLowerCase(),
      description: `${documentType} uploaded (${docRecord.fileName}).`,
      responsibleUser: req.session!.fullName,
      responsibleRole: req.session!.role,
      stageNumber: docRecord.stepNumber,
      stageTitle: prog?.stageTitle,
      statusChange: 'AWAITING ADMIN APPROVAL',
      timestamp: now,
    });

    saveDb(db);
    res.status(201).json({ document: docRecord });
  });

  app.get('/api/files/:applicantId/:fileName', (req, res) => {
    const authHeader = req.headers.authorization;
    const queryToken = typeof req.query.token === 'string' ? req.query.token : '';
    const rawToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : queryToken;
    const session = verifyToken(rawToken);
    if (!session) {
      res.status(401).json({ error: 'Authentication required to access document.' });
      return;
    }
    const { applicantId, fileName } = req.params;
    if (session.role !== 'ADMIN' && session.applicantId !== applicantId) {
      res.status(403).json({ error: 'Access denied to another applicant’s file.' });
      return;
    }
    const safeAppDir = path.resolve(UPLOADS_DIR, sanitizeSafeSegment(applicantId));
    const resolvedFile = path.resolve(safeAppDir, path.basename(fileName));
    if (
      !safeAppDir.startsWith(UPLOADS_DIR + path.sep) ||
      !resolvedFile.startsWith(safeAppDir + path.sep) ||
      !fs.existsSync(resolvedFile)
    ) {
      res.status(404).json({ error: 'Document file not found.' });
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (req.query.download === '1') {
      res.download(resolvedFile, path.basename(fileName));
      return;
    }
    res.sendFile(resolvedFile);
  });

  // --- Applicant Portal API (Strictly Isolated to req.session.applicantId) ---
  app.get('/api/applicant/dashboard', requireAuth, (req: AuthedRequest, res) => {
    if (req.session!.role !== 'APPLICANT' || !req.session!.applicantId) {
      res.status(403).json({ error: 'Applicant account required.' });
      return;
    }
    const appId = req.session!.applicantId;
    const db = loadDb();
    const profile = db.applicants.find((a) => a.applicantId === appId);
    if (!profile) {
      res.status(404).json({ error: 'Applicant profile not found.' });
      return;
    }
    res.json({
      profile,
      stages: db.recruitmentStages.filter((s) => s.isActive).sort((a, b) => a.stepNumber - b.stepNumber),
      stageProgress: db.applicantStageProgress
        .filter((p) => p.applicantId === appId)
        .sort((a, b) => a.stepNumber - b.stepNumber),
      documents: db.documents.filter((d) => d.applicantId === appId),
      payments: db.payments.filter((p) => p.applicantId === appId),
      agreements: db.agreements.filter((a) => a.applicantId === appId),
      notifications: db.notifications.filter(
        (n) => n.recipientRole === 'APPLICANT' && n.applicantId === appId
      ),
      activityLogs: db.activityLogs.filter((l) => l.applicantId === appId),
      settings: db.systemSettings,
    });
  });

  app.post('/api/applicant/profile', requireAuth, (req: AuthedRequest, res) => {
    if (req.session!.role !== 'APPLICANT' || !req.session!.applicantId) {
      res.status(403).json({ error: 'Applicant account required.' });
      return;
    }
    const appId = req.session!.applicantId;
    const { whatsappNumber, country, educationalQualification, employmentStatus } = req.body as Partial<ApplicantProfile>;
    const db = loadDb();
    const profile = db.applicants.find((a) => a.applicantId === appId);
    if (!profile) {
      res.status(404).json({ error: 'Profile not found.' });
      return;
    }
    if (typeof whatsappNumber === 'string' && whatsappNumber.trim()) profile.whatsappNumber = whatsappNumber.trim().slice(0, 40);
    if (typeof country === 'string') profile.country = country.trim().slice(0, 100);
    if (typeof educationalQualification === 'string') profile.educationalQualification = educationalQualification.trim().slice(0, 250);
    if (typeof employmentStatus === 'string') profile.employmentStatus = employmentStatus.trim().slice(0, 100);
    profile.updatedAt = new Date().toISOString();
    saveDb(db);
    res.json({ profile });
  });

  app.post('/api/applicant/notifications/read', requireAuth, (req: AuthedRequest, res) => {
    const { notificationId } = req.body as { notificationId?: string };
    const db = loadDb();
    db.notifications.forEach((n) => {
      if (
        n.recipientRole === 'APPLICANT' &&
        n.applicantId === req.session!.applicantId &&
        (!notificationId || n.id === notificationId)
      ) {
        n.isRead = true;
      }
    });
    saveDb(db);
    res.json({ success: true });
  });

  app.post('/api/applicant/whatsapp-log', requireAuth, (req: AuthedRequest, res) => {
    if (req.session!.role !== 'APPLICANT' || !req.session!.applicantId) {
      res.status(403).json({ error: 'Applicant account required.' });
      return;
    }
    const { stepNumber, stageTitle, actionLabel } = req.body as {
      stepNumber?: number;
      stageTitle?: string;
      actionLabel?: string;
    };
    const db = loadDb();
    const appId = req.session!.applicantId;
    const now = new Date().toISOString();
    // Notice: NEVER unlocks next stage, NEVER marks payment verified, only logs outreach & notifies admin
    db.notifications.unshift({
      id: `notif_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      recipientRole: 'ADMIN',
      applicantId: appId,
      applicantEmail: req.session!.email,
      title: `WhatsApp Assistance Requested (${appId})`,
      message: `${req.session!.fullName} clicked "${actionLabel || 'CONTACT ADMIN'}" for Step ${String(stepNumber || '').padStart(2, '0')} – ${stageTitle || 'Coordination'}.`,
      category: 'WHATSAPP',
      isRead: false,
      createdAt: now,
    });
    db.activityLogs.unshift({
      id: `log_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      applicantId: appId,
      applicantEmail: req.session!.email,
      description: `Opened WhatsApp coordination for Step ${String(stepNumber || '').padStart(2, '0')} – ${stageTitle || ''}.`,
      responsibleUser: req.session!.fullName,
      responsibleRole: 'APPLICANT',
      stageNumber: stepNumber,
      stageTitle,
      timestamp: now,
    });
    saveDb(db);
    res.json({ success: true });
  });

  app.post('/api/applicant/agreements/:id/sign', requireAuth, (req: AuthedRequest, res) => {
    if (req.session!.role !== 'APPLICANT' || !req.session!.applicantId) {
      res.status(403).json({ error: 'Applicant account required.' });
      return;
    }
    const { signatureName, signatureData, acknowledged } = req.body as {
      signatureName?: string;
      signatureData?: string;
      acknowledged?: boolean;
    };
    if (!acknowledged || !signatureName?.trim()) {
      res.status(400).json({ error: 'Acknowledgement and full signature name are required.' });
      return;
    }
    const db = loadDb();
    const agreement = db.agreements.find(
      (a) => a.id === req.params.id && a.applicantId === req.session!.applicantId
    );
    if (!agreement) {
      res.status(404).json({ error: 'Agreement not found.' });
      return;
    }
    if (agreement.status !== 'Awaiting Applicant Signature') {
      res.status(400).json({ error: `Agreement cannot be signed in status: ${agreement.status}` });
      return;
    }
    const now = new Date().toISOString();
    agreement.status = 'Signed';
    agreement.applicantAcknowledged = true;
    agreement.applicantSignatureName = signatureName.trim().slice(0, 150);
    agreement.applicantSignatureData = signatureData ? signatureData.slice(0, 50000) : undefined;
    agreement.applicantSignedAt = now;
    agreement.updatedAt = now;

    db.notifications.unshift({
      id: `notif_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      recipientRole: 'ADMIN',
      applicantId: agreement.applicantId,
      applicantEmail: agreement.applicantEmail,
      title: `Agreement Signed (${agreement.referenceNumber})`,
      message: `${agreement.applicantName} (${agreement.applicantId}) digitally signed agreement ${agreement.referenceNumber}.`,
      category: 'AGREEMENT',
      isRead: false,
      createdAt: now,
    });
    db.activityLogs.unshift({
      id: `log_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      applicantId: agreement.applicantId,
      applicantEmail: agreement.applicantEmail,
      description: `Agreement ${agreement.referenceNumber} signed electronically.`,
      responsibleUser: agreement.applicantName,
      responsibleRole: 'APPLICANT',
      statusChange: 'Signed',
      timestamp: now,
    });
    saveDb(db);
    res.json({ agreement });
  });

  // --- Administrator Portal API ---
  app.get('/api/admin/state', requireAuth, requireAdmin, (_req, res) => {
    const db = loadDb();
    const { adminCredential: _ac, applicantCredentials: _apc, loginAttempts: _la, ...safeData } = db;
    res.json(safeData);
  });

  app.post('/api/admin/sync-from-firestore', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    // Merges records from Firestore if client has newer cloud items while keeping server hashes intact
    const incoming = req.body as Partial<PortalDatabase>;
    const db = loadDb();
    if (Array.isArray(incoming.opportunities) && incoming.opportunities.length) db.opportunities = incoming.opportunities;
    if (Array.isArray(incoming.recruitmentStages) && incoming.recruitmentStages.length) db.recruitmentStages = incoming.recruitmentStages;
    if (incoming.systemSettings) db.systemSettings = incoming.systemSettings;
    saveDb(db);
    res.json({ success: true });
  });

  app.post('/api/admin/applicants', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const body = req.body as Partial<ApplicantProfile> & {
      tempPassword?: string;
      applicationId?: string;
    };
    if (!body.fullName?.trim() || !body.email?.trim() || !body.appliedPosition?.trim()) {
      res.status(400).json({ error: 'Full name, email, and applied position are required.' });
      return;
    }
    const db = loadDb();
    const emailClean = body.email.trim().toLowerCase();
    const existingByEmail = db.applicants.find((a) => a.email.toLowerCase() === emailClean);
    if (existingByEmail) {
      res.status(409).json({ error: `An applicant account already exists for ${emailClean} (${existingByEmail.applicantId}).` });
      return;
    }

    const applicantId = body.applicantId?.trim() || generateUniqueApplicantId(db);
    if (db.applicants.some((a) => a.applicantId === applicantId)) {
      res.status(409).json({ error: `Applicant ID ${applicantId} already exists.` });
      return;
    }

    const tempPassword =
      body.tempPassword?.trim() && body.tempPassword.trim().length >= 6
        ? body.tempPassword.trim()
        : `STC@${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const { hash, salt } = hashPassword(tempPassword);
    const now = new Date().toISOString();

    const applicant: ApplicantProfile = {
      applicantId,
      fullName: body.fullName.trim().slice(0, 150),
      email: emailClean,
      whatsappNumber: (body.whatsappNumber || '').trim().slice(0, 40),
      country: (body.country || '').trim().slice(0, 100),
      dateOfBirth: (body.dateOfBirth || '').trim().slice(0, 30),
      educationalQualification: (body.educationalQualification || '').trim().slice(0, 250),
      subjectSpecialization: (body.subjectSpecialization || '').trim().slice(0, 150),
      yearsExperience: Number(body.yearsExperience || 0),
      employmentStatus: (body.employmentStatus || '').trim().slice(0, 100),
      currentlyTeaching: Boolean(body.currentlyTeaching),
      appliedPosition: body.appliedPosition.trim().slice(0, 180),
      opportunityId: body.opportunityId || '',
      applicationStatus: 'ACCOUNT CREATED',
      currentStageNumber: 1,
      overallProgress: 0,
      accountStatus: 'ACTIVE',
      mustChangePassword: true,
      createdAt: now,
      updatedAt: now,
    };

    db.applicantCredentials[applicantId] = {
      id: applicantId,
      email: emailClean,
      passwordHash: hash,
      salt,
      mustChangePassword: true,
    };
    db.applicants.unshift(applicant);

    const progressList = createInitialProgressForApplicant(applicant, db.recruitmentStages, req.session!.fullName);
    db.applicantStageProgress.push(...progressList);

    if (body.applicationId) {
      const appRow = db.applications.find((a) => a.id === body.applicationId);
      if (appRow) appRow.status = 'ACCOUNT CREATED';
    }

    db.notifications.unshift({
      id: `notif_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      recipientRole: 'APPLICANT',
      applicantId,
      applicantEmail: emailClean,
      title: 'Welcome to Smart Teach Consultancy Portal',
      message: `Your applicant portal account (${applicantId}) has been created. Please change your temporary password and begin Step 01 – CV Submission.`,
      category: 'ACCOUNT',
      isRead: false,
      createdAt: now,
    });

    db.activityLogs.unshift({
      id: `log_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      applicantId,
      applicantEmail: emailClean,
      description: `Applicant portal account created (${applicantId}).`,
      responsibleUser: req.session!.fullName,
      responsibleRole: 'ADMIN',
      stageNumber: 1,
      stageTitle: 'CV SUBMISSION',
      statusChange: 'ACCOUNT CREATED',
      timestamp: now,
    });

    saveDb(db);
    res.status(201).json({
      applicant,
      stageProgress: progressList,
      issuedCredentials: {
        applicantId,
        email: emailClean,
        temporaryPassword: tempPassword,
      },
    });
  });

  app.patch('/api/admin/applicants/:applicantId', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const db = loadDb();
    const applicant = db.applicants.find((a) => a.applicantId === req.params.applicantId);
    if (!applicant) {
      res.status(404).json({ error: 'Applicant not found.' });
      return;
    }
    const patch = req.body as Partial<ApplicantProfile> & { resetTempPassword?: string };
    if (typeof patch.fullName === 'string') applicant.fullName = patch.fullName.trim().slice(0, 150);
    if (typeof patch.whatsappNumber === 'string') applicant.whatsappNumber = patch.whatsappNumber.trim().slice(0, 40);
    if (typeof patch.country === 'string') applicant.country = patch.country.trim().slice(0, 100);
    if (typeof patch.educationalQualification === 'string') applicant.educationalQualification = patch.educationalQualification.trim().slice(0, 250);
    if (typeof patch.appliedPosition === 'string') applicant.appliedPosition = patch.appliedPosition.trim().slice(0, 180);
    if (typeof patch.publicInstructions === 'string') applicant.publicInstructions = patch.publicInstructions.trim().slice(0, 3000);
    if (patch.accountStatus) applicant.accountStatus = patch.accountStatus;
    applicant.updatedAt = new Date().toISOString();

    let issuedNewPassword: string | undefined;
    if (patch.resetTempPassword) {
      const { hash, salt } = hashPassword(patch.resetTempPassword);
      db.applicantCredentials[applicant.applicantId] = {
        id: applicant.applicantId,
        email: applicant.email,
        passwordHash: hash,
        salt,
        mustChangePassword: true,
      };
      applicant.mustChangePassword = true;
      issuedNewPassword = patch.resetTempPassword;
    }

    db.activityLogs.unshift({
      id: `log_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      applicantId: applicant.applicantId,
      applicantEmail: applicant.email,
      description: issuedNewPassword
        ? 'Administrator reset temporary password.'
        : `Administrator updated applicant profile (${applicant.accountStatus}).`,
      responsibleUser: req.session!.fullName,
      responsibleRole: 'ADMIN',
      timestamp: applicant.updatedAt,
    });
    saveDb(db);
    res.json({ applicant, issuedNewPassword });
  });

  app.delete('/api/admin/applicants/:applicantId', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const db = loadDb();
    const appId = req.params.applicantId;
    db.applicants = db.applicants.filter((a) => a.applicantId !== appId);
    delete db.applicantCredentials[appId];
    db.applicantStageProgress = db.applicantStageProgress.filter((p) => p.applicantId !== appId);
    saveDb(db);
    res.json({ success: true });
  });

  // --- Admin Stage Progress Updates ---
  app.post('/api/admin/stage-progress/:applicantId', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const {
      stageId,
      status,
      subStatus,
      adminInstructions,
      scheduledDate,
      interviewLocation,
      consularCountry,
      schoolOfferReceived,
      sponsorFeeSummary,
      unlockNextStage,
    } = req.body as Partial<ApplicantStageProgress> & { unlockNextStage?: boolean };

    const db = loadDb();
    const applicant = db.applicants.find((a) => a.applicantId === req.params.applicantId);
    if (!applicant) {
      res.status(404).json({ error: 'Applicant not found.' });
      return;
    }
    const prog = db.applicantStageProgress.find(
      (p) => p.applicantId === applicant.applicantId && p.stageId === stageId
    );
    if (!prog) {
      res.status(404).json({ error: 'Stage progress record not found.' });
      return;
    }
    const now = new Date().toISOString();
    if (status) prog.status = status;
    if (typeof subStatus === 'string') prog.subStatus = subStatus;
    if (typeof adminInstructions === 'string') prog.adminInstructions = adminInstructions;
    if (typeof scheduledDate === 'string') prog.scheduledDate = scheduledDate;
    if (typeof interviewLocation === 'string') prog.interviewLocation = interviewLocation;
    if (typeof consularCountry === 'string') prog.consularCountry = consularCountry;
    if (typeof schoolOfferReceived === 'boolean') prog.schoolOfferReceived = schoolOfferReceived;
    if (typeof sponsorFeeSummary === 'string') prog.sponsorFeeSummary = sponsorFeeSummary;
    prog.updatedBy = req.session!.fullName;
    prog.updatedAt = now;

    if ((status === 'Completed' || status === 'Approved' || unlockNextStage) && prog.status !== 'Locked') {
      const nextProg = db.applicantStageProgress.find(
        (p) => p.applicantId === applicant.applicantId && p.stepNumber === prog.stepNumber + 1
      );
      if (nextProg && nextProg.status === 'Locked') {
        const stageMeta = db.recruitmentStages.find((s) => s.id === nextProg.stageId);
        nextProg.status = stageMeta?.requiresUpload ? 'Upload Required' : 'Action Required';
        nextProg.updatedBy = req.session!.fullName;
        nextProg.updatedAt = now;
        db.notifications.unshift({
          id: `notif_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
          recipientRole: 'APPLICANT',
          applicantId: applicant.applicantId,
          applicantEmail: applicant.email,
          title: `Stage Unlocked: Step ${String(nextProg.stepNumber).padStart(2, '0')} – ${nextProg.stageTitle}`,
          message: `You may now proceed to Step ${String(nextProg.stepNumber).padStart(2, '0')} – ${nextProg.stageTitle}.`,
          category: 'STAGE',
          isRead: false,
          createdAt: now,
        });
      }
    }

    const appStages = db.applicantStageProgress.filter((p) => p.applicantId === applicant.applicantId);
    const { percent, currentStage } = calculateProgressPercent(appStages);
    applicant.overallProgress = percent;
    applicant.currentStageNumber = currentStage;
    if (percent === 100) applicant.accountStatus = 'COMPLETED';
    applicant.updatedAt = now;

    db.notifications.unshift({
      id: `notif_${Date.now()}_s_${crypto.randomBytes(2).toString('hex')}`,
      recipientRole: 'APPLICANT',
      applicantId: applicant.applicantId,
      applicantEmail: applicant.email,
      title: `Recruitment Update: ${prog.stageTitle}`,
      message: `Status updated to "${prog.status}"${prog.subStatus ? ` (${prog.subStatus})` : ''}.`,
      category: 'STAGE',
      isRead: false,
      createdAt: now,
    });
    db.activityLogs.unshift({
      id: `log_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      applicantId: applicant.applicantId,
      applicantEmail: applicant.email,
      description: `Stage ${String(prog.stepNumber).padStart(2, '0')} (${prog.stageTitle}) updated to ${prog.status}${prog.subStatus ? ` — ${prog.subStatus}` : ''}.`,
      responsibleUser: req.session!.fullName,
      responsibleRole: 'ADMIN',
      stageNumber: prog.stepNumber,
      stageTitle: prog.stageTitle,
      statusChange: prog.status,
      timestamp: now,
    });

    saveDb(db);
    res.json({ progress: prog, applicant, allProgress: appStages });
  });

  // --- Admin Document Approval / Rejection ---
  app.post('/api/admin/documents/:docId/review', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const { decision, feedback } = req.body as {
      decision?: 'APPROVED' | 'REJECTED – CORRECTION REQUIRED';
      feedback?: string;
    };
    if (!decision || (decision === 'REJECTED – CORRECTION REQUIRED' && !feedback?.trim())) {
      res.status(400).json({ error: 'Decision is required (and rejection requires an explanation).' });
      return;
    }
    const db = loadDb();
    const docItem = db.documents.find((d) => d.id === req.params.docId);
    if (!docItem) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    const now = new Date().toISOString();
    docItem.status = decision;
    docItem.adminFeedback = feedback?.trim() || (decision === 'APPROVED' ? 'Approved by administration.' : '');
    docItem.reviewedBy = req.session!.fullName;
    docItem.reviewedAt = now;

    const applicant = db.applicants.find((a) => a.applicantId === docItem.applicantId);
    const stageProg = db.applicantStageProgress.find(
      (p) => p.applicantId === docItem.applicantId && p.stageId === docItem.stageId
    );

    if (decision === 'APPROVED' && stageProg) {
      stageProg.status = 'Completed';
      stageProg.updatedBy = req.session!.fullName;
      stageProg.updatedAt = now;
      const nextProg = db.applicantStageProgress.find(
        (p) => p.applicantId === docItem.applicantId && p.stepNumber === stageProg.stepNumber + 1
      );
      if (nextProg && nextProg.status === 'Locked') {
        const nextStageDef = db.recruitmentStages.find((s) => s.id === nextProg.stageId);
        nextProg.status = nextStageDef?.requiresUpload ? 'Upload Required' : 'Action Required';
        nextProg.updatedBy = req.session!.fullName;
        nextProg.updatedAt = now;
      }
      if (applicant) {
        const appStages = db.applicantStageProgress.filter((p) => p.applicantId === applicant.applicantId);
        const { percent, currentStage } = calculateProgressPercent(appStages);
        applicant.overallProgress = percent;
        applicant.currentStageNumber = currentStage;
        applicant.updatedAt = now;
      }
    } else if (decision === 'REJECTED – CORRECTION REQUIRED' && stageProg) {
      stageProg.status = 'Rejected – Correction Required';
      stageProg.adminInstructions = docItem.adminFeedback;
      stageProg.updatedBy = req.session!.fullName;
      stageProg.updatedAt = now;
    }

    db.notifications.unshift({
      id: `notif_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      recipientRole: 'APPLICANT',
      applicantId: docItem.applicantId,
      applicantEmail: docItem.applicantEmail,
      title:
        decision === 'APPROVED'
          ? `Document Approved: ${docItem.documentType}`
          : `Correction Required: ${docItem.documentType}`,
      message:
        decision === 'APPROVED'
          ? `${docItem.documentType} was approved. Your next recruitment stage is now unlocked.`
          : `${docItem.documentType} requires correction: ${docItem.adminFeedback}`,
      category: 'DOCUMENT',
      isRead: false,
      createdAt: now,
    });

    db.activityLogs.unshift({
      id: `log_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      applicantId: docItem.applicantId,
      applicantEmail: docItem.applicantEmail,
      description:
        decision === 'APPROVED'
          ? `${docItem.documentType} approved by administration.`
          : `${docItem.documentType} rejected — correction requested: ${docItem.adminFeedback}`,
      responsibleUser: req.session!.fullName,
      responsibleRole: 'ADMIN',
      stageNumber: docItem.stepNumber,
      stageTitle: stageProg?.stageTitle,
      statusChange: decision,
      timestamp: now,
    });

    saveDb(db);
    res.json({ document: docItem, stageProgress: stageProg, applicant });
  });

  // --- Admin Opportunities, Stages, Payments, Agreements, Notes, Reminders, Settings ---
  app.post('/api/admin/opportunities', requireAuth, requireAdmin, (req, res) => {
    const opp = req.body as Opportunity;
    const db = loadDb();
    const now = new Date().toISOString();
    const id = opp.id || `opp_${Date.now()}`;
    const idx = db.opportunities.findIndex((o) => o.id === id);
    const saved: Opportunity = { ...opp, id, updatedAt: now, createdAt: opp.createdAt || now };
    if (idx >= 0) db.opportunities[idx] = saved;
    else db.opportunities.unshift(saved);
    saveDb(db);
    res.json({ opportunity: saved });
  });

  app.delete('/api/admin/opportunities/:id', requireAuth, requireAdmin, (req, res) => {
    const db = loadDb();
    db.opportunities = db.opportunities.filter((o) => o.id !== req.params.id);
    saveDb(db);
    res.json({ success: true });
  });

  app.post('/api/admin/stages', requireAuth, requireAdmin, (req, res) => {
    const stages = req.body.stages as RecruitmentStage[];
    if (!Array.isArray(stages)) {
      res.status(400).json({ error: 'Expected stages array.' });
      return;
    }
    const db = loadDb();
    db.recruitmentStages = stages;
    saveDb(db);
    res.json({ stages: db.recruitmentStages });
  });

  app.post('/api/admin/payments', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const p = req.body as Partial<PaymentRecord>;
    if (!p.applicantId || !p.paymentName) {
      res.status(400).json({ error: 'Applicant ID and payment name are required.' });
      return;
    }
    const db = loadDb();
    const applicant = db.applicants.find((a) => a.applicantId === p.applicantId);
    if (!applicant) {
      res.status(404).json({ error: 'Applicant not found.' });
      return;
    }
    const now = new Date().toISOString();
    const id = p.id || `pay_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`;
    const idx = db.payments.findIndex((item) => item.id === id);
    const record: PaymentRecord = {
      id,
      applicantId: applicant.applicantId,
      applicantName: applicant.fullName,
      applicantEmail: applicant.email,
      paymentName: p.paymentName,
      amount: Number(p.amount || 0),
      currency: p.currency || 'USD',
      recipient: p.recipient || 'Smart Teach Consultancy',
      stageNumber: Number(p.stageNumber || 1),
      stageTitle: p.stageTitle || '',
      category: p.category || 'Consultancy fee',
      refundConditions: p.refundConditions || 'Subject to written consultancy agreement.',
      paymentDate: p.paymentDate,
      proofUrl: p.proofUrl,
      proofFileName: p.proofFileName,
      driveFileId: p.driveFileId,
      status: p.status || 'Pending',
      remarks: p.remarks,
      verifiedBy: p.status === 'Verified' || p.status === 'Paid' ? req.session!.fullName : p.verifiedBy,
      verifiedAt: p.status === 'Verified' || p.status === 'Paid' ? now : p.verifiedAt,
      createdAt: p.createdAt || now,
    };
    if (idx >= 0) db.payments[idx] = record;
    else db.payments.unshift(record);

    db.notifications.unshift({
      id: `notif_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      recipientRole: 'APPLICANT',
      applicantId: applicant.applicantId,
      applicantEmail: applicant.email,
      title: `Payment Record Updated: ${record.paymentName}`,
      message: `${record.paymentName} (${record.currency} ${record.amount}) status: ${record.status}.`,
      category: 'PAYMENT',
      isRead: false,
      createdAt: now,
    });
    db.activityLogs.unshift({
      id: `log_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      applicantId: applicant.applicantId,
      applicantEmail: applicant.email,
      description: `Payment record "${record.paymentName}" (${record.currency} ${record.amount}) set to ${record.status}.`,
      responsibleUser: req.session!.fullName,
      responsibleRole: 'ADMIN',
      stageNumber: record.stageNumber,
      stageTitle: record.stageTitle,
      statusChange: record.status,
      timestamp: now,
    });
    saveDb(db);
    res.json({ payment: record });
  });

  app.post('/api/admin/agreements', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const a = req.body as Partial<AgreementRecord>;
    if (!a.applicantId) {
      res.status(400).json({ error: 'Applicant ID is required.' });
      return;
    }
    const db = loadDb();
    const applicant = db.applicants.find((item) => item.applicantId === a.applicantId);
    if (!applicant) {
      res.status(404).json({ error: 'Applicant not found.' });
      return;
    }
    const now = new Date().toISOString();
    const id = a.id || `agr_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`;
    const idx = db.agreements.findIndex((item) => item.id === id);
    const refNum =
      a.referenceNumber || `STC-AGR-${applicant.applicantId}-${String(db.agreements.length + 1).padStart(3, '0')}`;
    const record: AgreementRecord = {
      id,
      referenceNumber: refNum,
      applicantId: applicant.applicantId,
      applicantName: applicant.fullName,
      applicantEmail: applicant.email,
      applicantPhone: applicant.whatsappNumber,
      appliedPosition: applicant.appliedPosition,
      companyLegalName: a.companyLegalName || db.systemSettings.agreementCompanyLegalDetails,
      feeItems: a.feeItems || [],
      customClauses: a.customClauses || '',
      status: a.status || 'Awaiting Applicant Signature',
      applicantAcknowledged: Boolean(a.applicantAcknowledged),
      applicantSignatureName: a.applicantSignatureName,
      applicantSignatureData: a.applicantSignatureData,
      applicantSignedAt: a.applicantSignedAt,
      companyRepName: a.companyRepName || req.session!.fullName,
      companyRepSignature: a.companyRepSignature || req.session!.fullName,
      agreementDate: a.agreementDate || now.slice(0, 10),
      driveFileId: a.driveFileId,
      driveWebViewLink: a.driveWebViewLink,
      createdAt: a.createdAt || now,
      updatedAt: now,
    };
    if (idx >= 0) db.agreements[idx] = record;
    else db.agreements.unshift(record);

    db.notifications.unshift({
      id: `notif_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      recipientRole: 'APPLICANT',
      applicantId: applicant.applicantId,
      applicantEmail: applicant.email,
      title: `Consultancy Agreement Ready (${record.referenceNumber})`,
      message: `Your agreement ${record.referenceNumber} is ready for review and signature.`,
      category: 'AGREEMENT',
      isRead: false,
      createdAt: now,
    });
    db.activityLogs.unshift({
      id: `log_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      applicantId: applicant.applicantId,
      applicantEmail: applicant.email,
      description: `Agreement ${record.referenceNumber} saved (${record.status}).`,
      responsibleUser: req.session!.fullName,
      responsibleRole: 'ADMIN',
      statusChange: record.status,
      timestamp: now,
    });
    saveDb(db);
    res.json({ agreement: record });
  });

  app.post('/api/admin/notes', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const { applicantId, content } = req.body as { applicantId?: string; content?: string };
    if (!applicantId || !content?.trim()) {
      res.status(400).json({ error: 'Applicant ID and note content required.' });
      return;
    }
    const db = loadDb();
    const note: AdminNote = {
      id: `note_${Date.now()}`,
      applicantId,
      authorEmail: req.session!.email,
      authorName: req.session!.fullName,
      content: content.trim().slice(0, 4000),
      createdAt: new Date().toISOString(),
    };
    db.adminNotes.unshift(note);
    saveDb(db);
    res.json({ note });
  });

  app.post('/api/admin/reminders', requireAuth, requireAdmin, (req, res) => {
    const r = req.body as Partial<ReminderItem>;
    if (!r.applicantId || !r.description?.trim() || !r.followUpDate) {
      res.status(400).json({ error: 'Applicant ID, follow-up date, and description required.' });
      return;
    }
    const db = loadDb();
    const id = r.id || `rem_${Date.now()}`;
    const idx = db.reminders.findIndex((item) => item.id === id);
    const reminder: ReminderItem = {
      id,
      applicantId: r.applicantId,
      applicantName: r.applicantName || r.applicantId,
      followUpDate: r.followUpDate,
      description: r.description.trim().slice(0, 1500),
      assignedStaff: r.assignedStaff || 'Principal Admin',
      status: r.status || 'PENDING',
      createdAt: r.createdAt || new Date().toISOString(),
    };
    if (idx >= 0) db.reminders[idx] = reminder;
    else db.reminders.unshift(reminder);
    saveDb(db);
    res.json({ reminder });
  });

  app.post('/api/admin/settings', requireAuth, requireAdmin, (req, res) => {
    const patch = req.body as Partial<SystemSettings>;
    const db = loadDb();
    db.systemSettings = {
      ...db.systemSettings,
      ...patch,
      id: 'public',
      updatedAt: new Date().toISOString(),
    };
    saveDb(db);
    res.json({ settings: db.systemSettings });
  });

  app.post('/api/admin/administrators', requireAuth, requireAdmin, (req, res) => {
    const admin = req.body as AdministratorAccount;
    if (!admin.email || !admin.fullName) {
      res.status(400).json({ error: 'Email and full name are required.' });
      return;
    }
    const db = loadDb();
    const uid = admin.uid || `adm_${Date.now()}`;
    const idx = db.administrators.findIndex((a) => a.uid === uid);
    const saved: AdministratorAccount = {
      ...admin,
      uid,
      email: admin.email.trim().toLowerCase(),
      updatedAt: new Date().toISOString(),
      createdAt: admin.createdAt || new Date().toISOString(),
    };
    if (idx >= 0) db.administrators[idx] = saved;
    else db.administrators.push(saved);
    saveDb(db);
    res.json({ administrator: saved });
  });

  app.post('/api/admin/notifications/read', requireAuth, requireAdmin, (req, res) => {
    const { notificationId } = req.body as { notificationId?: string };
    const db = loadDb();
    db.notifications.forEach((n) => {
      if (n.recipientRole === 'ADMIN' && (!notificationId || n.id === notificationId)) {
        n.isRead = true;
      }
    });
    saveDb(db);
    res.json({ success: true });
  });

  // --- Google Drive Routes (Authenticated Admin + X-Google-Access-Token) ---
  app.post('/api/drive/init-structure', requireAuth, requireAdmin, async (req, res) => {
    const googleToken = req.headers['x-google-access-token'];
    if (!googleToken || typeof googleToken !== 'string') {
      res.status(401).json({
        error: 'Google Drive is not connected. Please sign in with Google as Administrator to authorize Drive access.',
        code: 'DRIVE_AUTH_REQUIRED',
      });
      return;
    }
    try {
      const db = loadDb();
      const result = await ensureRootDriveStructure(googleToken, db);
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Drive setup failed';
      res.status(502).json({ error: msg, code: 'DRIVE_API_ERROR' });
    }
  });

  app.post('/api/drive/applicant-folder', requireAuth, requireAdmin, async (req, res) => {
    const googleToken = req.headers['x-google-access-token'];
    const { applicantId } = req.body as { applicantId?: string };
    if (!googleToken || typeof googleToken !== 'string') {
      res.status(401).json({
        error: 'Google Drive is not connected. Connect Google Drive via Google Sign-In first.',
        code: 'DRIVE_AUTH_REQUIRED',
      });
      return;
    }
    if (!applicantId) {
      res.status(400).json({ error: 'Applicant ID is required.' });
      return;
    }
    try {
      const db = loadDb();
      const applicant = db.applicants.find((a) => a.applicantId === applicantId);
      if (!applicant) {
        res.status(404).json({ error: 'Applicant not found.' });
        return;
      }
      const folders = await ensureApplicantDriveFolders(googleToken, applicant, db);
      res.json({ applicant, folders });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to create applicant Drive folder.';
      res.status(502).json({ error: msg, code: 'DRIVE_API_ERROR' });
    }
  });

  app.post('/api/drive/upload', requireAuth, requireAdmin, async (req, res) => {
    const googleToken = req.headers['x-google-access-token'];
    const { applicantId, documentId, agreementId, subfolderKey, fileName, mimeType, base64Content } =
      req.body as {
        applicantId?: string;
        documentId?: string;
        agreementId?: string;
        subfolderKey?: string;
        fileName?: string;
        mimeType?: string;
        base64Content?: string;
      };

    if (!googleToken || typeof googleToken !== 'string') {
      res.status(401).json({
        error: 'Google Drive is not connected. Sign in with Google to upload to Drive.',
        code: 'DRIVE_AUTH_REQUIRED',
      });
      return;
    }

    const db = loadDb();
    const applicant = db.applicants.find((a) => a.applicantId === applicantId);
    if (!applicant) {
      res.status(404).json({ error: 'Applicant not found.' });
      return;
    }

    const targetSubfolder = subfolderKey || '08_OTHER_DOCUMENTS';
    const docRecord = documentId ? db.documents.find((d) => d.id === documentId) : undefined;
    const agrRecord = agreementId ? db.agreements.find((a) => a.id === agreementId) : undefined;

    try {
      const folders = await ensureApplicantDriveFolders(googleToken, applicant, db);
      const targetFolderId = folders.subfolders[targetSubfolder] || folders.folderId;

      let uploadBuffer: Buffer | null = null;
      let targetFileName = fileName || 'document.pdf';
      let targetMime = mimeType || 'application/pdf';

      if (base64Content) {
        const clean = base64Content.includes(',') ? base64Content.split(',')[1] : base64Content;
        uploadBuffer = Buffer.from(clean, 'base64');
      } else if (docRecord?.storageUrl) {
        const urlParts = docRecord.storageUrl.split('/');
        const diskFile = decodeURIComponent(urlParts[urlParts.length - 1]);
        const safeDir = path.resolve(UPLOADS_DIR, sanitizeSafeSegment(applicant.applicantId));
        const resolved = path.resolve(safeDir, path.basename(diskFile));
        if (resolved.startsWith(safeDir + path.sep) && fs.existsSync(resolved)) {
          uploadBuffer = fs.readFileSync(resolved);
          targetFileName = docRecord.standardizedFileName;
          targetMime = docRecord.mimeType;
        }
      }

      if (!uploadBuffer) {
        res.status(400).json({ error: 'No local file content found to upload to Google Drive.' });
        return;
      }

      const uploaded = await uploadBufferToDrive(
        googleToken,
        targetFolderId,
        targetFileName,
        targetMime,
        uploadBuffer
      );
      const now = new Date().toISOString();

      if (docRecord) {
        docRecord.driveFileId = uploaded.id;
        docRecord.driveWebViewLink = uploaded.webViewLink;
        docRecord.driveSyncStatus = 'SYNCED';
        docRecord.driveError = undefined;
      }
      if (agrRecord) {
        agrRecord.driveFileId = uploaded.id;
        agrRecord.driveWebViewLink = uploaded.webViewLink;
        agrRecord.updatedAt = now;
      }

      const driveFileRec: DriveFileRecord = {
        id: `drv_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
        applicantId: applicant.applicantId,
        documentId,
        driveFileId: uploaded.id,
        driveFolderId: targetFolderId,
        fileName: targetFileName,
        subfolderName: targetSubfolder,
        webViewLink: uploaded.webViewLink,
        status: 'SYNCED',
        syncedAt: now,
      };
      db.driveFiles.unshift(driveFileRec);
      saveDb(db);
      res.json({ driveFile: driveFileRec, document: docRecord, agreement: agrRecord });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Drive upload failed.';
      const now = new Date().toISOString();
      if (docRecord) {
        docRecord.driveSyncStatus = 'FAILED';
        docRecord.driveError = msg;
      }
      const failedRec: DriveFileRecord = {
        id: `drv_err_${Date.now()}`,
        applicantId: applicant.applicantId,
        documentId,
        fileName: fileName || docRecord?.standardizedFileName || 'file',
        subfolderName: targetSubfolder,
        status: 'FAILED',
        errorMessage: msg,
        syncedAt: now,
      };
      db.driveFiles.unshift(failedRec);
      saveDb(db);
      res.status(502).json({ error: msg, driveFile: failedRec, code: 'DRIVE_UPLOAD_FAILED' });
    }
  });

  // --- Vite / Static Frontend Serving ---
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Smart Teach Consultancy server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
