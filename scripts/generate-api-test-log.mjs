import fs from "node:fs";
import path from "node:path";

process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
const BASE_URL = process.env.TEST_API_BASE_URL;
const LOG_TXT_PATH = path.resolve("api-test.log");

// Valid 1x1 RGB PNG for real multipart/form-data image upload tests
const TINY_PNG_BYTES = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC",
  "base64",
);

const logs = [];
let passCount = 0;
let failCount = 0;

function truncateJson(obj, maxLen = 600) {
  if (obj === null || obj === undefined || obj === "") return "(empty)";
  const str = typeof obj === "string" ? obj : JSON.stringify(obj);
  return str.length > maxLen ? `${str.slice(0, maxLen)}... [truncated]` : str;
}

function makePngForm(filename, extraFields = {}) {
  const fd = new FormData();
  fd.append("file", new Blob([TINY_PNG_BYTES], { type: "image/png" }), filename);
  for (const [key, val] of Object.entries(extraFields)) {
    fd.append(key, String(val));
  }
  return fd;
}

function dateOffsetStr(daysOffset) {
  const d = new Date(Date.now() + daysOffset * 86_400_000);
  return d.toISOString().slice(0, 10);
}

async function req(
  section,
  description,
  method,
  endpointPath,
  { token, body, formData, formLabel, expectedStatus } = {},
) {
  const headers = {};
  if (token) headers["Authorization"] = `Bearer ${token}`;

  let fetchBody;
  let loggedBody = null;
  if (formData) {
    fetchBody = formData;
    loggedBody = { multipartFormData: formLabel || "image/png file upload" };
  } else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    fetchBody = JSON.stringify(body);
    loggedBody = body;
  }

  const startedAt = Date.now();
  const timestamp = new Date().toISOString();
  let res;
  let text = "";
  let data = null;

  try {
    res = await fetch(`${BASE_URL}${endpointPath}`, {
      method,
      headers,
      body: fetchBody,
    });
    text = await res.text();
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
  } catch (networkErr) {
    const durationMs = Date.now() - startedAt;
    failCount++;
    const entry = {
      index: logs.length + 1,
      timestamp,
      section,
      description,
      method,
      path: endpointPath,
      requestBody: loggedBody,
      status: "NETWORK_ERROR",
      expectedStatus: expectedStatus ?? "2xx",
      durationMs,
      passed: false,
      responsePreview: networkErr.message,
    };
    logs.push(entry);
    throw networkErr;
  }

  const durationMs = Date.now() - startedAt;
  const allowed =
    expectedStatus !== undefined
      ? Array.isArray(expectedStatus)
        ? expectedStatus
        : [expectedStatus]
      : null;

  const passed = allowed ? allowed.includes(res.status) : res.ok;
  if (passed) passCount++;
  else failCount++;

  let previewObj = data;
  if (previewObj && typeof previewObj === "object" && "token" in previewObj) {
    previewObj = {
      ...previewObj,
      token: previewObj.token
        ? `${String(previewObj.token).slice(0, 24)}...[REDACTED]`
        : null,
    };
  }

  const entry = {
    index: logs.length + 1,
    timestamp,
    section,
    description,
    method,
    path: endpointPath,
    requestBody: loggedBody,
    status: res.status,
    expectedStatus: allowed ? allowed.join("/") : "2xx",
    durationMs,
    passed,
    responsePreview: truncateJson(previewObj),
  };
  logs.push(entry);

  console.log(
    `${passed ? "PASS" : "FAIL"} [#${String(entry.index).padStart(3, "0")}] [${res.status}] (${durationMs}ms) ${method.padEnd(6)} ${endpointPath} - ${description}`,
  );

  if (!passed) {
    throw new Error(
      `[${method} ${endpointPath}] Expected status ${entry.expectedStatus}, got ${res.status}: ${text}`,
    );
  }

  return { status: res.status, data };
}

function writeLogFiles(runStartedAt, errorMsg = null) {
  const runCompletedAt = new Date().toISOString();
  const totalDurationMs = logs.reduce((acc, item) => acc + (item.durationMs || 0), 0);
  const avgDurationMs = logs.length > 0 ? Math.round(totalDurationMs / logs.length) : 0;

  // Aggregate section summary
  const sectionStats = new Map();
  for (const item of logs) {
    const cur = sectionStats.get(item.section) || { total: 0, passed: 0, failed: 0, ms: 0 };
    cur.total += 1;
    if (item.passed) cur.passed += 1;
    else cur.failed += 1;
    cur.ms += item.durationMs || 0;
    sectionStats.set(item.section, cur);
  }

  const lines = [];
  lines.push("================================================================================");
  lines.push("        FILM PHOTOGRAPHY PLATFORM - AUTOMATED API INTEGRATION TEST LOG          ");
  lines.push("================================================================================");
  lines.push(`Base URL        : ${BASE_URL}`);
  lines.push(`Run Started     : ${runStartedAt}`);
  lines.push(`Run Completed   : ${runCompletedAt}`);
  lines.push(`Total API Calls : ${logs.length} (Passed: ${passCount}, Failed: ${failCount})`);
  lines.push(`Total HTTP Time : ${totalDurationMs} ms (Avg Latency: ${avgDurationMs} ms/call)`);
  lines.push(`Test Data Scope : 100% Film Photography Domain (Studios, Darkrooms, Cameras,`);
  lines.push(`                  Enlargers, B&W/C-41 Chemistry, Noritsu Scans, Analog Passes)`);
  lines.push(`Cleanup Policy  : Zero leftover temporary test records on target database`);
  lines.push(
    `Overall Result  : ${
      failCount === 0 && !errorMsg ? "PASS (100%)" : `FAIL (${errorMsg || "See failed step"})`
    }`,
  );
  lines.push("================================================================================");
  lines.push("");
  lines.push("SUMMARY BY MODULE / WORKFLOW SECTION:");
  lines.push("--------------------------------------------------------------------------------");
  lines.push(
    `${"Section".padEnd(50)} | ${"Calls".padStart(5)} | ${"Pass".padStart(4)} | ${"Fail".padStart(4)} | ${"Time (ms)".padStart(9)}`,
  );
  lines.push("--------------------------------------------------------------------------------");
  for (const [sec, st] of sectionStats.entries()) {
    lines.push(
      `${sec.slice(0, 50).padEnd(50)} | ${String(st.total).padStart(5)} | ${String(st.passed).padStart(4)} | ${String(st.failed).padStart(4)} | ${String(st.ms).padStart(9)}`,
    );
  }
  lines.push("--------------------------------------------------------------------------------\n");

  let currentSection = "";
  for (const item of logs) {
    if (item.section !== currentSection) {
      currentSection = item.section;
      lines.push(`\n--------------------------------------------------------------------------------`);
      lines.push(`SECTION: ${currentSection}`);
      lines.push(`--------------------------------------------------------------------------------`);
    }
    lines.push(
      `[#${String(item.index).padStart(3, "0")}] [${item.passed ? "PASS" : "FAIL"}] ${item.method} ${item.path}`,
    );
    lines.push(`  Description : ${item.description}`);
    lines.push(`  Timestamp   : ${item.timestamp}`);
    lines.push(
      `  HTTP Status : ${item.status} (Expected: ${item.expectedStatus}) | Duration: ${item.durationMs} ms`,
    );
    if (item.requestBody !== null) {
      const safeReq = { ...item.requestBody };
      if ("password" in safeReq) safeReq.password = "***";
      if ("newPassword" in safeReq) safeReq.newPassword = "***";
      lines.push(`  Request     : ${truncateJson(safeReq, 420)}`);
    }
    lines.push(`  Response    : ${item.responsePreview}`);
    lines.push("");
  }

  fs.writeFileSync(LOG_TXT_PATH, lines.join("\n"), "utf8");
  console.log(`\nLog file generated at: ${LOG_TXT_PATH}`);
}

async function main() {
  const runStartedAt = new Date().toISOString();
  const suffix = String(Date.now()).slice(-6);
  const DUMMY_ID = "00000000-0000-0000-0000-000000000001";

  try {
    const {
      TEST_ADMIN_USERNAME,
      TEST_ADMIN_PASSWORD,
      TEST_PROVIDER_USERNAME,
      TEST_PROVIDER_PASSWORD,
    } = process.env;

    if (!BASE_URL) {
      throw new Error(
        "Set TEST_API_BASE_URL to a dedicated test backend before running the live API test.",
      );
    }
    if (
      !TEST_ADMIN_USERNAME ||
      !TEST_ADMIN_PASSWORD ||
      !TEST_PROVIDER_USERNAME ||
      !TEST_PROVIDER_PASSWORD
    ) {
      throw new Error(
        "Set TEST_ADMIN_USERNAME, TEST_ADMIN_PASSWORD, TEST_PROVIDER_USERNAME and TEST_PROVIDER_PASSWORD before running the live API test.",
      );
    }

    // =========================================================================
    // 1. AUTHENTICATION, RBAC & 6-DIGIT OTP PASSWORD RECOVERY
    // =========================================================================
    const sAuth = "1. AUTH, RBAC & OTP PASSWORD RECOVERY";

    const adminLogin = await req(
      sAuth,
      "Sign in as Platform Administrator",
      "POST",
      "/auth/login",
      {
        body: { username: TEST_ADMIN_USERNAME, password: TEST_ADMIN_PASSWORD },
        expectedStatus: 200,
      },
    );
    const adminToken = adminLogin.data.token;
    const adminUserId = adminLogin.data.user?.userId;

    const providerLogin = await req(
      sAuth,
      "Sign in as Approved Film Lab & Studio Provider",
      "POST",
      "/auth/login",
      {
        body: { username: TEST_PROVIDER_USERNAME, password: TEST_PROVIDER_PASSWORD },
        expectedStatus: 200,
      },
    );
    const providerToken = providerLogin.data.token;

    await req(
      sAuth,
      "Reject sign-in with invalid password (401 guard)",
      "POST",
      "/auth/login",
      {
        body: { username: TEST_PROVIDER_USERNAME, password: "InvalidAnalogPassword!" },
        expectedStatus: 401,
      },
    );

    await req(
      sAuth,
      "RBAC: Block unauthenticated access to Admin dashboard (401)",
      "GET",
      "/admin/dashboard",
      { expectedStatus: 401 },
    );

    await req(
      sAuth,
      "RBAC: Block Provider token from accessing Admin dashboard (403)",
      "GET",
      "/admin/dashboard",
      { token: providerToken, expectedStatus: 403 },
    );

    await req(
      sAuth,
      "RBAC: Block Admin token from accessing Provider dashboard (403)",
      "GET",
      "/provider/dashboard",
      { token: adminToken, expectedStatus: 403 },
    );

    await req(
      sAuth,
      "Request 6-digit password reset OTP code for film photographer email",
      "POST",
      "/auth/forgot-password",
      {
        body: { email: `minh.khoa.analog.${suffix}@saigonfilmlab.vn` },
        expectedStatus: 200,
      },
    );

    await req(
      sAuth,
      "Reject password reset when 6-digit OTP is invalid or expired (400)",
      "POST",
      "/auth/reset-password",
      {
        body: {
          email: `minh.khoa.analog.${suffix}@saigonfilmlab.vn`,
          otp: "123456",
          newPassword: "NewAnalogPassword2026!",
        },
        expectedStatus: 400,
      },
    );

    // Public registration endpoints (cleaned up immediately via Admin Users/Providers)
    const regPhotogEmail = `quang.huy.35mm.${suffix}@saigonfilmlab.vn`;
    const regPhotog = await req(
      sAuth,
      "Register new Analog Film Photographer account",
      "POST",
      "/auth/register/photographer",
      {
        body: {
          fullName: "Quang Huy 35mm Street Photographer",
          username: `quanghuy_35mm_${suffix}`,
          email: regPhotogEmail,
          password: "AnalogFilm2026!",
        },
        expectedStatus: 201,
      },
    );

    const regExpertEmail = `duc.thinh.darkroom.${suffix}@saigonfilmlab.vn`;
    const regExpert = await req(
      sAuth,
      "Register new Silver Gelatin Darkroom Expert account",
      "POST",
      "/auth/register/expert",
      {
        body: {
          fullName: "Duc Thinh Silver Gelatin Master Printer",
          username: `ducthinh_expert_${suffix}`,
          email: regExpertEmail,
          password: "AnalogFilm2026!",
        },
        expectedStatus: 201,
      },
    );

    const regProvEmail = `dalat.grain.lab.${suffix}@saigonfilmlab.vn`;
    const regProv = await req(
      sAuth,
      "Register new Boutique Film Lab Provider account (PENDING approval)",
      "POST",
      "/auth/register/provider",
      {
        body: {
          fullName: "Thanh Tung Da Lat Film Lab",
          username: `dalat_grain_${suffix}`,
          email: regProvEmail,
          password: "AnalogFilm2026!",
          businessName: `Da Lat Silver Grain Darkroom ${suffix}`,
          description: "Highland B&W hand-processing lab and medium-format portrait studio.",
          address: "24 Truong Cong Dinh, Ward 1, Da Lat",
          phone: "0906120135",
        },
        expectedStatus: 201,
      },
    );

    // =========================================================================
    // 2. SHARED ACCOUNT PROFILE, AVATAR & NOTIFICATIONS
    // =========================================================================
    const sShared = "2. ACCOUNT PROFILE, AVATAR & NOTIFICATIONS";

    await req(sShared, "Get signed-in Admin account profile", "GET", "/account/me", {
      token: adminToken,
      expectedStatus: 200,
    });

    const provMe = await req(
      sShared,
      "Get signed-in Provider account profile",
      "GET",
      "/account/me",
      { token: providerToken, expectedStatus: 200 },
    );
    const hadOriginalAvatar = Boolean(provMe.data?.avatarUrl);

    await req(
      sShared,
      "Upload film lab emblem avatar (multipart/form-data)",
      "POST",
      "/account/me/avatar",
      {
        token: providerToken,
        formData: makePngForm("saigon-silver-halide-emblem.png"),
        formLabel: "file=saigon-silver-halide-emblem.png (image/png)",
        expectedStatus: 200,
      },
    );

    if (!hadOriginalAvatar) {
      await req(
        sShared,
        "Remove temporary Provider account avatar",
        "DELETE",
        "/account/me/avatar",
        { token: providerToken, expectedStatus: [200, 204] },
      );
    }

    await req(
      sShared,
      "List Admin notifications (paginated)",
      "GET",
      "/notifications?page=1&pageSize=10",
      { token: adminToken, expectedStatus: 200 },
    );

    await req(
      sShared,
      "Get Admin unread notification badge count",
      "GET",
      "/notifications/unread-count",
      { token: adminToken, expectedStatus: 200 },
    );

    const provNotifs = await req(
      sShared,
      "List Provider notifications (paginated)",
      "GET",
      "/notifications?page=1&pageSize=10",
      { token: providerToken, expectedStatus: 200 },
    );

    await req(
      sShared,
      "Get Provider unread notification badge count",
      "GET",
      "/notifications/unread-count",
      { token: providerToken, expectedStatus: 200 },
    );

    const sampleNotifId = provNotifs.data?.items?.[0]?.notificationId;
    if (sampleNotifId) {
      await req(
        sShared,
        "Mark individual Provider notification as read",
        "PATCH",
        `/notifications/${sampleNotifId}/read`,
        { token: providerToken, expectedStatus: [200, 204] },
      );
    } else {
      await req(
        sShared,
        "Verify mark notification read returns 404 for unknown ID",
        "PATCH",
        `/notifications/${DUMMY_ID}/read`,
        { token: providerToken, expectedStatus: 404 },
      );
    }

    await req(
      sShared,
      "Mark all Provider notifications as read",
      "PATCH",
      "/notifications/read-all",
      { token: providerToken, expectedStatus: [200, 204] },
    );

    // =========================================================================
    // 3. PROVIDER ACCOUNT & DASHBOARD ANALYTICS
    // =========================================================================
    const sProvCore = "3. PROVIDER BUSINESS ACCOUNT & DASHBOARD";

    const provAccount = await req(
      sProvCore,
      "Get Provider film lab & studio business profile",
      "GET",
      "/provider/account",
      { token: providerToken, expectedStatus: 200 },
    );

    await req(
      sProvCore,
      "Update Provider business profile (preserving studio identity)",
      "PUT",
      "/provider/account",
      {
        token: providerToken,
        body: {
          businessName:
            provAccount.data.businessName || "Saigon Silver Halide Studio & Darkroom",
          businessDescription:
            provAccount.data.businessDescription ||
            "Analog photography daylight studio, C-41/B&W wet darkroom, and medium-format camera rental lab in Ho Chi Minh City.",
          businessAddress:
            provAccount.data.businessAddress ||
            "42 Nguyen Hue, Ben Nghe Ward, District 1, Ho Chi Minh City",
          businessPhone: provAccount.data.businessPhone || "0909351200",
        },
        expectedStatus: 200,
      },
    );

    await req(
      sProvCore,
      "Get Provider dashboard overview metrics",
      "GET",
      "/provider/dashboard",
      { token: providerToken, expectedStatus: 200 },
    );

    await req(
      sProvCore,
      "Get Provider dashboard metrics filtered by 30-day window",
      "GET",
      `/provider/dashboard?from=${dateOffsetStr(-30)}&to=${dateOffsetStr(0)}`,
      { token: providerToken, expectedStatus: 200 },
    );

    // =========================================================================
    // 4. PROVIDER CREATIVE SPACES (STUDIO & DARKROOM + IMAGES + AVAILABILITY)
    // =========================================================================
    const sProvSpaces = "4. PROVIDER STUDIOS, DARKROOMS & AVAILABILITY";

    await req(
      sProvSpaces,
      "List Provider creative spaces (studios & darkrooms)",
      "GET",
      "/provider/spaces?page=1&pageSize=20",
      { token: providerToken, expectedStatus: 200 },
    );

    const createdStudio = await req(
      sProvSpaces,
      "Create Daylight Analog Cyclorama Studio with full architectural details",
      "POST",
      "/provider/spaces",
      {
        token: providerToken,
        body: {
          name: `Saigon Daylight Cyclorama Studio ${suffix}`,
          type: "STUDIO",
          description:
            "North-facing natural daylight studio tailored for 35mm, 120 medium-format, and 4x5 large-format portrait photography.",
          address: "88 Dong Khoi, Ben Nghe Ward, District 1, Ho Chi Minh City",
          city: "Ho Chi Minh City",
          district: "District 1",
          latitude: 10.7758,
          longitude: 106.7031,
          floorNumber: 3,
          hasElevator: true,
          capacity: 8,
          hourlyRate: 450000,
          minBookingHours: 2,
          securityDeposit: 500000,
          cleaningFee: 100000,
          details: {
            lengthM: 9.5,
            widthM: 6.2,
            heightM: 3.8,
            artisticStyle: "Editorial Portrait & Fine Art Daylight",
            hasNaturalLight: true,
            hasBlackoutCurtains: true,
            backdropTypes: "Seamless Savage Paper (Pure White, Warm Grey), Hand-dyed Canvas",
            powerCapacityAmps: 32,
            hasThreePhasePower: true,
            hasMakeupRoom: true,
            lightingConditions: "Floor-to-ceiling diffused north windows + full blackout drapes",
            ventilationDetails: "Low-noise central inverter air conditioning",
            acousticDetails: "Sound-treated walls for quiet mechanical shutter portraiture",
            usagePolicies: "Film changing tent provided free of charge; no indoor pyrotechnics.",
            amenities: ["Harrison Film Changing Tent", "C-Stands & Sandbags", "Makeup Vanity", "Tether & Light Meter Kit"],
            operatingHours: {
              monday: "08:00-21:00",
              tuesday: "08:00-21:00",
              wednesday: "08:00-21:00",
              thursday: "08:00-21:00",
              friday: "08:00-21:00",
              saturday: "09:00-22:00",
              sunday: "09:00-20:00",
            },
          },
        },
        expectedStatus: 201,
      },
    );
    const studioId = createdStudio.data.spaceId;

    await req(
      sProvSpaces,
      "Validate Darkroom creation requires Details.SupportedProcesses (400)",
      "POST",
      "/provider/spaces",
      {
        token: providerToken,
        body: {
          name: `Incomplete Wet Darkroom ${suffix}`,
          type: "DARKROOM",
          description: "Missing supported film processes validation check",
          address: "88 Dong Khoi, District 1, Ho Chi Minh City",
          capacity: 2,
          hourlyRate: 300000,
          details: { lengthM: 4.0, widthM: 3.5, heightM: 2.8 },
        },
        expectedStatus: 400,
      },
    );

    const createdDarkroom = await req(
      sProvSpaces,
      "Create Wet B&W / C-41 Silver Gelatin Darkroom with full lab specs",
      "POST",
      "/provider/spaces",
      {
        token: providerToken,
        body: {
          name: `Cho Lon Silver Gelatin & C-41 Darkroom ${suffix}`,
          type: "DARKROOM",
          description:
            "Total light-tight wet darkroom equipped for 35mm, 120, and 4x5 film processing and fiber-base archival silver gelatin printing.",
          address: "215 Tran Hung Dao, Ward 10, District 5, Ho Chi Minh City",
          city: "Ho Chi Minh City",
          district: "District 5",
          latitude: 10.7542,
          longitude: 106.6634,
          floorNumber: 2,
          hasElevator: false,
          capacity: 4,
          hourlyRate: 320000,
          minBookingHours: 2,
          securityDeposit: 300000,
          cleaningFee: 80000,
          details: {
            lengthM: 5.5,
            widthM: 4.2,
            heightM: 2.9,
            supportedProcesses: "Black & White, C-41 Color Negative, E-6 Slide, Silver Gelatin Printing",
            supportedFilmFormats: "35mm, 120 Medium Format, 4x5 Sheet Film",
            isTotalLightTight: true,
            safelightTypes: "Kodak OC Amber & Deep Red Ortho LED Safelights",
            enlargerStationCount: 4,
            waterSupplyDetails: "Dual-filtered wet sink with +/- 0.2C thermostatic mixing valve",
            hasTempControlledWater: true,
            chemicalPolicy: "ADD_ON",
            safetyEquipment: "Nitrile gloves, chemical aprons, eyewash station, light-trapped exhaust",
            ventilationDetails: "12 ACH light-baffled negative-pressure darkroom exhaust",
            usagePolicies: "Pour used fixer into silver-recovery carboy; rinse Paterson/Jobo reels thoroughly.",
            amenities: ["4x5 Condenser Enlargers", "Archival Print Washer", "Heated Film Drying Cabinet", "Peak Grain Focuser"],
          },
        },
        expectedStatus: 201,
      },
    );
    const darkroomId = createdDarkroom.data.spaceId;

    await req(
      sProvSpaces,
      "Get Daylight Studio details by ID",
      "GET",
      `/provider/spaces/${studioId}`,
      { token: providerToken, expectedStatus: 200 },
    );

    await req(
      sProvSpaces,
      "Update Daylight Studio capacity & cyclorama status note",
      "PUT",
      `/provider/spaces/${studioId}`,
      {
        token: providerToken,
        body: {
          name: `Saigon Daylight Cyclorama Studio ${suffix}`,
          type: "STUDIO",
          description:
            "North-facing natural daylight studio with freshly coated matte-white infinity cove.",
          address: "88 Dong Khoi, Ben Nghe Ward, District 1, Ho Chi Minh City",
          city: "Ho Chi Minh City",
          district: "District 1",
          floorNumber: 3,
          hasElevator: true,
          capacity: 10,
          hourlyRate: 480000,
          minBookingHours: 2,
          securityDeposit: 500000,
          cleaningFee: 100000,
          status: "ACTIVE",
          conditionStatus: "GOOD",
          statusNote: "Infinity cyclorama freshly repainted for editorial shoots",
          details: {
            lengthM: 9.5,
            widthM: 6.2,
            heightM: 3.8,
            artisticStyle: "Editorial Portrait & Fine Art Daylight",
            hasNaturalLight: true,
            hasBlackoutCurtains: true,
            powerCapacityAmps: 40,
            hasThreePhasePower: true,
            hasMakeupRoom: true,
          },
        },
        expectedStatus: 200,
      },
    );

    const uploadedSpaceImg = await req(
      sProvSpaces,
      "Upload studio cover photo via multipart/form-data",
      "POST",
      `/provider/spaces/${studioId}/images/upload`,
      {
        token: providerToken,
        formData: makePngForm("saigon-cyclorama-daylight.png", { imageType: "COVER" }),
        formLabel: "file=saigon-cyclorama-daylight.png, imageType=COVER",
        expectedStatus: [200, 201],
      },
    );

    await req(
      sProvSpaces,
      "Delete uploaded studio cover photo",
      "DELETE",
      `/provider/spaces/${studioId}/images/${uploadedSpaceImg.data.imageId}`,
      { token: providerToken, expectedStatus: 204 },
    );

    const urlSpaceImg = await req(
      sProvSpaces,
      "Attach interior reference photo URL to studio",
      "POST",
      `/provider/spaces/${studioId}/images`,
      {
        token: providerToken,
        body: {
          imageUrl: "https://images.unsplash.com/photo-1516035069371-29a1b244cc32",
          imageType: "INTERIOR",
        },
        expectedStatus: 201,
      },
    );

    await req(
      sProvSpaces,
      "Delete interior reference photo from studio",
      "DELETE",
      `/provider/spaces/${studioId}/images/${urlSpaceImg.data.imageId}`,
      { token: providerToken, expectedStatus: 204 },
    );

    const studioSlotDate = dateOffsetStr(18);
    const createdSpaceSlot = await req(
      sProvSpaces,
      "Create morning daylight portrait availability slot for studio",
      "POST",
      `/provider/spaces/${studioId}/availability`,
      {
        token: providerToken,
        body: {
          availableDate: studioSlotDate,
          startTime: "08:30:00",
          endTime: "12:30:00",
          status: "AVAILABLE",
          price: 1800000,
        },
        expectedStatus: 201,
      },
    );
    const spaceSlotId = createdSpaceSlot.data.availabilityId;

    await req(
      sProvSpaces,
      "List studio availability schedule within date range",
      "GET",
      `/provider/spaces/${studioId}/availability?fromDate=${dateOffsetStr(1)}&toDate=${dateOffsetStr(35)}`,
      { token: providerToken, expectedStatus: 200 },
    );

    await req(
      sProvSpaces,
      "Update studio availability slot to afternoon golden-hour window",
      "PUT",
      `/provider/spaces/${studioId}/availability/${spaceSlotId}`,
      {
        token: providerToken,
        body: {
          availableDate: studioSlotDate,
          startTime: "13:30:00",
          endTime: "17:30:00",
          status: "AVAILABLE",
          price: 1920000,
        },
        expectedStatus: 200,
      },
    );

    // =========================================================================
    // 5. PROVIDER ANALOG EQUIPMENT, SERIAL UNITS, MULTI-IMAGES & SPACE ASSIGNMENTS
    // =========================================================================
    const sProvEq = "5. PROVIDER EQUIPMENT, MULTI-IMAGES & SPACE ASSIGNMENTS";

    await req(
      sProvEq,
      "List Provider analog equipment inventory",
      "GET",
      "/provider/equipment?page=1&pageSize=20",
      { token: providerToken, expectedStatus: 200 },
    );

    const hasselbladSerial = `HB500CM-SG-${suffix}`;
    const createdCamera = await req(
      sProvEq,
      "Create Hasselblad 500C/M Medium Format Camera with unique serial number",
      "POST",
      "/provider/equipment",
      {
        token: providerToken,
        body: {
          equipmentType: "STUDIO",
          name: `Hasselblad 500C/M Medium Format Kit ${suffix}`,
          category: "Camera",
          serialNumber: hasselbladSerial,
          variant: "Carl Zeiss Planar 80mm f/2.8 T* + A12 6x6 Film Back",
          description:
            "Mechanical 6x6 V-system medium format camera with Acute-Matte focusing screen and waist-level finder.",
          specificationsJson: JSON.stringify({
            Mount: "Hasselblad V",
            Format: "120 Roll Film (6x6 cm)",
            Lens: "Carl Zeiss Planar 80mm f/2.8 T*",
            Shutter: "Synchro-Compur Leaf Shutter 1s - 1/500s",
          }),
          rentalPrice: 380000,
        },
        expectedStatus: 201,
      },
    );
    const cameraId = createdCamera.data.equipmentId;
    const cameraUnitId =
      createdCamera.data.unitId || createdCamera.data.units?.[0]?.unitId;

    await req(
      sProvEq,
      "Reject duplicate equipment serial number registration (409 Conflict)",
      "POST",
      "/provider/equipment",
      {
        token: providerToken,
        body: {
          equipmentType: "STUDIO",
          name: "Duplicate Serial Check Camera",
          category: "Camera",
          serialNumber: hasselbladSerial,
          rentalPrice: 350000,
        },
        expectedStatus: 409,
      },
    );

    await req(
      sProvEq,
      "Get Hasselblad 500C/M equipment details & serialized units",
      "GET",
      `/provider/equipment/${cameraId}`,
      { token: providerToken, expectedStatus: 200 },
    );

    await req(
      sProvEq,
      "Update Hasselblad 500C/M kit accessories & optical shutter verification note",
      "PUT",
      `/provider/equipment/${cameraId}`,
      {
        token: providerToken,
        body: {
          equipmentType: "STUDIO",
          name: `Hasselblad 500C/M Editorial Kit ${suffix}`,
          category: "Camera",
          serialNumber: hasselbladSerial,
          variant: "80mm f/2.8 Planar T* + 2x A12 Backs + Sekonic L-308X",
          description:
            "Complete medium-format portrait kit including two A12 backs, lens hood, and incident light meter.",
          specificationsJson: JSON.stringify({
            Mount: "Hasselblad V",
            Format: "120 Roll Film (6x6 cm)",
            Accessories: "2x A12 Film Backs, Lens Shade, Sekonic L-308X Meter",
          }),
          rentalPrice: 400000,
          status: "ACTIVE",
          conditionStatus: "GOOD",
          statusNote: "Leaf shutter speeds verified within +/- 3% on optical tester",
        },
        expectedStatus: 200,
      },
    );

    // Equipment <-> Space Assignments (4 Dec-21 endpoints)
    await req(
      sProvEq,
      "Assign Hasselblad 500C/M unit to Daylight Cyclorama Studio",
      "PUT",
      `/provider/equipment/${cameraId}/units/${cameraUnitId}/spaces/${studioId}`,
      {
        token: providerToken,
        body: { isIncludedInSpaceRate: false, overrideRentalPrice: 350000 },
        expectedStatus: 204,
      },
    );

    await req(
      sProvEq,
      "List space assignments for Hasselblad 500C/M",
      "GET",
      `/provider/equipment/${cameraId}/space-assignments`,
      { token: providerToken, expectedStatus: 200 },
    );

    await req(
      sProvEq,
      "List assigned equipment units for Daylight Cyclorama Studio",
      "GET",
      `/provider/spaces/${studioId}/equipment-assignments`,
      { token: providerToken, expectedStatus: 200 },
    );

    // Single legacy image + Multi-image gallery
    await req(
      sProvEq,
      "Upload primary equipment photo (/image)",
      "POST",
      `/provider/equipment/${cameraId}/image`,
      {
        token: providerToken,
        formData: makePngForm("hasselblad-500cm-primary.png"),
        formLabel: "file=hasselblad-500cm-primary.png",
        expectedStatus: 200,
      },
    );

    await req(
      sProvEq,
      "Delete primary equipment photo (/image)",
      "DELETE",
      `/provider/equipment/${cameraId}/image`,
      { token: providerToken, expectedStatus: 204 },
    );

    const galleryUpload1 = await req(
      sProvEq,
      "Add multi-image gallery photo #1 (Hasselblad body & Planar lens)",
      "POST",
      `/provider/equipment/${cameraId}/images`,
      {
        token: providerToken,
        formData: makePngForm("hasselblad-planar-80mm.png"),
        formLabel: "file=hasselblad-planar-80mm.png",
        expectedStatus: 200,
      },
    );

    const galleryUpload2 = await req(
      sProvEq,
      "Add multi-image gallery photo #2 (Waist-level finder & A12 back)",
      "POST",
      `/provider/equipment/${cameraId}/images`,
      {
        token: providerToken,
        formData: makePngForm("hasselblad-waist-level-finder.png"),
        formLabel: "file=hasselblad-waist-level-finder.png",
        expectedStatus: 200,
      },
    );

    const galleryImages =
      galleryUpload2.data?.images || galleryUpload1.data?.images || [];
    for (const img of galleryImages) {
      await req(
        sProvEq,
        `Remove equipment gallery photo (${img.imageId.slice(0, 8)})`,
        "DELETE",
        `/provider/equipment/${cameraId}/images/${img.imageId}`,
        { token: providerToken, expectedStatus: 200 },
      );
    }

    // Equipment Availability with ?unitId query parameter
    const eqSlotDate = dateOffsetStr(19);
    const createdEqSlot = await req(
      sProvEq,
      "Create equipment availability slot targeting specific serial unit (?unitId)",
      "POST",
      `/provider/equipment/${cameraId}/availability?unitId=${cameraUnitId}`,
      {
        token: providerToken,
        body: {
          availableDate: eqSlotDate,
          startTime: "09:00:00",
          endTime: "17:00:00",
          status: "AVAILABLE",
          price: 350000,
        },
        expectedStatus: 201,
      },
    );
    const eqSlotId = createdEqSlot.data.availabilityId;

    await req(
      sProvEq,
      "List equipment availability slots within date range",
      "GET",
      `/provider/equipment/${cameraId}/availability?fromDate=${dateOffsetStr(1)}&toDate=${dateOffsetStr(35)}`,
      { token: providerToken, expectedStatus: 200 },
    );

    await req(
      sProvEq,
      "Update equipment availability slot hours & rental price",
      "PUT",
      `/provider/equipment/${cameraId}/availability/${eqSlotId}`,
      {
        token: providerToken,
        body: {
          availableDate: eqSlotDate,
          startTime: "10:00:00",
          endTime: "18:00:00",
          status: "AVAILABLE",
          price: 380000,
        },
        expectedStatus: 200,
      },
    );

    await req(
      sProvEq,
      "Delete equipment availability slot",
      "DELETE",
      `/provider/equipment/${cameraId}/availability/${eqSlotId}`,
      { token: providerToken, expectedStatus: 204 },
    );

    // =========================================================================
    // 6. PROVIDER DARKROOM CHEMICALS, STOCK MOVEMENTS & DARKROOM ASSIGNMENTS
    // =========================================================================
    const sProvChem = "6. PROVIDER DARKROOM CHEMISTRY & ASSIGNMENTS";

    const existingChems = await req(
      sProvChem,
      "List Provider darkroom chemicals inventory",
      "GET",
      "/provider/chemicals?page=1&pageSize=20",
      { token: providerToken, expectedStatus: 200 },
    );

    // Create chemical with stockQuantity = 0 so it has zero batch history and can be cleanly hard-deleted at teardown
    const createdChem = await req(
      sProvChem,
      "Create Kodak Photo-Flo 200 Wetting Agent chemical entry",
      "POST",
      "/provider/chemicals",
      {
        token: providerToken,
        body: {
          name: `Kodak Photo-Flo 200 Wetting Agent ${suffix}`,
          chemicalType: "WETTING_AGENT",
          brand: "Kodak Professional",
          stockQuantity: 0,
          stockUnit: "ML",
          minimumStock: 100,
          unitCost: 140,
          unitSellingPrice: 240,
          expiresOn: dateOffsetStr(240),
          status: "ACTIVE",
          statusNote: "1+200 final rinse solution to prevent drying marks on 35mm/120 film",
        },
        expectedStatus: 201,
      },
    );
    const chemId = createdChem.data.chemicalId;

    await req(
      sProvChem,
      "Get Kodak Photo-Flo 200 chemical details by ID",
      "GET",
      `/provider/chemicals/${chemId}`,
      { token: providerToken, expectedStatus: 200 },
    );

    await req(
      sProvChem,
      "Update Kodak Photo-Flo 200 dilution notes & unit pricing",
      "PUT",
      `/provider/chemicals/${chemId}`,
      {
        token: providerToken,
        body: {
          name: `Kodak Photo-Flo 200 Final Rinse ${suffix}`,
          chemicalType: "WETTING_AGENT",
          brand: "Kodak Professional",
          stockQuantity: 0,
          stockUnit: "ML",
          minimumStock: 150,
          unitCost: 145,
          unitSellingPrice: 250,
          expiresOn: dateOffsetStr(240),
          status: "ACTIVE",
          statusNote: "Use distilled water at 1+200 dilution before hanging film in drying cabinet",
        },
        expectedStatus: 200,
      },
    );

    await req(
      sProvChem,
      "Upload darkroom chemical bottle photo",
      "POST",
      `/provider/chemicals/${chemId}/image`,
      {
        token: providerToken,
        formData: makePngForm("kodak-photo-flo-200.png"),
        formLabel: "file=kodak-photo-flo-200.png",
        expectedStatus: 200,
      },
    );

    await req(
      sProvChem,
      "Delete darkroom chemical bottle photo",
      "DELETE",
      `/provider/chemicals/${chemId}/image`,
      { token: providerToken, expectedStatus: 204 },
    );

    // Chemical <-> Darkroom Assignments (4 Dec-21 endpoints)
    await req(
      sProvChem,
      "Assign Kodak Photo-Flo 200 to Silver Gelatin & C-41 Darkroom (included in rate)",
      "PUT",
      `/provider/chemicals/${chemId}/darkrooms/${darkroomId}`,
      {
        token: providerToken,
        body: { isIncludedInSpaceRate: true },
        expectedStatus: 204,
      },
    );

    await req(
      sProvChem,
      "List darkroom assignments for Kodak Photo-Flo 200",
      "GET",
      `/provider/chemicals/${chemId}/darkroom-assignments`,
      { token: providerToken, expectedStatus: 200 },
    );

    await req(
      sProvChem,
      "List assigned chemicals for Silver Gelatin & C-41 Darkroom",
      "GET",
      `/provider/darkrooms/${darkroomId}/chemical-assignments`,
      { token: providerToken, expectedStatus: 200 },
    );

    // Test stock adjustments symmetrically (+500 / -500) on an existing stocked chemical so zero new batch rows block deletion
    const existingStockedChem = existingChems.data?.items?.find(
      (c) => c.chemicalId !== chemId,
    );
    if (existingStockedChem) {
      await req(
        sProvChem,
        `Record +500 ${existingStockedChem.stockUnit} PURCHASE stock movement on ${existingStockedChem.name}`,
        "POST",
        `/provider/chemicals/${existingStockedChem.chemicalId}/stock-adjustments`,
        {
          token: providerToken,
          body: {
            movementType: "PURCHASE",
            quantityDelta: 500,
            unitCost: existingStockedChem.unitCost || 120,
            expiresOn: dateOffsetStr(180),
            supplierOrReference: `SAIGON-FILM-SUPPLY-${suffix}`,
            note: "Restocked fresh darkroom chemistry batch",
          },
          expectedStatus: 200,
        },
      );
      await req(
        sProvChem,
        `Revert -500 ${existingStockedChem.stockUnit} ADJUSTMENT on ${existingStockedChem.name} to preserve exact balance`,
        "POST",
        `/provider/chemicals/${existingStockedChem.chemicalId}/stock-adjustments`,
        {
          token: providerToken,
          body: {
            movementType: "ADJUSTMENT",
            quantityDelta: -500,
            unitCost: null,
            supplierOrReference: `SAIGON-FILM-REVERT-${suffix}`,
            note: "Balanced stock quantity after automated integration check",
          },
          expectedStatus: 200,
        },
      );
    }

    // =========================================================================
    // 7. PROVIDER ADD-ON SERVICES & ANALOG SERVICE PACKAGES
    // =========================================================================
    const sProvPkg = "7. PROVIDER ADD-ON SERVICES & ANALOG PACKAGES";

    await req(
      sProvPkg,
      "List Provider add-on analog lab services",
      "GET",
      "/provider/services?page=1&pageSize=20",
      { token: providerToken, expectedStatus: 200 },
    );

    const createdService = await req(
      sProvPkg,
      "Create Noritsu HS-1800 16-bit TIFF Film Scanning service",
      "POST",
      "/provider/services",
      {
        token: providerToken,
        body: {
          name: `Noritsu HS-1800 16-bit TIFF Film Scan ${suffix}`,
          description:
            "High-resolution 16-bit TIFF & uncompressed JPEG scanning for 35mm and 120 roll film.",
          price: 160000,
          status: "ACTIVE",
        },
        expectedStatus: 201,
      },
    );
    const serviceId = createdService.data.serviceId;

    await req(
      sProvPkg,
      "Get Noritsu Film Scanning service details by ID",
      "GET",
      `/provider/services/${serviceId}`,
      { token: providerToken, expectedStatus: 200 },
    );

    await req(
      sProvPkg,
      "Update Noritsu Film Scanning service to include Digital ICE dust check",
      "PUT",
      `/provider/services/${serviceId}`,
      {
        token: providerToken,
        body: {
          name: `Noritsu HS-1800 Master TIFF Scan ${suffix}`,
          description:
            "16-bit archival TIFF scan for 35mm/120 film with manual color grading and dust inspection.",
          price: 180000,
          status: "ACTIVE",
        },
        expectedStatus: 200,
      },
    );

    await req(
      sProvPkg,
      "List Provider analog service packages",
      "GET",
      "/provider/service-packages?page=1&pageSize=20",
      { token: providerToken, expectedStatus: 200 },
    );

    const createdPackage = await req(
      sProvPkg,
      "Create Complete Analog Shoot-to-Print Monthly Pass",
      "POST",
      "/provider/service-packages",
      {
        token: providerToken,
        body: {
          name: `Analog Shoot & Silver Gelatin Print Pass ${suffix}`,
          description:
            "Full analog workflow subscription: daylight studio portrait shoot with Hasselblad 500C/M, wet darkroom printing, and Noritsu TIFF scan.",
          price: 2650000,
          usesPerMonth: 4,
          validityMonths: 3,
          status: "ACTIVE",
        },
        expectedStatus: 201,
      },
    );
    const packageId = createdPackage.data.packageId;

    await req(
      sProvPkg,
      "Get Analog Shoot-to-Print Package details by ID",
      "GET",
      `/provider/service-packages/${packageId}`,
      { token: providerToken, expectedStatus: 200 },
    );

    await req(
      sProvPkg,
      "Update Analog Shoot-to-Print Package pricing & monthly sessions",
      "PUT",
      `/provider/service-packages/${packageId}`,
      {
        token: providerToken,
        body: {
          name: `Pro Analog Studio & Darkroom Pass ${suffix}`,
          description:
            "Upgraded 5-session monthly membership covering studio, medium-format camera, darkroom, and 16-bit scan.",
          price: 2850000,
          usesPerMonth: 5,
          validityMonths: 3,
          status: "ACTIVE",
        },
        expectedStatus: 200,
      },
    );

    const pkgItem1 = await req(
      sProvPkg,
      "Attach STUDIO step #1 (2h Daylight Cyclorama session) to package",
      "POST",
      `/provider/service-packages/${packageId}/items`,
      {
        token: providerToken,
        body: {
          componentType: "STUDIO",
          resourceId: studioId,
          quantity: 1,
          stepOrder: 1,
          includedDurationMinutes: 120,
          includedChemicalQuantity: null,
          notes: "2-hour natural daylight portrait studio session",
        },
        expectedStatus: 201,
      },
    );

    const pkgItem2 = await req(
      sProvPkg,
      "Attach EQUIPMENT step #2 (Hasselblad 500C/M Kit) to package",
      "POST",
      `/provider/service-packages/${packageId}/items`,
      {
        token: providerToken,
        body: {
          componentType: "EQUIPMENT",
          resourceId: cameraId,
          quantity: 1,
          stepOrder: 2,
          includedDurationMinutes: 120,
          includedChemicalQuantity: null,
          notes: "Hasselblad 500C/M + 80mm Planar T* during studio shoot",
        },
        expectedStatus: 201,
      },
    );

    const pkgItem3 = await req(
      sProvPkg,
      "Attach DARKROOM step #3 (3h Silver Gelatin printing) to package",
      "POST",
      `/provider/service-packages/${packageId}/items`,
      {
        token: providerToken,
        body: {
          componentType: "DARKROOM",
          resourceId: darkroomId,
          quantity: 1,
          stepOrder: 3,
          includedDurationMinutes: 180,
          includedChemicalQuantity: null,
          notes: "3-hour wet darkroom developing & contact sheet printing",
        },
        expectedStatus: 201,
      },
    );

    const pkgItem4 = await req(
      sProvPkg,
      "Attach SERVICE step #4 (Noritsu 16-bit TIFF Scan) to package",
      "POST",
      `/provider/service-packages/${packageId}/items`,
      {
        token: providerToken,
        body: {
          componentType: "SERVICE",
          resourceId: serviceId,
          quantity: 1,
          stepOrder: 4,
          includedDurationMinutes: null,
          includedChemicalQuantity: null,
          notes: "1 roll 120mm archival 16-bit TIFF Noritsu scan",
        },
        expectedStatus: 201,
      },
    );

    await req(
      sProvPkg,
      "List all 4 workflow steps attached to Analog Service Package",
      "GET",
      `/provider/service-packages/${packageId}/items`,
      { token: providerToken, expectedStatus: 200 },
    );

    for (const [idx, pkgIt] of [pkgItem1, pkgItem2, pkgItem3, pkgItem4].entries()) {
      await req(
        sProvPkg,
        `Detach package workflow step #${idx + 1} (${pkgIt.data.componentType})`,
        "DELETE",
        `/provider/service-packages/${packageId}/items/${pkgIt.data.packageItemId}`,
        { token: providerToken, expectedStatus: 204 },
      );
    }

    // =========================================================================
    // 8. PROVIDER MAINTENANCE WORKFLOW (DARKROOM & CAMERA CLA)
    // =========================================================================
    const sProvMaint = "8. PROVIDER MAINTENANCE & CLA CALIBRATION";

    await req(
      sProvMaint,
      "List Provider maintenance schedules",
      "GET",
      "/provider/maintenance?page=1&pageSize=20",
      { token: providerToken, expectedStatus: 200 },
    );

    await req(
      sProvMaint,
      "Validate scheduling maintenance on ACTIVE space returns 409 guard",
      "POST",
      "/provider/maintenance",
      {
        token: providerToken,
        body: {
          spaceId: darkroomId,
          maintenanceDate: new Date().toISOString(),
          description: "Enlarger negative stage alignment check",
          status: "SCHEDULED",
          cost: 300000,
        },
        expectedStatus: 409,
      },
    );

    // Set darkroom INACTIVE -> run full SCHEDULED -> IN_PROGRESS -> COMPLETED -> DELETE maintenance lifecycle
    const darkroomDetail = await req(
      sProvMaint,
      "Get Darkroom details prior to maintenance window",
      "GET",
      `/provider/spaces/${darkroomId}`,
      { token: providerToken, expectedStatus: 200 },
    );

    await req(
      sProvMaint,
      "Set Darkroom INACTIVE prior to scheduled enlarger optical alignment",
      "PUT",
      `/provider/spaces/${darkroomId}`,
      {
        token: providerToken,
        body: {
          name: darkroomDetail.data.name,
          type: "DARKROOM",
          description: darkroomDetail.data.description,
          address: darkroomDetail.data.address,
          city: darkroomDetail.data.city,
          district: darkroomDetail.data.district,
          capacity: darkroomDetail.data.capacity,
          hourlyRate: darkroomDetail.data.hourlyRate,
          minBookingHours: darkroomDetail.data.minBookingHours,
          securityDeposit: darkroomDetail.data.securityDeposit,
          cleaningFee: darkroomDetail.data.cleaningFee,
          status: "INACTIVE",
          conditionStatus: "GOOD",
          statusNote: "Scheduled enlarger condenser alignment & door light-seal check",
          details: darkroomDetail.data.details,
        },
        expectedStatus: 200,
      },
    );

    const maintStartIso = new Date(Date.now() - 1800_000).toISOString();
    const createdMaint = await req(
      sProvMaint,
      "Schedule Darkroom enlarger alignment & safelight inspection",
      "POST",
      "/provider/maintenance",
      {
        token: providerToken,
        body: {
          spaceId: darkroomId,
          maintenanceDate: maintStartIso,
          description:
            "Quarterly 4x5 condenser enlarger parallel alignment and door light-trap seal inspection",
          repairNote: "Check lens stage parallelism with laser alignment tool",
          status: "SCHEDULED",
          cost: 450000,
        },
        expectedStatus: 201,
      },
    );
    const maintId = createdMaint.data.maintenanceId;

    await req(
      sProvMaint,
      "Get Darkroom maintenance log detail by ID",
      "GET",
      `/provider/maintenance/${maintId}`,
      { token: providerToken, expectedStatus: 200 },
    );

    await req(
      sProvMaint,
      "Transition Darkroom maintenance to IN_PROGRESS",
      "PUT",
      `/provider/maintenance/${maintId}`,
      {
        token: providerToken,
        body: {
          maintenanceDate: createdMaint.data.maintenanceDate,
          completedAt: null,
          description:
            "Quarterly 4x5 condenser enlarger parallel alignment and door light-trap seal inspection",
          repairNote: "Adjusting negative carrier stage screws and testing safelight fog threshold",
          status: "IN_PROGRESS",
          cost: 450000,
        },
        expectedStatus: 200,
      },
    );

    await req(
      sProvMaint,
      "Complete Darkroom maintenance (completedAt >= maintenanceDate)",
      "PUT",
      `/provider/maintenance/${maintId}`,
      {
        token: providerToken,
        body: {
          maintenanceDate: createdMaint.data.maintenanceDate,
          completedAt: new Date().toISOString(),
          description:
            "Quarterly 4x5 condenser enlarger parallel alignment and door light-trap seal inspection",
          repairNote: "Enlarger lens plane calibrated; 10-minute coin fog test passed with zero fogging.",
          status: "COMPLETED",
          cost: 480000,
        },
        expectedStatus: 200,
      },
    );

    await req(
      sProvMaint,
      "Delete completed temporary Darkroom maintenance log",
      "DELETE",
      `/provider/maintenance/${maintId}`,
      { token: providerToken, expectedStatus: 204 },
    );

    await req(
      sProvMaint,
      "Reactivate Darkroom to ACTIVE (GOOD) after enlarger alignment completion",
      "PUT",
      `/provider/spaces/${darkroomId}`,
      {
        token: providerToken,
        body: {
          name: darkroomDetail.data.name,
          type: "DARKROOM",
          description: darkroomDetail.data.description,
          address: darkroomDetail.data.address,
          city: darkroomDetail.data.city,
          district: darkroomDetail.data.district,
          capacity: darkroomDetail.data.capacity,
          hourlyRate: darkroomDetail.data.hourlyRate,
          minBookingHours: darkroomDetail.data.minBookingHours,
          securityDeposit: darkroomDetail.data.securityDeposit,
          cleaningFee: darkroomDetail.data.cleaningFee,
          status: "ACTIVE",
          conditionStatus: "GOOD",
          statusNote: "Enlarger alignment & safelight fog inspection passed",
          details: darkroomDetail.data.details,
        },
        expectedStatus: 200,
      },
    );

    // =========================================================================
    // 9. PROVIDER BOOKINGS, ALLOCATIONS & CUSTOMER REVIEWS
    // =========================================================================
    const sProvBk = "9. PROVIDER RESERVATIONS, ALLOCATIONS & REVIEWS";

    const provBookings = await req(
      sProvBk,
      "List Provider studio & darkroom reservations",
      "GET",
      "/provider/bookings?page=1&pageSize=10",
      { token: providerToken, expectedStatus: 200 },
    );

    if (provBookings.data?.items?.length > 0) {
      const bkId = provBookings.data.items[0].bookingId;
      await req(
        sProvBk,
        "Get Provider reservation detail by ID",
        "GET",
        `/provider/bookings/${bkId}`,
        { token: providerToken, expectedStatus: 200 },
      );
      await req(
        sProvBk,
        "List resource schedule allocations for reservation",
        "GET",
        `/provider/bookings/${bkId}/allocations`,
        { token: providerToken, expectedStatus: 200 },
      );
    }

    await req(
      sProvBk,
      "Verify Provider reallocation contract returns 404 for unknown schedule",
      "PATCH",
      `/provider/bookings/${DUMMY_ID}/allocations/${DUMMY_ID}`,
      {
        token: providerToken,
        body: { availabilityId: DUMMY_ID },
        expectedStatus: 404,
      },
    );

    await req(
      sProvBk,
      "Verify Provider booking check-in contract returns 404 for unknown booking",
      "POST",
      `/provider/bookings/${DUMMY_ID}/check-in`,
      { token: providerToken, expectedStatus: [400, 404, 409] },
    );

    await req(
      sProvBk,
      "Verify Provider booking check-out contract returns 404 for unknown booking",
      "POST",
      `/provider/bookings/${DUMMY_ID}/check-out`,
      { token: providerToken, expectedStatus: [400, 404, 409] },
    );

    await req(
      sProvBk,
      "Verify Provider booking mark No-Show contract",
      "PATCH",
      `/provider/bookings/${DUMMY_ID}/no-show`,
      {
        token: providerToken,
        body: { staffNote: "Photographer did not arrive within 30-minute darkroom grace window." },
        expectedStatus: [400, 404, 409],
      },
    );

    const provReviews = await req(
      sProvBk,
      "List customer reviews for Provider spaces (ProviderReviewPageResponseDTO)",
      "GET",
      "/provider/reviews?page=1&pageSize=10",
      { token: providerToken, expectedStatus: 200 },
    );

    if (provReviews.data?.items?.length > 0) {
      const rev = provReviews.data.items[0];
      await req(
        sProvBk,
        "Submit or preserve Provider reply to photographer review",
        "PUT",
        `/provider/reviews/${rev.reviewId}/reply`,
        {
          token: providerToken,
          body: {
            reply:
              rev.providerReply ||
              "Thank you for developing and shooting with our analog lab! Happy shooting on your next roll.",
          },
          expectedStatus: 200,
        },
      );
    } else {
      await req(
        sProvBk,
        "Verify Provider review reply contract returns 404 for unknown review",
        "PUT",
        `/provider/reviews/${DUMMY_ID}/reply`,
        {
          token: providerToken,
          body: { reply: "Thank you for visiting our darkroom!" },
          expectedStatus: 404,
        },
      );
    }

    // =========================================================================
    // 10. ANALOG PHOTOGRAPHY COMMUNITY & ADMIN CONTENT MODERATION
    // =========================================================================
    const sComm = "10. FILM COMMUNITY POSTS, COMMENTS & MODERATION";

    await req(
      sComm,
      "List public film photography community discussions",
      "GET",
      "/community/posts?page=1&pageSize=10",
      { token: providerToken, expectedStatus: 200 },
    );

    await req(
      sComm,
      "List Provider's own community posts",
      "GET",
      "/community/posts/mine?page=1&pageSize=10",
      { token: providerToken, expectedStatus: 200 },
    );

    const uploadedPostImg = await req(
      sComm,
      "Upload contact-sheet sample image for community post",
      "POST",
      "/community/posts/images/upload",
      {
        token: providerToken,
        formData: makePngForm("ilford-hp5-contact-sheet.png"),
        formLabel: "file=ilford-hp5-contact-sheet.png",
        expectedStatus: [200, 201],
      },
    );

    const createdPost = await req(
      sComm,
      "Publish darkroom technique post (Pushing Ilford HP5+ 400 to EI 1600)",
      "POST",
      "/community/posts",
      {
        token: providerToken,
        body: {
          title: `Pushing Ilford HP5 Plus 400 to EI 1600 in Kodak D-76 (${suffix})`,
          content:
            "Lab notes from developing 120 Ilford HP5+ shot during night street sessions in District 1: D-76 stock at 20C for 13m30s with 4 gentle inversions every 60s.",
          category: "DARKROOM_TECHNIQUE",
          images: uploadedPostImg.data?.imageUrl
            ? [
                {
                  imageUrl: uploadedPostImg.data.imageUrl,
                  caption: "120 contact sheet strip on silver gelatin RC paper",
                  displayOrder: 0,
                },
              ]
            : [],
        },
        expectedStatus: 201,
      },
    );
    const postId = createdPost.data.postId;

    await req(
      sComm,
      "Get community post detail by ID",
      "GET",
      `/community/posts/${postId}`,
      { token: providerToken, expectedStatus: 200 },
    );

    await req(
      sComm,
      "Update community post with Microphen contrast comparison",
      "PUT",
      `/community/posts/${postId}`,
      {
        token: providerToken,
        body: {
          title: `Pushing Ilford HP5 Plus 400 to EI 1600: D-76 vs Microphen (${suffix})`,
          content:
            "Updated darkroom notes comparing shadow speed and highlight grain between Kodak D-76 stock and Ilford Microphen 1+1.",
          category: "DARKROOM_TECHNIQUE",
          images: [],
        },
        expectedStatus: 200,
      },
    );

    await req(
      sComm,
      "Like film community post",
      "PUT",
      `/community/posts/${postId}/like`,
      { token: providerToken, expectedStatus: [200, 204] },
    );

    await req(
      sComm,
      "Unlike film community post",
      "DELETE",
      `/community/posts/${postId}/like`,
      { token: providerToken, expectedStatus: [200, 204] },
    );

    const createdComment = await req(
      sComm,
      "Add darkroom discussion comment on community post",
      "POST",
      `/community/posts/${postId}/comments`,
      {
        token: providerToken,
        body: {
          content:
            "At EI 1600, semi-stand agitation in Rodinal 1+100 for 60 minutes also holds street-lamp highlights nicely!",
        },
        expectedStatus: 201,
      },
    );
    const commentId = createdComment.data.commentId;

    await req(
      sComm,
      "List comments on community post",
      "GET",
      `/community/posts/${postId}/comments?page=1&pageSize=10`,
      { token: providerToken, expectedStatus: 200 },
    );

    await req(
      sComm,
      "Update comment on community post",
      "PUT",
      `/community/posts/${postId}/comments/${commentId}`,
      {
        token: providerToken,
        body: {
          content:
            "Tested both: Microphen 1+1 gives about 1/3 stop better shadow detail than D-76 at EI 1600.",
        },
        expectedStatus: 200,
      },
    );

    await req(
      sComm,
      "Delete comment from community post",
      "DELETE",
      `/community/posts/${postId}/comments/${commentId}`,
      { token: providerToken, expectedStatus: [200, 204] },
    );

    // Admin moderates the community post before cleanup
    await req(
      sComm,
      "Admin moderate community post status -> HIDDEN",
      "PATCH",
      `/admin/content/community-posts/${postId}/status`,
      { token: adminToken, body: { status: "HIDDEN" }, expectedStatus: 200 },
    );

    await req(
      sComm,
      "Admin restore community post status -> PUBLISHED",
      "PATCH",
      `/admin/content/community-posts/${postId}/status`,
      { token: adminToken, body: { status: "PUBLISHED" }, expectedStatus: 200 },
    );

    await req(
      sComm,
      "Delete temporary community post",
      "DELETE",
      `/community/posts/${postId}`,
      { token: providerToken, expectedStatus: [200, 204] },
    );

    // =========================================================================
    // 11. ADMIN CORE WORKFLOWS (DASHBOARD, USERS, PROVIDERS & SPACES)
    // =========================================================================
    const sAdminCore = "11. ADMIN CORE (DASHBOARD, USERS, PROVIDERS, SPACES)";

    await req(
      sAdminCore,
      "Get Admin platform dashboard statistics",
      "GET",
      "/admin/dashboard",
      { token: adminToken, expectedStatus: 200 },
    );

    await req(
      sAdminCore,
      "List Admin users filtered by role & pagination",
      "GET",
      "/admin/users?page=1&pageSize=20",
      { token: adminToken, expectedStatus: 200 },
    );

    // Clean up PENDING provider & expert accounts from Section 1 (keep regPhotog until Section 13 catalog verification)
    if (regProv.data?.userId) {
      await req(
        sAdminCore,
        "Delete PENDING registered Da Lat Film Lab provider from Section 1",
        "DELETE",
        `/admin/providers/${regProv.data.userId}`,
        { token: adminToken, expectedStatus: [200, 204] },
      );
    }
    if (regExpert.data?.userId) {
      await req(
        sAdminCore,
        `Delete registered EXPERT test account (${regExpert.data.username})`,
        "DELETE",
        `/admin/users/${regExpert.data.userId}`,
        { token: adminToken, expectedStatus: [200, 204] },
      );
    }

    const adminCreatedUser = await req(
      sAdminCore,
      "Create Analog Film Photographer account via Admin Users API",
      "POST",
      "/admin/users",
      {
        token: adminToken,
        body: {
          fullName: `Lan Anh Medium Format Photographer ${suffix}`,
          username: `lananh_120film_${suffix}`,
          email: `lananh.120film.${suffix}@saigonfilmlab.vn`,
          password: "AnalogFilm2026!",
          role: "PHOTOGRAPHER",
          status: "ACTIVE",
        },
        expectedStatus: 201,
      },
    );
    const managedUserId = adminCreatedUser.data.userId;

    await req(
      sAdminCore,
      "Get Admin user profile details by ID",
      "GET",
      `/admin/users/${managedUserId}`,
      { token: adminToken, expectedStatus: 200 },
    );

    await req(
      sAdminCore,
      "Promote user role from PHOTOGRAPHER to Analog Camera EXPERT",
      "PUT",
      `/admin/users/${managedUserId}`,
      {
        token: adminToken,
        body: {
          fullName: `Lan Anh Vintage Camera Expert ${suffix}`,
          username: `lananh_120film_${suffix}`,
          email: `lananh.120film.${suffix}@saigonfilmlab.vn`,
          role: "EXPERT",
          status: "ACTIVE",
        },
        expectedStatus: 200,
      },
    );

    await req(
      sAdminCore,
      "Suspend Admin user status (ACTIVE -> INACTIVE)",
      "PATCH",
      `/admin/users/${managedUserId}/status`,
      { token: adminToken, body: { status: "INACTIVE" }, expectedStatus: 200 },
    );

    await req(
      sAdminCore,
      "Delete temporary Admin-created user account",
      "DELETE",
      `/admin/users/${managedUserId}`,
      { token: adminToken, expectedStatus: 204 },
    );

    // Admin Providers CRUD + Rejection validation + Approval
    await req(
      sAdminCore,
      "List Admin film lab & studio providers",
      "GET",
      "/admin/providers?page=1&pageSize=20",
      { token: adminToken, expectedStatus: 200 },
    );

    const adminCreatedProv = await req(
      sAdminCore,
      "Create Hanoi Old Quarter Silver Lab provider via Admin API",
      "POST",
      "/admin/providers",
      {
        token: adminToken,
        body: {
          fullName: `Bao Long Hanoi Film Lab ${suffix}`,
          username: `hanoi_silver_${suffix}`,
          email: `hanoi.silver.${suffix}@saigonfilmlab.vn`,
          password: "AnalogFilm2026!",
          businessName: `Hanoi Old Quarter Silver Lab ${suffix}`,
          description: "Traditional B&W darkroom, ECN-2 cinema film developing, and rangefinder rental.",
          address: "18 Hang Da, Hoan Kiem District, Hanoi",
          phone: "0912456789",
        },
        expectedStatus: 201,
      },
    );
    const managedProvId = adminCreatedProv.data.providerId;

    await req(
      sAdminCore,
      "Get Admin provider details by ID",
      "GET",
      `/admin/providers/${managedProvId}`,
      { token: adminToken, expectedStatus: 200 },
    );

    await req(
      sAdminCore,
      "Update Admin provider business profile & darkroom specialization",
      "PUT",
      `/admin/providers/${managedProvId}`,
      {
        token: adminToken,
        body: {
          businessName: `Hanoi Silver Halide & ECN-2 Lab ${suffix}`,
          description: "B&W, C-41, and ECN-2 motion-picture film processing lab & studio.",
          address: "18 Hang Da, Hoan Kiem District, Hanoi",
          phone: "0912456799",
        },
        expectedStatus: 200,
      },
    );

    await req(
      sAdminCore,
      "Validate rejecting provider WITHOUT rejectionReason returns 400",
      "PATCH",
      `/admin/providers/${managedProvId}/approval`,
      {
        token: adminToken,
        body: { approvalStatus: "REJECTED" },
        expectedStatus: 400,
      },
    );

    await req(
      sAdminCore,
      "Reject provider application with compliance reason",
      "PATCH",
      `/admin/providers/${managedProvId}/approval`,
      {
        token: adminToken,
        body: {
          approvalStatus: "REJECTED",
          rejectionReason:
            "Please upload chemical exhaust ventilation & silver-recovery disposal documentation.",
        },
        expectedStatus: 200,
      },
    );

    await req(
      sAdminCore,
      "Approve provider application after compliance verification",
      "PATCH",
      `/admin/providers/${managedProvId}/approval`,
      {
        token: adminToken,
        body: { approvalStatus: "APPROVED" },
        expectedStatus: 200,
      },
    );

    // Admin Spaces (List, Detail, Suspend/Reactivate on Provider studio, plus Admin Space CRUD)
    await req(
      sAdminCore,
      "List all creative spaces across platform as Admin",
      "GET",
      "/admin/spaces?page=1&pageSize=20",
      { token: adminToken, expectedStatus: 200 },
    );

    await req(
      sAdminCore,
      "Inspect Provider's Daylight Cyclorama Studio detail as Admin",
      "GET",
      `/admin/spaces/${studioId}`,
      { token: adminToken, expectedStatus: 200 },
    );

    await req(
      sAdminCore,
      "Admin suspend space status -> INACTIVE (community standards check)",
      "PATCH",
      `/admin/spaces/${studioId}/status`,
      { token: adminToken, body: { status: "INACTIVE" }, expectedStatus: 200 },
    );

    await req(
      sAdminCore,
      "Admin reactivate space status -> ACTIVE",
      "PATCH",
      `/admin/spaces/${studioId}/status`,
      { token: adminToken, body: { status: "ACTIVE" }, expectedStatus: 200 },
    );

    const adminCreatedSpace = await req(
      sAdminCore,
      "Create Hanoi B&W Wet Darkroom for approved provider via Admin Spaces API",
      "POST",
      "/admin/spaces",
      {
        token: adminToken,
        body: {
          providerId: managedProvId,
          name: `Hoan Kiem B&W Community Darkroom ${suffix}`,
          type: "DARKROOM",
          description: "2-station B&W 35mm/120 community darkroom with Kaiser enlargers.",
          address: "18 Hang Da, Hoan Kiem District, Hanoi",
          city: "Hanoi",
          district: "Hoan Kiem",
          floorNumber: 2,
          hasElevator: false,
          capacity: 3,
          hourlyRate: 220000,
          minBookingHours: 2,
          securityDeposit: 200000,
          cleaningFee: 50000,
          conditionStatus: "GOOD",
          status: "INACTIVE",
          details: {
            lengthM: 4.2,
            widthM: 3.4,
            heightM: 2.8,
            supportedProcesses: "Black & White, Silver Gelatin RC & Fiber Printing",
            isTotalLightTight: true,
            enlargerStationCount: 2,
            hasTempControlledWater: true,
            chemicalPolicy: "INCLUDED",
          },
        },
        expectedStatus: 201,
      },
    );
    const adminSpaceId = adminCreatedSpace.data.spaceId;

    await req(
      sAdminCore,
      "Update Admin-created darkroom supported processes",
      "PUT",
      `/admin/spaces/${adminSpaceId}`,
      {
        token: adminToken,
        body: {
          providerId: managedProvId,
          name: `Hoan Kiem Silver Gelatin & Cyanotype Darkroom ${suffix}`,
          type: "DARKROOM",
          description: "Updated darkroom supporting B&W silver gelatin and UV cyanotype printing.",
          address: "18 Hang Da, Hoan Kiem District, Hanoi",
          city: "Hanoi",
          district: "Hoan Kiem",
          capacity: 4,
          hourlyRate: 240000,
          minBookingHours: 2,
          conditionStatus: "GOOD",
          status: "ACTIVE",
          details: {
            supportedProcesses: "Black & White, Silver Gelatin, Cyanotype Alternative Process",
          },
        },
        expectedStatus: 200,
      },
    );

    await req(
      sAdminCore,
      "Delete temporary Admin-created darkroom space",
      "DELETE",
      `/admin/spaces/${adminSpaceId}`,
      { token: adminToken, expectedStatus: 204 },
    );

    await req(
      sAdminCore,
      "Delete temporary Hanoi Silver Lab provider",
      "DELETE",
      `/admin/providers/${managedProvId}`,
      { token: adminToken, expectedStatus: 204 },
    );

    // =========================================================================
    // 12. ADMIN PLATFORM GOVERNANCE (BOOKINGS, CATEGORIES, CONTENT, FINANCE, DISPUTES, CONFIG, AI, REPORTS)
    // =========================================================================
    const sAdminPlat = "12. ADMIN GOVERNANCE, FINANCE, AI & SYSTEM REPORTS";

    const adminBookings = await req(
      sAdminPlat,
      "List platform bookings as Admin",
      "GET",
      "/admin/bookings?page=1&pageSize=10",
      { token: adminToken, expectedStatus: 200 },
    );
    if (adminBookings.data?.items?.length > 0) {
      await req(
        sAdminPlat,
        "Get Admin booking detail with equipment & payment breakdown",
        "GET",
        `/admin/bookings/${adminBookings.data.items[0].bookingId}`,
        { token: adminToken, expectedStatus: 200 },
      );
    }

    await req(
      sAdminPlat,
      "Verify Admin booking mark No-Show contract",
      "PATCH",
      `/admin/bookings/${DUMMY_ID}/no-show`,
      {
        token: adminToken,
        body: { staffNote: "Verified studio no-show policy threshold" },
        expectedStatus: [400, 404, 409],
      },
    );

    // Admin Categories CRUD
    await req(
      sAdminPlat,
      "List platform taxonomy categories",
      "GET",
      "/admin/categories?page=1&pageSize=20",
      { token: adminToken, expectedStatus: 200 },
    );

    const createdCat = await req(
      sAdminPlat,
      "Create Large Format 4x5 & 8x10 View Cameras equipment category",
      "POST",
      "/admin/categories",
      {
        token: adminToken,
        body: {
          categoryType: "EQUIPMENT",
          slug: `large-format-view-cameras-${suffix}`,
          name: `Large Format 4x5 & 8x10 View Cameras ${suffix}`,
          description:
            "Monorail and folding field sheet-film cameras, bellows, film holders, and large-format lenses.",
          displayOrder: 95,
          status: "ACTIVE",
        },
        expectedStatus: 201,
      },
    );
    const catId = createdCat.data.categoryId;

    await req(
      sAdminPlat,
      "Get category details by ID",
      "GET",
      `/admin/categories/${catId}`,
      { token: adminToken, expectedStatus: 200 },
    );

    await req(
      sAdminPlat,
      "Update Large Format equipment category description",
      "PUT",
      `/admin/categories/${catId}`,
      {
        token: adminToken,
        body: {
          categoryType: "EQUIPMENT",
          slug: `large-format-view-cameras-${suffix}`,
          name: `Large Format Sheet-Film Cameras ${suffix}`,
          description: "4x5, 5x7, and 8x10 view cameras, Graflok backs, and Copal-shutter lenses.",
          displayOrder: 94,
          status: "ACTIVE",
        },
        expectedStatus: 200,
      },
    );

    await req(
      sAdminPlat,
      "Toggle category status -> INACTIVE",
      "PATCH",
      `/admin/categories/${catId}/status`,
      { token: adminToken, body: { status: "INACTIVE" }, expectedStatus: 200 },
    );

    await req(
      sAdminPlat,
      "Delete temporary Large Format category",
      "DELETE",
      `/admin/categories/${catId}`,
      { token: adminToken, expectedStatus: 204 },
    );

    // Admin Content Moderation Lists
    const adminArticles = await req(
      sAdminPlat,
      "List expert film articles for Admin moderation",
      "GET",
      "/admin/content/articles?page=1&pageSize=10",
      { token: adminToken, expectedStatus: 200 },
    );
    if (adminArticles.data?.items?.length > 0) {
      const art = adminArticles.data.items[0];
      await req(
        sAdminPlat,
        "Verify Admin article moderation status update (preserving current status)",
        "PATCH",
        `/admin/content/articles/${art.articleId}/status`,
        {
          token: adminToken,
          body: { status: art.status || "PUBLISHED" },
          expectedStatus: 200,
        },
      );
    }

    await req(
      sAdminPlat,
      "List community posts for Admin moderation",
      "GET",
      "/admin/content/community-posts?page=1&pageSize=10",
      { token: adminToken, expectedStatus: 200 },
    );

    await req(
      sAdminPlat,
      "List space & equipment reviews for Admin moderation",
      "GET",
      "/admin/content/reviews?page=1&pageSize=10",
      { token: adminToken, expectedStatus: 200 },
    );

    await req(
      sAdminPlat,
      "Verify Admin delete review returns 404 for unknown review ID",
      "DELETE",
      `/admin/content/reviews/${DUMMY_ID}`,
      { token: adminToken, expectedStatus: 404 },
    );

    // Admin Transactions & Financial Summary
    const adminTxs = await req(
      sAdminPlat,
      "List platform payment & refund transactions",
      "GET",
      "/admin/transactions?page=1&pageSize=10",
      { token: adminToken, expectedStatus: 200 },
    );

    await req(
      sAdminPlat,
      "Get platform financial transaction volume summary",
      "GET",
      "/admin/transactions/summary",
      { token: adminToken, expectedStatus: 200 },
    );

    if (adminTxs.data?.items?.length > 0) {
      await req(
        sAdminPlat,
        "Get individual transaction detail by ID",
        "GET",
        `/admin/transactions/${adminTxs.data.items[0].transactionId}`,
        { token: adminToken, expectedStatus: 200 },
      );
    }

    // Admin Disputes
    const adminDisputes = await req(
      sAdminPlat,
      "List booking & equipment-damage disputes",
      "GET",
      "/admin/disputes?page=1&pageSize=10",
      { token: adminToken, expectedStatus: 200 },
    );
    if (adminDisputes.data?.items?.length > 0) {
      const dsp = adminDisputes.data.items[0];
      await req(
        sAdminPlat,
        "Get dispute detail by ID",
        "GET",
        `/admin/disputes/${dsp.disputeId}`,
        { token: adminToken, expectedStatus: 200 },
      );
      if (adminUserId) {
        await req(
          sAdminPlat,
          "Assign or preserve Admin assignee on dispute",
          "PATCH",
          `/admin/disputes/${dsp.disputeId}/assign`,
          {
            token: adminToken,
            body: { assignedAdminUserId: dsp.assignedAdminUserId || adminUserId },
            expectedStatus: 200,
          },
        );
      }
    } else {
      await req(
        sAdminPlat,
        "Verify dispute detail returns 404 for unknown dispute ID",
        "GET",
        `/admin/disputes/${DUMMY_ID}`,
        { token: adminToken, expectedStatus: 404 },
      );
    }

    // Admin Configurations CRUD
    await req(
      sAdminPlat,
      "List system & booking configurations",
      "GET",
      "/admin/configurations",
      { token: adminToken, expectedStatus: 200 },
    );

    const cfgKey = `darkroom_deposit_hold_minutes_${suffix}`;
    await req(
      sAdminPlat,
      "Upsert booking deposit hold window configuration",
      "PUT",
      `/admin/configurations/${cfgKey}`,
      {
        token: adminToken,
        body: {
          configGroup: "BOOKING",
          configValue: { holdMinutes: 15, requireDepositForDarkroom: true },
          description: "Minutes a darkroom slot is held awaiting VNPay deposit confirmation",
        },
        expectedStatus: 200,
      },
    );

    await req(
      sAdminPlat,
      "Get configuration by key",
      "GET",
      `/admin/configurations/${cfgKey}`,
      { token: adminToken, expectedStatus: 200 },
    );

    await req(
      sAdminPlat,
      "Delete temporary configuration key",
      "DELETE",
      `/admin/configurations/${cfgKey}`,
      { token: adminToken, expectedStatus: 204 },
    );

    // Admin AI Management & System Reports
    await req(
      sAdminPlat,
      "Get Admin AI services overview (Gemini photography assistant & restoration)",
      "GET",
      "/admin/ai/overview",
      { token: adminToken, expectedStatus: 200 },
    );

    await req(
      sAdminPlat,
      "List AI film photo restoration jobs",
      "GET",
      "/admin/ai/restoration-jobs?page=1&pageSize=10",
      { token: adminToken, expectedStatus: 200 },
    );

    await req(
      sAdminPlat,
      "Get Admin system operational & revenue report overview",
      "GET",
      `/admin/reports/overview?fromDate=${dateOffsetStr(-30)}&toDate=${dateOffsetStr(0)}`,
      { token: adminToken, expectedStatus: 200 },
    );

    // =========================================================================
    // 13. PHOTOGRAPHER ANALOG SPACE & ARTICLE CATALOG DISCOVERY
    // =========================================================================
    const sCatalog = "13. PHOTOGRAPHER SPACE & ARTICLE CATALOG DISCOVERY";

    const photogLogin = await req(
      sCatalog,
      "Sign in as registered 35mm Film Photographer to verify catalog discovery",
      "POST",
      "/auth/login",
      {
        body: {
          username: `quanghuy_35mm_${suffix}`,
          password: "AnalogFilm2026!",
        },
        expectedStatus: 200,
      },
    );
    const photogToken = photogLogin.data.token;

    await req(
      sCatalog,
      "Browse analog photography studios catalog as Photographer",
      "GET",
      "/photographer/studios?page=1&pageSize=10",
      { token: photogToken, expectedStatus: 200 },
    );

    await req(
      sCatalog,
      "Browse wet darkrooms catalog as Photographer",
      "GET",
      "/photographer/darkrooms?page=1&pageSize=10",
      { token: photogToken, expectedStatus: 200 },
    );

    await req(
      sCatalog,
      "Search & filter creative spaces in Ho Chi Minh City",
      "GET",
      "/photographer/spaces/search?city=Ho%20Chi%20Minh%20City&page=1&pageSize=10",
      { token: photogToken, expectedStatus: 200 },
    );

    await req(
      sCatalog,
      "Inspect availability slots of Provider's Daylight Cyclorama Studio as Photographer",
      "GET",
      `/photographer/spaces/${studioId}/availability?fromDate=${dateOffsetStr(1)}&toDate=${dateOffsetStr(35)}`,
      { token: photogToken, expectedStatus: 200 },
    );

    await req(
      sCatalog,
      "Inspect assigned equipment on Daylight Cyclorama Studio as Photographer",
      "GET",
      `/photographer/spaces/${studioId}/equipment`,
      { token: photogToken, expectedStatus: 200 },
    );

    await req(
      sCatalog,
      "Inspect assigned chemicals on Silver Gelatin Darkroom as Photographer",
      "GET",
      `/photographer/darkrooms/${darkroomId}/chemicals`,
      { token: photogToken, expectedStatus: 200 },
    );

    await req(
      sCatalog,
      "Browse published expert film photography articles",
      "GET",
      "/articles?page=1&pageSize=10",
      { token: photogToken, expectedStatus: 200 },
    );

    await req(
      sCatalog,
      "Browse upcoming analog photography & darkroom workshops",
      "GET",
      "/photographer/workshops?page=1&pageSize=10",
      { token: photogToken, expectedStatus: 200 },
    );

    // =========================================================================
    // 14. ORDERED TEARDOWN & ZERO-LEFTOVER CLEANUP
    // =========================================================================
    const sCleanup = "14. TEARDOWN & ZERO-LEFTOVER DATABASE CLEANUP";

    if (regPhotog.data?.userId) {
      await req(
        sCleanup,
        `Delete registered PHOTOGRAPHER test account (${regPhotog.data.username})`,
        "DELETE",
        `/admin/users/${regPhotog.data.userId}`,
        { token: adminToken, expectedStatus: [200, 204] },
      );
    }

    await req(
      sCleanup,
      "Delete temporary Analog Shoot-to-Print Service Package",
      "DELETE",
      `/provider/service-packages/${packageId}`,
      { token: providerToken, expectedStatus: 204 },
    );

    await req(
      sCleanup,
      "Delete temporary Noritsu HS-1800 Film Scanning service",
      "DELETE",
      `/provider/services/${serviceId}`,
      { token: providerToken, expectedStatus: 204 },
    );

    await req(
      sCleanup,
      "Unassign Kodak Photo-Flo 200 from Silver Gelatin Darkroom before deletion",
      "DELETE",
      `/provider/chemicals/${chemId}/darkrooms/${darkroomId}`,
      { token: providerToken, expectedStatus: 204 },
    );

    await req(
      sCleanup,
      "Delete temporary Kodak Photo-Flo 200 chemical",
      "DELETE",
      `/provider/chemicals/${chemId}`,
      { token: providerToken, expectedStatus: 204 },
    );

    await req(
      sCleanup,
      "Unassign Hasselblad 500C/M unit from Daylight Studio before deletion",
      "DELETE",
      `/provider/equipment/${cameraId}/units/${cameraUnitId}/spaces/${studioId}`,
      { token: providerToken, expectedStatus: 204 },
    );

    await req(
      sCleanup,
      "Delete temporary Hasselblad 500C/M equipment",
      "DELETE",
      `/provider/equipment/${cameraId}`,
      { token: providerToken, expectedStatus: 204 },
    );

    await req(
      sCleanup,
      "Delete temporary studio availability slot before removing studio",
      "DELETE",
      `/provider/spaces/${studioId}/availability/${spaceSlotId}`,
      { token: providerToken, expectedStatus: 204 },
    );

    await req(
      sCleanup,
      "Delete temporary Cho Lon Silver Gelatin & C-41 Darkroom",
      "DELETE",
      `/provider/spaces/${darkroomId}`,
      { token: providerToken, expectedStatus: 204 },
    );

    await req(
      sCleanup,
      "Delete temporary Saigon Daylight Cyclorama Studio",
      "DELETE",
      `/provider/spaces/${studioId}`,
      { token: providerToken, expectedStatus: 204 },
    );

    writeLogFiles(runStartedAt);
    console.log("\nALL LIVE API TESTS PASSED SUCCESSFULLY (ZERO LEFTOVER TEST DATA)!");
  } catch (err) {
    writeLogFiles(runStartedAt, err.message);
    console.error("\nAPI TEST FAILED:", err.message);
    process.exit(1);
  }
}

main();
