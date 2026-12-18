import { withSupabase } from "npm:@supabase/server@^1";

// Last Wave account server: game-owned username/password accounts, PBKDF2 hashes,
// self-issued session tokens, and cloud saves. Supabase Auth is not used.
// v66: 자체 가입·로그인·계정 삭제는 막고, 예전 계정을 게임 모음 계정으로 옮기는 hubImport 만 남긴다.
const VERSION = "v68";
const PASSWORD_MAX_LENGTH = 72;
const PASSWORD_ITERATIONS = 180000;
const MAX_PROFILE_BYTES = 300000;
const LOGIN_WINDOW_SECONDS = 15 * 60;
const MAX_FAILS_PER_ACCOUNT_IP = 10;
const MAX_FAILS_PER_IP = 50;
const encoder = new TextEncoder();

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return Response.json(body, { status });
}

function apiError(code: string, message: string, status = 400) {
  return jsonResponse({ ok: false, code, message, error: message }, status);
}

function cleanUsername(value: unknown) {
  return String(value ?? "").normalize("NFKC").trim().slice(0, 20);
}

function usernameKey(value: unknown) {
  return cleanUsername(value).toLowerCase();
}

function cleanNickname(value: unknown) {
  return String(value ?? "")
    .normalize("NFKC")
    .replace(/[<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 16);
}

function nicknameKey(value: unknown) {
  return cleanNickname(value).toLowerCase();
}

function bytesToBase64Url(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlToBytes(value: string) {
  const base64 = value
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(Math.ceil(value.length / 4) * 4, "=");
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

async function sha256Hex(value: string) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
  return Array.from(digest).map(byte => byte.toString(16).padStart(2, "0")).join("");
}

async function derivePasswordHash(password: string, saltText: string, iterations: number) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: base64UrlToBytes(saltText), iterations },
    key,
    256
  );
  return bytesToBase64Url(new Uint8Array(bits));
}

function constantTimeEqual(left: string, right: string) {
  const a = encoder.encode(left);
  const b = encoder.encode(right);
  let difference = a.length ^ b.length;
  const length = Math.max(a.length, b.length);
  for (let index = 0; index < length; index++) difference |= (a[index] ?? 0) ^ (b[index] ?? 0);
  return difference === 0;
}

function safeProfile(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const profile = { ...(value as Record<string, unknown>) };
  // The account table owns the nickname and player id.
  delete profile.nickname;
  delete profile.playerId;
  if (encoder.encode(JSON.stringify(profile)).byteLength > MAX_PROFILE_BYTES) {
    throw new Error("PROFILE_TOO_LARGE");
  }
  return profile;
}

function publicAccount(account: any) {
  return { id: account.id, username: account.username, nickname: account.nickname ?? null, nicknameChangedAt: account.nickname_changed_at ?? null };
}

function profileTimestamp(profile: Record<string, unknown>) {
  return Math.max(0, Math.floor(Number(profile.updatedAt) || Date.now()));
}

function accountPayload(token: string | null, account: any) {
  return {
    ok: true,
    ...(token ? { token } : {}),
    account: publicAccount(account),
    profile: account.profile ?? {},
    profileUpdatedAt: Number(account.profile_updated_at) || 0
  };
}

async function readSession(admin: any, tokenValue: unknown) {
  const token = String(tokenValue ?? "");
  if (token.length < 32 || token.length > 256) return null;
  const tokenHash = await sha256Hex(token);
  const { data: session, error: sessionError } = await admin
    .from("game_account_sessions")
    .select("account_id,expires_at")
    .eq("token_hash", tokenHash)
    .maybeSingle();
  if (sessionError || !session) return null;

  const expiresAt = new Date(session.expires_at).getTime();
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
    await admin.from("game_account_sessions").delete().eq("token_hash", tokenHash);
    return null;
  }

  const { data: account, error: accountError } = await admin
    .from("game_accounts")
    .select("*")
    .eq("id", session.account_id)
    .maybeSingle();
  if (accountError || !account) return null;
  return { tokenHash, account };
}

function clientIp(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("cf-connecting-ip") ||
    "unknown";
}

// Limiter failures are logged and never block login.
async function retryAfterSeconds(admin: any, key: string, max: number) {
  const { data, error } = await admin.rpc("lw_auth_retry_after", { p_key: key, p_max: max });
  if (error) {
    console.error("rate limit check error", error);
    return 0;
  }
  return Number(data) || 0;
}

async function recordLoginFailure(admin: any, keys: string[]) {
  for (const key of keys) {
    const { error } = await admin.rpc("lw_auth_record_failure", {
      p_key: key,
      p_window_seconds: LOGIN_WINDOW_SECONDS
    });
    if (error) console.error("rate limit record error", error);
  }
}

async function handleSaveProfile(admin: any, account: any, body: Record<string, unknown>) {
  let profile: Record<string, unknown>;
  try {
    profile = safeProfile(body.profile);
  } catch {
    return apiError("PROFILE_TOO_LARGE", "저장 데이터가 너무 큽니다.");
  }
  const profileUpdatedAt = profileTimestamp(profile);
  const { error } = await admin
    .from("game_accounts")
    .update({ profile, profile_updated_at: profileUpdatedAt, updated_at: new Date().toISOString() })
    .eq("id", account.id);
  if (error) {
    console.error("profile save error", error);
    return apiError("PROFILE_SAVE_FAILED", "게임 진행도를 저장하지 못했습니다.", 500);
  }
  return jsonResponse({ ok: true, profileUpdatedAt });
}

async function handleSetNickname(admin: any, account: any, body: Record<string, unknown>) {
  // v68: 닉네임은 처음 설정 뒤에도 7일에 한 번 바꿀 수 있다. 바꾸면 내 랭킹 기록의 이름도 같이 바뀐다.
  const COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;
  const nickname = cleanNickname(body.nickname);
  const normalizedNickname = nicknameKey(nickname);
  if (nickname.length < 2 || nickname.length > 16) {
    return apiError("NICKNAME_INVALID", "닉네임은 2~16자로 입력하세요.");
  }
  if (account.nickname && account.nickname === nickname) {
    return apiError("NICKNAME_SAME", "지금 닉네임과 같아요.");
  }
  if (account.nickname && account.nickname_changed_at) {
    const next = Date.parse(account.nickname_changed_at) + COOLDOWN_MS;
    if (Date.now() < next) {
      const days = Math.ceil((next - Date.now()) / 86400000);
      return apiError("NICKNAME_COOLDOWN", `닉네임은 7일에 한 번 바꿀 수 있어요. ${days}일 뒤에 다시 바꿀 수 있어요.`, 429);
    }
  }
  const duplicate = await admin.from("game_accounts").select("id").eq("nickname_key", normalizedNickname).neq("id", account.id).maybeSingle();
  if (duplicate.error) {
    console.error("nickname duplicate check error", duplicate.error);
    return apiError("NICKNAME_SAVE_FAILED", "닉네임 중복 확인을 처리하지 못했습니다.", 500);
  }
  if (duplicate.data) {
    return apiError("NICKNAME_TAKEN", "이미 사용 중인 닉네임입니다. 다른 닉네임으로 다시 설정하세요.", 409);
  }

  const now = new Date().toISOString();
  let query = admin
    .from("game_accounts")
    .update({ nickname, nickname_key: normalizedNickname, nickname_changed_at: account.nickname ? now : null, updated_at: now })
    .eq("id", account.id);
  // 동시에 두 번 바꾸는 요청은 하나만 통과
  query = account.nickname ? query.eq("nickname", account.nickname) : query.is("nickname", null);
  const { data: updated, error } = await query.select("*").maybeSingle();
  if (error) {
    console.error("nickname save error", error);
    if (error.code === "23505") {
      return apiError("NICKNAME_TAKEN", "이미 사용 중인 닉네임입니다. 다른 닉네임으로 다시 설정하세요.", 409);
    }
    return apiError("NICKNAME_SAVE_FAILED", "닉네임을 설정하지 못했습니다.", 500);
  }
  if (!updated) {
    return apiError("NICKNAME_SAVE_FAILED", "닉네임이 방금 바뀌었어요. 화면을 새로 고친 뒤 다시 해 보세요.", 409);
  }
  if (account.nickname) {
    for (const table of ["rankings", "last_wave_season_rankings", "last_wave_weekly_rankings"]) {
      const r = await admin.from(table).update({ nickname }).eq("player_id", account.id);
      if (r.error) console.error("ranking nickname sync error", table, r.error);
    }
  }
  return jsonResponse({ ok: true, account: publicAccount(updated) });
}

// 예전 자체 계정의 주인이 아이디·비밀번호를 확인하면, 기록을 게임 모음 계정에 연결된 계정으로 옮기고 예전 계정을 지운다.
// (2027-01-15 0시까지. 그 뒤에는 옮기지 않은 예전 계정이 자동으로 삭제된다.)
async function handleHubImport(admin: any, request: Request, body: Record<string, unknown>) {
  const hubToken = String(body.hubToken ?? "");
  const { data: auth, error: authError } = await admin.auth.getUser(hubToken);
  if (authError || !auth?.user) return apiError("HUB_LOGIN", "게임 모음 계정으로 먼저 로그인하세요.", 401);
  const uid = auth.user.id;
  const normalizedUsername = usernameKey(body.username);
  const password = String(body.password ?? "");
  const invalid = () => apiError("INVALID_CREDENTIALS", "예전 아이디 또는 비밀번호가 올바르지 않습니다.", 401);
  if (!normalizedUsername || !password || password.length > PASSWORD_MAX_LENGTH) return invalid();
  const ip = clientIp(request);
  const ipKey = `import-ip:${ip}`, userKey = `import-user:${uid}`;
  const retryAfter = Math.max(
    await retryAfterSeconds(admin, ipKey, MAX_FAILS_PER_IP),
    await retryAfterSeconds(admin, userKey, MAX_FAILS_PER_ACCOUNT_IP)
  );
  if (retryAfter > 0) return apiError("TOO_MANY_ATTEMPTS", `시도가 너무 많습니다. ${Math.ceil(retryAfter / 60)}분 후 다시 시도하세요.`, 429);
  const { data: account } = await admin.from("game_accounts").select("*").eq("username_key", normalizedUsername).maybeSingle();
  if (!account) { await recordLoginFailure(admin, [ipKey, userKey]); return invalid(); }
  const candidateHash = await derivePasswordHash(password, account.password_salt, Number(account.password_iterations) || PASSWORD_ITERATIONS);
  if (!constantTimeEqual(candidateHash, account.password_hash)) { await recordLoginFailure(admin, [ipKey, userKey]); return invalid(); }
  const { data, error } = await admin.rpc("hub_lw_merge", { p_uid: uid, p_old: account.id });
  if (error) {
    const m = String(error.message || "");
    if (m.includes("already")) return apiError("ALREADY_LINKED", "이미 게임 모음 계정에 연결된 계정이에요.", 409);
    if (m.includes("no link")) return apiError("HUB_LOGIN", "게임 모음 계정으로 먼저 로그인하세요.", 401);
    if (m.includes("closed")) return apiError("IMPORT_CLOSED", "예전 계정을 옮기는 기간이 끝났어요.", 410);
    console.error("hub import error", error);
    return apiError("IMPORT_FAILED", "기록을 옮기지 못했습니다.", 500);
  }
  return jsonResponse(data);
}

// 관리자(게임 모음 관리자)가 아직 옮기지 않은 예전 계정의 비밀번호를 새로 정해 준다 → 주인이 그 비밀번호로 옮기기.
async function handleAdminResetPassword(admin: any, body: Record<string, unknown>) {
  const { data: auth, error: authError } = await admin.auth.getUser(String(body.hubToken ?? ""));
  if (authError || !auth?.user) return apiError("HUB_LOGIN", "게임 모음 계정으로 먼저 로그인하세요.", 401);
  const { data: isAdmin } = await admin.rpc("hub_is_admin_uid", { p_uid: auth.user.id });
  if (isAdmin !== true) return apiError("ADMIN_ONLY", "관리자만 할 수 있어요.", 403);
  if (Date.now() >= Date.parse("2027-01-15T00:00:00+09:00")) return apiError("IMPORT_CLOSED", "예전 계정을 옮기는 기간이 끝났어요.", 410);
  const password = String(body.newPassword ?? "");
  if (password.length < 6 || password.length > PASSWORD_MAX_LENGTH) return apiError("PASSWORD_INVALID", "새 비밀번호는 6~72자로 정해 주세요.");
  const { data: account } = await admin.from("game_accounts").select("id,username").eq("username_key", usernameKey(body.username)).maybeSingle();
  if (!account) return apiError("NOT_FOUND", "그 아이디의 예전 계정이 없어요.", 404);
  const { data: link } = await admin.from("hub_game_links").select("user_id").eq("game", "last-wave").eq("ref", account.id).maybeSingle();
  if (link) return apiError("ALREADY_LINKED", "이미 게임 모음 계정에 연결된 계정이라 초기화할 필요가 없어요.", 409);
  const salt = bytesToBase64Url(crypto.getRandomValues(new Uint8Array(16)));
  const hash = await derivePasswordHash(password, salt, PASSWORD_ITERATIONS);
  const { error } = await admin.from("game_accounts")
    .update({ password_salt: salt, password_hash: hash, password_iterations: PASSWORD_ITERATIONS, updated_at: new Date().toISOString() })
    .eq("id", account.id);
  if (error) { console.error("admin reset error", error); return apiError("RESET_FAILED", "비밀번호를 바꾸지 못했어요.", 500); }
  await admin.from("game_account_sessions").delete().eq("account_id", account.id);
  return jsonResponse({ ok: true, username: account.username });
}

export default {
  fetch: withSupabase({ auth: "none" }, async (request, context) => {
    const admin = context.supabaseAdmin;
    if (!admin) {
      return apiError("SERVER_CONFIGURATION", "계정 서버 데이터베이스 연결을 만들 수 없습니다.", 500);
    }
    if (request.method !== "POST") {
      return apiError("METHOD_NOT_ALLOWED", "POST 요청만 지원합니다.", 405);
    }

    let body: Record<string, unknown>;
    try {
      body = await request.json();
    } catch {
      return apiError("INVALID_JSON", "요청 데이터를 읽을 수 없습니다.");
    }

    const action = String(body.action ?? "");
    if (action === "health") {
      return jsonResponse({ ok: true, version: VERSION, service: "last-wave-accounts" });
    }
    // 자체 계정은 더 이상 만들거나 로그인하지 않는다. 게임 모음 계정으로만 (hub-lw-session).
    if (action === "signup" || action === "login") {
      return apiError("HUB_ONLY", "이제 게임 모음 계정으로만 가입·로그인할 수 있어요.", 410);
    }
    if (action === "hubImport") return handleHubImport(admin, request, body);
    if (action === "adminResetPassword") return handleAdminResetPassword(admin, body);

    const session = await readSession(admin, body.token);
    if (!session) {
      return apiError("SESSION_INVALID", "로그인 정보가 만료되었거나 올바르지 않습니다. 다시 로그인하세요.", 401);
    }
    const account = session.account;

    if (action === "me") return jsonResponse(accountPayload(null, account));
    if (action === "saveProfile") return handleSaveProfile(admin, account, body);
    if (action === "setNickname") return handleSetNickname(admin, account, body);
    if (action === "logout") {
      await admin.from("game_account_sessions").delete().eq("token_hash", session.tokenHash);
      return jsonResponse({ ok: true });
    }
    if (action === "deleteAccount") {
      return apiError("HUB_ONLY", "계정 관리는 게임 모음 계정 화면에서 해요.", 410);
    }

    return apiError("UNKNOWN_ACTION", "지원하지 않는 계정 요청입니다.", 404);
  })
};
