"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  adminHasVerifiedFactor,
  getAdminMfaLevel,
  isNextRedirectError,
  requireAdminAccess,
} from "@/lib/admin/admin-access";
import {
  addCurtain,
  confirmCatalogMonth,
  editCurtainTime,
  getProduction,
  getVenueRun,
  listPerformances,
  refreshProduction,
  restoreCurtain,
  suppressCurtain,
  type RefreshShowResult,
} from "@/lib/admin/catalog";
import { formatLondonTime, londonYmd } from "@/lib/admin/london";
import {
  isReviewSchemaMissing,
  setCatalogArchived,
  setCatalogReviewStatus,
  type CatalogReviewStatus,
} from "@/lib/admin/catalog-review";
import {
  applySourceOverride,
  confirmVenue,
  hideFlaggedNight,
  isUuid,
  keepFlaggedNight,
  loadTourCoverage,
  previewSourceUrl,
  setOfficialTourUrl,
  tourIsRechecking,
  updateVenueDetails,
} from "@/lib/admin/coverage";
import { errorCode, errorText, isMissingSchema, plainAdminError } from "@/lib/admin/schema";
import { safeAdminPath } from "@/lib/admin/safe-path";
import {
  acceptScheduleSuggestion,
  acceptScheduleSuggestionReplacing,
  discardScheduleDraft,
  draftAddStartsAt,
  formatDraftCurtainLine,
  getScheduleDraft,
  getScheduleDraftForWrite,
  mapSaveDraftError,
  mapSuggestionActionError,
  rejectScheduleSuggestion,
  saveScheduleDraft,
  upsertScheduleDraftItem,
  type ScheduleDraftCurtain,
} from "@/lib/admin/schedule-draft";
import { adminCookieName, isAllowedAdminEmail } from "@/lib/admin/session";
import { createAdminSupabaseServerClient } from "@/lib/admin/supabase/server";
import {
  addTourStop,
  changeTourStopDates,
  previewTourStopDates,
  checkTourStop,
  changeTourStopVenue,
  fetchTourStopAttachmentCounts,
  removeTourStop,
  restoreTourStop,
  setTourStopTimes,
  tourTimesActionError,
  type TourCurtainStamp,
} from "@/lib/admin/tour-times";
import {
  CURTAIN_SAVE_NEEDS_ONE,
  addWeekDateError,
  stopDateChangeError,
  previewFromRpc,
  previewTourStopDatesFromRpc,
  mergeConfirmFromPreview,
  sameTheatreMergeConfirm,
  type TourStopAttachmentPreview,
} from "@/lib/admin/tour-stop-correction";
import { fixReasonFromForm, parseFixNotes, parseFixReason } from "@/lib/admin/fix-reason";

// Every exported admin action must call requireAdminAccess() first,
// apart from loginAction and logoutAction.

function clearLegacyAdminCookie(
  jar: Awaited<ReturnType<typeof cookies>>,
) {
  jar.set(adminCookieName, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export async function loginAction(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const nextRaw = String(formData.get("next") ?? "").trim();
  const nextPath = safeAdminPath(nextRaw || null);
  if (!email || !password) {
    redirect("/admin/login?error=missing");
  }

  const supabase = await createAdminSupabaseServerClient();
  const jar = await cookies();
  clearLegacyAdminCookie(jar);

  const { error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });
  if (error) {
    redirect("/admin/login?error=auth");
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  const signedEmail = user?.email?.trim().toLowerCase() ?? "";
  if (!signedEmail || !isAllowedAdminEmail(signedEmail)) {
    await supabase.auth.signOut({ scope: "local" });
    clearLegacyAdminCookie(jar);
    redirect("/admin/login?error=auth");
  }

  const aal = user ? await getAdminMfaLevel(supabase, user) : null;
  const needsCode = aal
    ? aal.nextLevel === "aal2" && aal.currentLevel !== "aal2"
    : Boolean(user && adminHasVerifiedFactor(user));
  if (needsCode) {
    const verify = new URLSearchParams();
    if (nextPath !== "/admin") verify.set("next", nextPath);
    redirect(
      verify.size > 0
        ? `/admin/login/verify?${verify.toString()}`
        : "/admin/login/verify",
    );
  }

  redirect(nextPath);
}

export async function logoutAction() {
  const jar = await cookies();
  clearLegacyAdminCookie(jar);
  try {
    const supabase = await createAdminSupabaseServerClient();
    await supabase.auth.signOut({ scope: "local" });
  } catch {
    // Still send them to login even if Auth is unreachable.
  }
  redirect("/admin/login");
}

export async function refreshShowAction(formData: FormData) {
  await requireAdminAccess();
  const id = String(formData.get("productionId") ?? "");
  const production = await getProduction(id);
  if (!production) redirect("/admin");
  try {
    await refreshProduction(production);
  } catch {
    redirect(`/admin/shows/${id}?error=refresh`);
  }
  redirect(`/admin/shows/${id}?ok=refresh`);
}

/**
 * Show page address that keeps the calendar on a month (and the picked stop),
 * so the curtain just changed is on screen under the banner.
 *
 * The show-page form actions (add, remove, edit time, restore, confirm month)
 * answer with this address instead of redirect(): a redirect from a server
 * action always scrolls back to the top of the page. StayPutForm goes to the
 * address with scrolling off, so the calendar stays where it was on screen.
 */
function showPagePath(
  productionId: string,
  flag: { ok?: string; error?: string },
  keep: { month?: string; venue?: string } = {},
  extra: Record<string, string> = {},
): string {
  const params = new URLSearchParams();
  if (keep.month && /^\d{4}-\d{2}$/.test(keep.month)) params.set("month", keep.month);
  if (keep.venue && keep.venue.length <= 200) params.set("venue", keep.venue);
  if (flag.ok) params.set("ok", flag.ok);
  if (flag.error) params.set("error", flag.error);
  for (const [key, value] of Object.entries(extra)) {
    const trimmed = value.trim();
    if (!trimmed || trimmed.length > 240) continue;
    params.set(key, trimmed);
  }
  return `/admin/shows/${productionId}?${params.toString()}`;
}

const EDIT_TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Map admin_edit_curtain_time refusals to short query keys for the banner. */
function editCurtainErrorFlag(error: unknown): {
  error: string;
  detail?: string;
} {
  const code = errorCode(error);
  const message = errorText(error);
  const lower = message.toLowerCase();
  if (
    isMissingSchema(error) ||
    code === "42883" ||
    code === "pgrst202" ||
    lower.includes("could not find the function") ||
    (lower.includes("admin_edit_curtain_time") && lower.includes("does not exist"))
  ) {
    return { error: "edit_missing" };
  }
  if (lower.includes("unchanged") || lower.includes("nothing to edit")) {
    return { error: "edit_unchanged" };
  }
  if (lower.includes("already in the past") || lower.includes("in the past")) {
    return { error: "edit_past" };
  }
  if (lower.includes("suppressed")) {
    return { error: "edit_suppressed" };
  }
  if (lower.includes("open fixer draft")) {
    return { error: "edit_draft" };
  }
  if (lower.includes("dep clash")) {
    return { error: "edit_dep" };
  }
  if (
    lower.includes("another live catalogue") ||
    lower.includes("diary clash") ||
    lower.includes("already has")
  ) {
    return { error: "edit_clash" };
  }
  if (lower.includes("bad time")) {
    return { error: "edit_bad_time" };
  }
  const detail = message.trim().slice(0, 200);
  return detail
    ? { error: "edit_fail", detail }
    : { error: "edit_fail" };
}


export async function addCurtainAction(formData: FormData): Promise<string> {
  const { email } = await requireAdminAccess();
  const productionId = String(formData.get("productionId") ?? "");
  const date = String(formData.get("date") ?? "");
  const time = String(formData.get("time") ?? "");
  const venueNamePosted = String(formData.get("venueName") ?? "");
  const venueCityPosted = String(formData.get("venueCity") ?? "");
  const venueAddress = String(formData.get("venueAddress") ?? "");
  const venueRunId = String(formData.get("venue") ?? "").trim();
  const fix = fixReasonFromForm(formData);
  // Land on the month of the date just typed, not the show's first month.
  const keep = {
    month: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date.slice(0, 7) : undefined,
    venue: venueRunId,
  };
  if (!productionId || !date || !time) {
    return showPagePath(productionId, { error: "curtain" }, keep);
  }

  // Touring branch: run id posted → derive venue from the stop (A1–A3).
  // Resident forms do not post venue, so this path stays off for them.
  let venueName = venueNamePosted;
  let venueCity = venueCityPosted;
  let tourClientKey: string | null = null;
  if (isUuid(venueRunId)) {
    const production = await getProduction(productionId);
    if (!production || production.listing_kind !== "touring") {
      return showPagePath(productionId, { error: "curtain" }, keep);
    }
    const run = await getVenueRun(venueRunId);
    if (!run || run.production_id !== productionId) {
      return showPagePath(productionId, { error: "stop_missing" }, keep);
    }
    // A1: theatre always from the run; city defaults to stop city unless typed.
    venueName = run.venue_name;
    venueCity = venueCityPosted.trim() || (run.city ?? "");
    const startsAt = draftAddStartsAt(date, time);
    const localDate = londonYmd(startsAt);
    // A2: refuse London-local date outside the stop's dates.
    if (localDate < run.start_date || localDate > run.end_date) {
      return showPagePath(productionId, { error: "stop_date" }, keep);
    }
    const timeMatch = /^([01]\d|2[0-3]):([0-5]\d)/.exec(time);
    const hhmm = timeMatch ? `${timeMatch[1]}:${timeMatch[2]}` : time.slice(0, 5);
    // Same key format as admin_set_tour_stop_times so Save / Tour Times net.
    tourClientKey = `tour:${run.id}:${localDate}T${hhmm}`;
  }

  // Draft mode (flag ON): waiting list only. Flag OFF / RPC missing → today's path.
  // Unknown read (network etc.) must not fall through to the live catalogue.
  const draft = await getScheduleDraftForWrite(productionId);
  if ("unknown" in draft) {
    return showPagePath(productionId, { error: "draft_check" }, keep);
  }
  if (draft.flagOn) {
    try {
      await upsertScheduleDraftItem({
        catalogProductionId: productionId,
        op: "add",
        clientKey: tourClientKey ?? crypto.randomUUID(),
        startsAt: draftAddStartsAt(date, time),
        endsAt: null,
        // A3: touring venueName is always run.venue_name, so venueOverride is set
        // even if a later refresh rebuilds the stop before Save.
        venueOverride: venueName.trim() || null,
        notes: null,
        setBy: email || "admin-site",
        // G1: keep what was typed; Save uses it before copying from a
        // neighbouring curtain at the same venue.
        venueCity: venueCity.trim() || null,
        venueAddress: venueAddress.trim() || null,
      });
    } catch {
      return showPagePath(productionId, { error: "curtain" }, keep);
    }
    return showPagePath(productionId, { ok: "draft_add" }, keep);
  }

  try {
    await addCurtain({
      productionId,
      date,
      time,
      venueName,
      venueCity,
      venueAddress,
      setBy: email || "admin-site",
      reason: fix.reason,
      notes: fix.notes,
    });
  } catch {
    return showPagePath(productionId, { error: "curtain" }, keep);
  }
  if (isUuid(venueRunId)) {
    try {
      await checkTourStop({
        runId: venueRunId,
        setBy: email || "admin-site",
        date,
        reason: fix.reason,
        notes: fix.notes,
      });
    } catch {
      /* The curtain is saved. Checked can still be pressed on Tour times. */
    }
  }
  return showPagePath(productionId, { ok: "add" }, keep);
}

export async function checkTourStopAction(formData: FormData): Promise<void> {
  const { email } = await requireAdminAccess();
  const runId = String(formData.get("runId") ?? "").trim();
  const date = String(formData.get("date") ?? "").trim();
  const fix = fixReasonFromForm(formData);
  if (!isUuid(runId)) redirect("/admin/tour-times?error=check");
  try {
    await checkTourStop({
      runId,
      setBy: email || "admin-site",
      date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null,
      reason: fix.reason,
      notes: fix.notes,
    });
  } catch {
    redirect("/admin/tour-times?error=check");
  }
  revalidatePath("/admin/tour-times");
  redirect("/admin/tour-times?ok=checked");
}

export async function deleteCurtainAction(formData: FormData): Promise<string> {
  const { email } = await requireAdminAccess();
  const productionId = String(formData.get("productionId") ?? "");
  const curtainId = String(formData.get("curtainId") ?? "");
  const clientKey = String(formData.get("clientKey") ?? "").trim();
  const keep = {
    month: String(formData.get("month") ?? "").trim(),
    venue: String(formData.get("venue") ?? "").trim(),
  };
  const fix = fixReasonFromForm(formData);
  if (!productionId || (!curtainId && !clientKey)) {
    redirect("/admin");
  }

  const draft = await getScheduleDraftForWrite(productionId);
  if ("unknown" in draft) {
    return showPagePath(productionId, { error: "draft_check" }, keep);
  }
  if (draft.flagOn) {
    try {
      if (clientKey) {
        // Pending Add then Remove → SQL nets the item away (drops it).
        await upsertScheduleDraftItem({
          catalogProductionId: productionId,
          op: "remove",
          clientKey,
          setBy: email || "admin-site",
        });
      } else {
        await upsertScheduleDraftItem({
          catalogProductionId: productionId,
          op: "remove",
          catalogPerformanceId: curtainId,
          setBy: email || "admin-site",
        });
      }
    } catch {
      return showPagePath(productionId, { error: "delete" }, keep);
    }
    return showPagePath(productionId, { ok: "draft_delete" }, keep);
  }

  try {
    await suppressCurtain(curtainId, {
      setBy: email || "admin-site",
      reason: fix.reason,
      notes: fix.notes,
    });
  } catch {
    return showPagePath(productionId, { error: "delete" }, keep);
  }
  return showPagePath(productionId, { ok: "delete" }, keep);
}

export async function editCurtainTimeAction(formData: FormData): Promise<string> {
  const { email } = await requireAdminAccess();
  const productionId = String(formData.get("productionId") ?? "");
  const curtainId = String(formData.get("curtainId") ?? "");
  const rawTime = String(formData.get("newTime") ?? "").trim();
  const match = /^([01]\d|2[0-3]):([0-5]\d)/.exec(rawTime);
  const newTime = match ? `${match[1]}:${match[2]}` : rawTime;
  const keep = {
    month: String(formData.get("month") ?? "").trim(),
    venue: String(formData.get("venue") ?? "").trim(),
  };
  const fix = fixReasonFromForm(formData);
  if (!productionId || !curtainId) {
    redirect("/admin");
  }
  if (!EDIT_TIME_RE.test(newTime)) {
    return showPagePath(productionId, { error: "edit_bad_time" }, keep);
  }
  try {
    // Same RPC always — SQL writes to the draft when the switch is ON.
    const result = await editCurtainTime(
      curtainId,
      newTime,
      email || "admin-site",
      fix.reason,
      fix.notes,
    );
    if (result.draft) {
      return showPagePath(productionId, { ok: "draft_edit" }, keep, {
        new: formatLondonTime(result.new_starts_at),
      });
    }
    const shows = Array.isArray(result.shows) ? result.shows : [];
    const fixer = shows.some((row) => row.is_fixer_owned);
    const n = Number(result.diary_rows_moved);
    return showPagePath(
      productionId,
      { ok: "edit" },
      keep,
      {
        old: formatLondonTime(result.old_starts_at),
        new: formatLondonTime(result.new_starts_at),
        n: String(Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : 0),
        ...(fixer ? { fixer: "1" } : {}),
      },
    );
  } catch (error) {
    if (isNextRedirectError(error)) throw error;
    const flag = editCurtainErrorFlag(error);
    return showPagePath(
      productionId,
      { error: flag.error },
      keep,
      flag.detail ? { detail: flag.detail } : {},
    );
  }
}

export async function restoreCurtainAction(formData: FormData): Promise<string> {
  const { email } = await requireAdminAccess();
  const productionId = String(formData.get("productionId") ?? "");
  const curtainId = String(formData.get("curtainId") ?? "");
  const keep = {
    month: String(formData.get("month") ?? "").trim(),
    venue: String(formData.get("venue") ?? "").trim(),
  };
  const fix = fixReasonFromForm(formData);
  if (!productionId || !curtainId) {
    redirect("/admin");
  }

  const draft = await getScheduleDraftForWrite(productionId);
  if ("unknown" in draft) {
    return showPagePath(productionId, { error: "draft_check" }, keep);
  }
  if (draft.flagOn) {
    try {
      await upsertScheduleDraftItem({
        catalogProductionId: productionId,
        op: "restore",
        catalogPerformanceId: curtainId,
        setBy: email || "admin-site",
      });
    } catch {
      return showPagePath(productionId, { error: "restore" }, keep);
    }
    return showPagePath(productionId, { ok: "draft_restore" }, keep);
  }

  try {
    await restoreCurtain(curtainId, {
      setBy: email || "admin-site",
      reason: fix.reason,
      notes: fix.notes,
    });
  } catch {
    return showPagePath(productionId, { error: "restore" }, keep);
  }
  return showPagePath(productionId, { ok: "restore" }, keep);
}

export async function confirmMonthAction(formData: FormData): Promise<string> {
  const { email } = await requireAdminAccess();
  const productionId = String(formData.get("productionId") ?? "");
  const yearMonth = String(formData.get("yearMonth") ?? "");
  const fix = fixReasonFromForm(formData);
  if (!productionId || !/^\d{4}-\d{2}$/.test(yearMonth)) {
    redirect("/admin");
  }
  // Same month, and the picked stop stays picked.
  const keep = {
    month: yearMonth,
    venue: String(formData.get("venue") ?? "").trim(),
  };
  try {
    const performances = await listPerformances(productionId);
    await confirmCatalogMonth(productionId, yearMonth, performances, {
      setBy: email || "admin-site",
      reason: fix.reason,
      notes: fix.notes,
    });
  } catch {
    return showPagePath(productionId, { error: "confirm" }, keep);
  }
  return showPagePath(productionId, { ok: "confirm" }, keep);
}

const REVIEW_STATUSES = new Set<CatalogReviewStatus>([
  "approved",
  "needs_review",
  "rejected",
]);

export async function setCatalogReviewAction(formData: FormData) {
  await requireAdminAccess();
  const id = String(formData.get("productionId") ?? "").trim();
  const status = String(formData.get("status") ?? "").trim();
  const reasonRaw = String(formData.get("reason") ?? "").trim();
  const reason = reasonRaw ? reasonRaw.slice(0, 500) : null;
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) ||
    !REVIEW_STATUSES.has(status as CatalogReviewStatus)
  ) {
    redirect("/admin/review?error=review");
  }
  try {
    await setCatalogReviewStatus(id, status as CatalogReviewStatus, reason);
  } catch (error) {
    if (isReviewSchemaMissing(error)) redirect("/admin/resident");
    redirect("/admin/review?error=review");
  }
  revalidatePath("/admin/review");
  revalidatePath("/admin/resident");
  revalidatePath("/admin/touring");
  redirect("/admin/review?ok=review");
}

export async function setCatalogArchivedAction(formData: FormData) {
  await requireAdminAccess();
  const id = String(formData.get("productionId") ?? "").trim();
  const archivedRaw = String(formData.get("archived") ?? "").trim().toLowerCase();
  const archived = archivedRaw === "true" || archivedRaw === "1";
  const kindRaw = String(formData.get("listingKind") ?? "").trim();
  const listingKind = kindRaw === "resident" || kindRaw === "touring" ? kindRaw : null;
  const reasonRaw = String(formData.get("reason") ?? "").trim();
  const reason = reasonRaw ? reasonRaw.slice(0, 500) : null;
  const fallback = listingKind ? `/admin/${listingKind}` : "/admin";
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  ) {
    redirect(`${fallback}?error=archive`);
  }
  try {
    await setCatalogArchived(id, archived, reason);
  } catch {
    redirect(`${fallback}?error=archive`);
  }
  revalidatePath("/admin/resident");
  revalidatePath("/admin/touring");
  revalidatePath(`/admin/shows/${id}`);
  const status = archived ? "archived" : undefined;
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  const q = params.toString();
  redirect(listingKind ? `/admin/${listingKind}${q ? `?${q}` : ""}` : "/admin");
}

export async function refreshShowWithProgress(
  productionId: string,
): Promise<RefreshShowResult> {
  try {
    await requireAdminAccess();
    const production = await getProduction(productionId);
    if (!production) return { ok: false, error: "Show not found." };
    const raw = await refreshProduction(production);
    const result = (raw ?? {}) as Record<string, unknown>;
    return {
      ok: true,
      nights: typeof result.nights === "number" ? result.nights : undefined,
      scrapeStatus:
        typeof result.scrapeStatus === "string" ? result.scrapeStatus : undefined,
      scrapeError:
        typeof result.scrapeError === "string" || result.scrapeError === null
          ? (result.scrapeError as string | null)
          : null,
      fromCache: typeof result.fromCache === "boolean" ? result.fromCache : undefined,
      sourceProvider:
        typeof result.sourceProvider === "string" ? result.sourceProvider : null,
      venueRuns: typeof result.venueRuns === "number" ? result.venueRuns : undefined,
    };
  } catch (error) {
    if (isNextRedirectError(error)) throw error;
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Refresh failed.",
    };
  }
}

export async function setOfficialTourUrlAction(
  productionId: string,
  url: string,
  reason?: string,
  notes?: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const { email } = await requireAdminAccess();
    await setOfficialTourUrl(productionId, url, {
      setBy: email || "admin-site",
      reason: parseFixReason(reason),
      notes: parseFixNotes(notes),
    });
  } catch (error) {
    if (isNextRedirectError(error)) throw error;
    return { ok: false, error: plainAdminError(error) };
  }
  revalidatePath("/admin/touring");
  revalidatePath(`/admin/shows/${productionId}`);
  return { ok: true };
}

export async function tourRecheckStatusAction(
  productionId: string,
): Promise<{ done: boolean }> {
  try {
    await requireAdminAccess();
  } catch (error) {
    if (isNextRedirectError(error)) throw error;
    return { done: false };
  }
  if (!isUuid(productionId)) return { done: true };
  try {
    const snap = await loadTourCoverage(productionId);
    const row = snap.byId.get(productionId);
    if (!snap.available || !row) return { done: true };
    return { done: !tourIsRechecking(row) };
  } catch {
    return { done: true };
  }
}

export async function previewSourceAction(input: {
  url: string;
  stop: { city: string; venueName: string; startDate: string; endDate: string };
}): Promise<
  | { ok: true; source: string | null; curtains: Array<{ date: string; time: string }> }
  | { ok: false; error: string }
> {
  try {
    await requireAdminAccess();
    const preview = await previewSourceUrl(input);
    return { ok: true, source: preview.source, curtains: preview.curtains };
  } catch (error) {
    if (isNextRedirectError(error)) throw error;
    return { ok: false, error: plainAdminError(error) };
  }
}

export async function applySourceOverrideAction(input: {
  url: string;
  note: string;
  scope: "venue_run" | "venue" | "production";
  venueRunId?: string | null;
  productionId?: string | null;
  venueId?: string | null;
  reason?: string;
  notes?: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const { email } = await requireAdminAccess();
    await applySourceOverride({
      ...input,
      reason: parseFixReason(input.reason),
      notes: parseFixNotes(input.notes ?? input.note),
      who: email || "admin-site",
    });
  } catch (error) {
    if (isNextRedirectError(error)) throw error;
    return { ok: false, error: plainAdminError(error) };
  }
  if (input.productionId && isUuid(input.productionId)) {
    revalidatePath(`/admin/shows/${input.productionId}`);
  }
  revalidatePath("/admin/touring");
  revalidatePath("/admin/look");
  revalidatePath("/admin/venues");
  return { ok: true };
}

function flaggedNightIds(formData: FormData): string[] {
  return [...new Set(formData.getAll("nightId").map((value) => String(value)))].filter(isUuid);
}

export async function keepFlaggedNightAction(formData: FormData) {
  const { email } = await requireAdminAccess();
  const ids = flaggedNightIds(formData);
  const productionId = String(formData.get("productionId") ?? "");
  const fix = fixReasonFromForm(formData);
  if (ids.length === 0) redirect("/admin/look?error=keep");
  try {
    for (const id of ids) {
      await keepFlaggedNight(id, {
        setBy: email || "admin-site",
        reason: fix.reason,
        notes: fix.notes,
      });
    }
  } catch {
    redirect("/admin/look?error=keep");
  }
  revalidatePath("/admin/look");
  if (isUuid(productionId)) revalidatePath(`/admin/shows/${productionId}`);
  redirect("/admin/look?ok=keep");
}

export async function hideFlaggedNightAction(formData: FormData) {
  const { email } = await requireAdminAccess();
  const ids = flaggedNightIds(formData);
  const productionId = String(formData.get("productionId") ?? "");
  const fix = fixReasonFromForm(formData);
  if (ids.length === 0) redirect("/admin/look?error=hide");
  try {
    for (const id of ids) {
      await hideFlaggedNight(id, {
        setBy: email || "admin-site",
        reason: fix.reason,
        notes: fix.notes,
      });
    }
  } catch {
    redirect("/admin/look?error=hide");
  }
  revalidatePath("/admin/look");
  if (isUuid(productionId)) revalidatePath(`/admin/shows/${productionId}`);
  redirect("/admin/look?ok=hide");
}

export async function updateVenueAction(input: {
  id: string;
  siteDomain: string;
  whatsOnUrl: string;
  platform: string;
  reason?: string;
  notes?: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const { email } = await requireAdminAccess();
    await updateVenueDetails(input.id, {
      ...input,
      setBy: email || "admin-site",
      reason: parseFixReason(input.reason),
      notes: parseFixNotes(input.notes),
    });
  } catch (error) {
    if (isNextRedirectError(error)) throw error;
    return { ok: false, error: plainAdminError(error) };
  }
  revalidatePath("/admin/venues");
  return { ok: true };
}

export async function confirmVenueAction(formData: FormData) {
  const { email } = await requireAdminAccess();
  const id = String(formData.get("venueId") ?? "");
  const fix = fixReasonFromForm(formData);
  if (!isUuid(id)) redirect("/admin/venues?error=confirm");
  try {
    await confirmVenue(id, {
      setBy: email || "admin-site",
      reason: fix.reason,
      notes: fix.notes,
    });
  } catch {
    redirect("/admin/venues?error=confirm");
  }
  revalidatePath("/admin/venues");
  redirect("/admin/venues?ok=confirm");
}

function revalidateTourStopPages(productionId?: string) {
  revalidatePath("/admin/tour-times");
  revalidatePath("/admin/touring");
  revalidatePath("/admin/look");
  if (typeof productionId === "string" && isUuid(productionId)) {
    revalidatePath(`/admin/shows/${productionId}`);
  }
}

export async function previewTourStopRemovalAction(input: {
  runId: string;
}): Promise<
  { ok: true; preview: TourStopAttachmentPreview } | { ok: false; error: string }
> {
  try {
    await requireAdminAccess();
    if (!isUuid(input.runId)) {
      return { ok: false, error: "That stop could not be found." };
    }
    const raw = await fetchTourStopAttachmentCounts(input.runId);
    const preview = previewFromRpc(raw);
    if (!preview) {
      return { ok: false, error: "That stop could not be found." };
    }
    return { ok: true, preview };
  } catch (error) {
    if (isNextRedirectError(error)) throw error;
    return { ok: false, error: tourTimesActionError(error) };
  }
}

export async function removeTourStopAction(input: {
  runId: string;
  productionId?: string;
  reason?: string;
  notes?: string;
}): Promise<{ ok: true; draft: boolean } | { ok: false; error: string }> {
  try {
    const { email } = await requireAdminAccess();
    if (!isUuid(input.runId)) {
      return { ok: false, error: "That stop could not be found." };
    }
    const result = await removeTourStop({
      runId: input.runId,
      setBy: email,
      reason: parseFixReason(input.reason),
      notes: parseFixNotes(input.notes),
    });
    revalidateTourStopPages(input.productionId);
    return { ok: true, draft: result.draft === true };
  } catch (error) {
    if (isNextRedirectError(error)) throw error;
    return { ok: false, error: tourTimesActionError(error) };
  }
}

export async function restoreTourStopAction(input: {
  runId: string;
  productionId?: string;
  reason?: string;
  notes?: string;
}): Promise<{ ok: true; draft: boolean } | { ok: false; error: string }> {
  try {
    const { email } = await requireAdminAccess();
    if (!isUuid(input.runId)) {
      return { ok: false, error: "That stop could not be found." };
    }
    const result = await restoreTourStop({
      runId: input.runId,
      setBy: email,
      reason: parseFixReason(input.reason),
      notes: parseFixNotes(input.notes),
    });
    revalidateTourStopPages(input.productionId);
    return { ok: true, draft: result.draft === true };
  } catch (error) {
    if (isNextRedirectError(error)) throw error;
    return { ok: false, error: tourTimesActionError(error) };
  }
}

export async function addTourStopAction(input: {
  productionId: string;
  venueId: string;
  startDate: string;
  endDate: string;
  reason?: string;
  notes?: string;
}): Promise<{ ok: true; draft: boolean } | { ok: false; error: string }> {
  try {
    const { email } = await requireAdminAccess();
    if (!isUuid(input.productionId) || !isUuid(input.venueId)) {
      return { ok: false, error: "Pick a show and a theatre from the list." };
    }
    const dateError = addWeekDateError(input.startDate, input.endDate);
    if (dateError) return { ok: false, error: dateError };
    const result = await addTourStop({
      productionId: input.productionId,
      venueId: input.venueId,
      startDate: input.startDate.trim(),
      endDate: input.endDate.trim(),
      setBy: email,
      reason: parseFixReason(input.reason),
      notes: parseFixNotes(input.notes),
    });
    revalidateTourStopPages(input.productionId);
    return { ok: true, draft: result.draft === true };
  } catch (error) {
    if (isNextRedirectError(error)) throw error;
    return { ok: false, error: tourTimesActionError(error) };
  }
}

export async function changeTourStopVenueAction(input: {
  runId: string;
  venueId: string;
  productionId?: string;
  reason?: string;
  notes?: string;
}): Promise<{ ok: true; draft: boolean } | { ok: false; error: string }> {
  try {
    const { email } = await requireAdminAccess();
    if (!isUuid(input.runId) || !isUuid(input.venueId)) {
      return { ok: false, error: "Pick a theatre from the list." };
    }
    const result = await changeTourStopVenue({
      runId: input.runId,
      venueId: input.venueId,
      setBy: email,
      reason: parseFixReason(input.reason),
      notes: parseFixNotes(input.notes),
    });
    revalidateTourStopPages(input.productionId);
    return { ok: true, draft: result.draft === true };
  } catch (error) {
    if (isNextRedirectError(error)) throw error;
    return { ok: false, error: tourTimesActionError(error) };
  }
}

export async function previewTourStopDatesAction(input: {
  runId: string;
  startDate: string;
  endDate: string;
  otherStops?: {
    startDate: string;
    endDate: string;
    venueName?: string;
    city?: string;
    reviewReason?: string | null;
  }[];
  venueName?: string;
  city?: string;
}): Promise<
  | { ok: true; confirm: string | null; clash: string | null }
  | { ok: false; error: string }
> {
  try {
    await requireAdminAccess();
    if (!isUuid(input.runId)) {
      return { ok: false, error: "That stop could not be found." };
    }
    const dateError = stopDateChangeError(input.startDate, input.endDate);
    if (dateError) return { ok: false, error: dateError };
    const place = input.venueName
      ? { venueName: input.venueName, city: input.city ?? "" }
      : undefined;
    try {
      const raw = await previewTourStopDates({
        runId: input.runId,
        startDate: input.startDate.trim(),
        endDate: input.endDate.trim(),
      });
      const preview = previewTourStopDatesFromRpc(raw);
      if (!preview) {
        return { ok: false, error: "That stop could not be found." };
      }
      return {
        ok: true,
        confirm: mergeConfirmFromPreview(preview, place),
        clash: preview.clashMessage,
      };
    } catch (error) {
      if (!isMissingSchema(error)) throw error;
      return {
        ok: true,
        confirm: sameTheatreMergeConfirm(
          input.startDate,
          input.endDate,
          input.otherStops ?? [],
          place,
        ),
        clash: null,
      };
    }
  } catch (error) {
    if (isNextRedirectError(error)) throw error;
    return { ok: false, error: tourTimesActionError(error) };
  }
}

export async function changeTourStopDatesAction(input: {
  runId: string;
  startDate: string;
  endDate: string;
  productionId?: string;
  otherStops?: {
    startDate: string;
    endDate: string;
    venueName?: string;
    city?: string;
    reviewReason?: string | null;
  }[];
  venueName?: string;
  city?: string;
  reason?: string;
  notes?: string;
}): Promise<{ ok: true; draft: boolean } | { ok: false; error: string }> {
  try {
    const { email } = await requireAdminAccess();
    if (!isUuid(input.runId)) {
      return { ok: false, error: "That stop could not be found." };
    }
    const dateError = stopDateChangeError(
      input.startDate,
      input.endDate,
      input.otherStops ?? [],
      input.venueName
        ? { venueName: input.venueName, city: input.city ?? "" }
        : undefined,
    );
    if (dateError) return { ok: false, error: dateError };
    const result = await changeTourStopDates({
      runId: input.runId,
      startDate: input.startDate.trim(),
      endDate: input.endDate.trim(),
      setBy: email,
      reason: parseFixReason(input.reason),
      notes: parseFixNotes(input.notes),
    });
    revalidateTourStopPages(input.productionId);
    return { ok: true, draft: result.draft === true };
  } catch (error) {
    if (isNextRedirectError(error)) throw error;
    return { ok: false, error: tourTimesActionError(error) };
  }
}

export async function saveTourStopTimesAction(input: {
  runId: string;
  /** The stop's show. Only used to refresh that show's page after the save. */
  productionId?: string;
  datesTimes: TourCurtainStamp[];
  reason?: string;
  notes?: string;
}): Promise<{ ok: true; draft?: boolean } | { ok: false; error: string }> {
  let draftMode = false;
  try {
    const { email } = await requireAdminAccess();
    if (!isUuid(input.runId)) {
      return { ok: false, error: "That stop could not be found." };
    }
    if (!Array.isArray(input.datesTimes) || input.datesTimes.length === 0) {
      return { ok: false, error: CURTAIN_SAVE_NEEDS_ONE };
    }
    for (const stamp of input.datesTimes) {
      const date = String(stamp.date ?? "").trim();
      const time = String(stamp.time ?? "").trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) {
        return { ok: false, error: "Each curtain needs a date and HH:MM time." };
      }
    }
    // Same RPC always — SQL writes to the draft when the switch is ON.
    if (typeof input.productionId === "string" && isUuid(input.productionId)) {
      const draft = await getScheduleDraft(input.productionId);
      draftMode = draft.flagOn;
    }
    await setTourStopTimes({
      runId: input.runId,
      datesTimes: input.datesTimes.map((stamp) => ({
        date: stamp.date.trim(),
        time: stamp.time.trim(),
      })),
      setBy: email,
      reason: parseFixReason(input.reason),
      notes: parseFixNotes(input.notes),
    });
  } catch (error) {
    if (isNextRedirectError(error)) throw error;
    return { ok: false, error: tourTimesActionError(error) };
  }
  revalidatePath("/admin/tour-times");
  revalidatePath("/admin/touring");
  revalidatePath("/admin/look");
  if (typeof input.productionId === "string" && isUuid(input.productionId)) {
    revalidatePath(`/admin/shows/${input.productionId}`);
  }
  return { ok: true, draft: draftMode };
}

export async function saveScheduleDraftAction(input: {
  productionId: string;
  message?: string;
  send: boolean;
  month?: string;
  venue?: string;
  reason?: string;
  notes?: string;
}): Promise<
  | {
      ok: true;
      applied_count: number;
      stops_applied: number;
      send: boolean;
      needs_fixer_publish_count: number;
    }
  | {
      ok: false;
      error: string;
      detail?: string;
      curtains?: ScheduleDraftCurtain[];
    }
> {
  try {
    const { email } = await requireAdminAccess();
    if (!isUuid(input.productionId)) {
      return { ok: false, error: "save_fail", detail: "Save failed. Nothing was changed." };
    }
    const draft = await getScheduleDraft(input.productionId);
    if (!draft.flagOn) {
      return {
        ok: false,
        error: "save_missing",
        detail: "Save isn't switched on for this database yet — nothing was changed.",
      };
    }
    const result = await saveScheduleDraft({
      catalogProductionId: input.productionId,
      message: input.message?.trim() || null,
      setBy: email || "admin-site",
      send: input.send,
      reason: parseFixReason(input.reason),
      notes: parseFixNotes(input.notes),
    });
    revalidatePath(`/admin/shows/${input.productionId}`);
    revalidatePath("/admin/tour-times");
    revalidatePath("/admin/touring");
    revalidatePath("/admin/resident");
    return {
      ok: true,
      applied_count: result.applied_count,
      stops_applied: result.stops_applied,
      send: result.p_send,
      needs_fixer_publish_count: result.needs_fixer_publish.length,
    };
  } catch (error) {
    if (isNextRedirectError(error)) throw error;
    const mapped = mapSaveDraftError(error);
    const curtainLines =
      mapped.curtains && mapped.curtains.length > 0
        ? mapped.curtains.map((c) => `• ${formatDraftCurtainLine(c)}`).join("\n")
        : "";
    const detail =
      mapped.detail && curtainLines && !mapped.detail.includes("•")
        ? `${mapped.detail}\n${curtainLines}`
        : mapped.detail;
    return {
      ok: false,
      error: mapped.error,
      detail,
      curtains: mapped.curtains,
    };
  }
}

export async function discardScheduleDraftAction(input: {
  productionId: string;
  month?: string;
  venue?: string;
}): Promise<
  | { ok: true; item_count: number; stop_count: number }
  | { ok: false; detail: string }
> {
  try {
    await requireAdminAccess();
    if (!isUuid(input.productionId)) {
      return { ok: false, detail: "Could not discard. Nothing was changed." };
    }
    const result = await discardScheduleDraft(input.productionId);
    const itemCount = Number(result.item_count) || 0;
    // G2: Tour Times stops that were waiting (0 on an older database).
    const stopCount = Number(result.stop_count) || 0;
    revalidatePath(`/admin/shows/${input.productionId}`);
    revalidatePath("/admin/tour-times");
    return { ok: true, item_count: itemCount, stop_count: stopCount };
  } catch (error) {
    if (isNextRedirectError(error)) throw error;
    return {
      ok: false,
      detail: plainAdminError(error) || "Could not discard. Nothing was changed.",
    };
  }
}

export async function acceptScheduleSuggestionAction(input: {
  productionId: string;
  itemId: string;
  /**
   * R7b-2: true = "Use the website's version" — one-step replace RPC that
   * drops the conflicting human waiting change and promotes the find.
   */
  useWebsiteVersion?: boolean;
}): Promise<
  | { ok: true }
  | { ok: false; detail: string; conflicts?: boolean }
> {
  try {
    const { email } = await requireAdminAccess();
    if (!isUuid(input.productionId) || !isUuid(input.itemId)) {
      return {
        ok: false,
        detail: "Couldn't update that find. Nothing was changed.",
      };
    }
    const setBy = email || "admin-site";
    if (input.useWebsiteVersion) {
      await acceptScheduleSuggestionReplacing({
        itemId: input.itemId,
        setBy,
      });
    } else {
      await acceptScheduleSuggestion({
        itemId: input.itemId,
        setBy,
      });
    }
    revalidatePath(`/admin/shows/${input.productionId}`);
    revalidatePath("/admin/tour-times");
    return { ok: true };
  } catch (error) {
    if (isNextRedirectError(error)) throw error;
    const mapped = mapSuggestionActionError(error);
    return {
      ok: false,
      detail: mapped.detail,
      conflicts: mapped.conflicts,
    };
  }
}

export async function rejectScheduleSuggestionAction(input: {
  productionId: string;
  itemId: string;
}): Promise<{ ok: true } | { ok: false; detail: string }> {
  try {
    const { email } = await requireAdminAccess();
    if (!isUuid(input.productionId) || !isUuid(input.itemId)) {
      return {
        ok: false,
        detail: "Couldn't update that find. Nothing was changed.",
      };
    }
    await rejectScheduleSuggestion({
      itemId: input.itemId,
      setBy: email || "admin-site",
    });
    revalidatePath(`/admin/shows/${input.productionId}`);
    revalidatePath("/admin/tour-times");
    return { ok: true };
  } catch (error) {
    if (isNextRedirectError(error)) throw error;
    const mapped = mapSuggestionActionError(error);
    return { ok: false, detail: mapped.detail };
  }
}
