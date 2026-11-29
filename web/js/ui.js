
let undoAction = null;

// Replaces inline onerror="" attributes (blocked by the Content-Security-Policy): images that
// opt in with data-hide-on-error are hidden when they fail to load.
document.addEventListener("error", (event) => {
    const target = event.target;
    if (target instanceof HTMLImageElement && target.hasAttribute("data-hide-on-error")) {
        target.style.display = "none";
    }
}, true);
let undoTimer = null;

function setText() {
    document.documentElement.lang =
        currentLanguage;

    document.documentElement.dir =
        currentLanguage === "ar"
            ? "rtl"
            : "ltr";

    $$("[data-i18n]").forEach(
        (node) =>
        (node.textContent =
            t(node.dataset.i18n)),
    );

    $$("[data-i18n-placeholder]").forEach(
        (node) =>
        (node.placeholder =
            t(
                node.dataset
                    .i18nPlaceholder
            )),
    );

    // Online, the backup (full clinic export) is for head doctors only; the server enforces it.
    const backupBtn = $("#backupBtn");
    if (backupBtn) {
        backupBtn.style.display = window.AERODENT_ONLINE && !hasPermission("clinic_data.export") ? "none" : "";
    }
    const logoutBtn = $("#onlineLogoutBtn");
    if (logoutBtn) {
        logoutBtn.setAttribute("aria-label", t("logout"));
        logoutBtn.title = t("logout");
    }

    const loginLangBtn = $("#loginLangBtn");
    if (loginLangBtn) loginLangBtn.textContent = currentLanguage === "ar" ? "English" : "العربية";

    $("#langBtn").textContent =
        currentLanguage === "ar"
            ? "English"
            : "العربية";

    const isSuperAdmin = state.auth?.user?.role === "super_admin";
    document.body.classList.toggle("is-super-admin", isSuperAdmin);

    const userName = state.auth?.user?.name || state.settings.doctorName || "Dr. Hussein";
    $("#doctorName").textContent = userName;

    // Show actual clinic name from settings (loaded after login), fallback to Clinic #ID only while loading
    const rawClinicName = state.settings?.clinicName || "";
    const isPlaceholder = !rawClinicName
        || rawClinicName === "------ Dental Clinic"
        || /^Clinic #\d+$/.test(rawClinicName);
    $("#clinicName").textContent = isSuperAdmin
        ? t("superAdminPlatform")
        : (!isPlaceholder ? rawClinicName : (state.auth?.user ? `Clinic #${state.auth.user.clinic_id}` : "")) || t("appName");

    // Dynamic avatar initials
    const avatarEl = $(".avatar");
    if (avatarEl) {
        if (isSuperAdmin) {
            avatarEl.textContent = "SA";
            avatarEl.title = t("superAdminRole");
        } else {
            const parts = userName.trim().split(/\s+/);
            const initials = parts.length > 1
                ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
                : (parts[0].slice(0, 2)).toUpperCase();
            avatarEl.textContent = initials || "DR";
            avatarEl.title = userName;
        }
    }

    // Role badge under clinic name
    let roleBadgeEl = $("#userRoleBadge");
    if (!roleBadgeEl) {
        roleBadgeEl = document.createElement("span");
        roleBadgeEl.id = "userRoleBadge";
        roleBadgeEl.className = "user-role-badge";
        const profileBox = $("#doctorName")?.parentElement;
        if (profileBox) {
            profileBox.appendChild(roleBadgeEl);
        }
    }
    if (roleBadgeEl) {
        const userRole = state.auth?.user?.role;
        if (isSuperAdmin) {
            roleBadgeEl.textContent = `👑 ${t("superAdminRole")}`;
            roleBadgeEl.className = "user-role-badge badge-role-admin";
        } else if (userRole === "head_doctor") {
            roleBadgeEl.textContent = `🩺 ${t("headDoctorRole")}`;
            roleBadgeEl.className = "user-role-badge badge-role-head";
        } else if (userRole === "doctor") {
            roleBadgeEl.textContent = `👨‍⚕️ ${t("doctorRole")}`;
            roleBadgeEl.className = "user-role-badge badge-role-doctor";
        } else if (userRole === "secretary") {
            roleBadgeEl.textContent = `📋 ${t("secretaryRole")}`;
            roleBadgeEl.className = "user-role-badge badge-role-secretary";
        } else {
            roleBadgeEl.textContent = `👨‍⚕️ ${t("doctorRole")}`;
            roleBadgeEl.className = "user-role-badge badge-role-doctor";
        }
    }

    const collapsed =
        document.body.classList.contains(
            "sidebar-collapsed",
        );

    $("#sidebarToggle").setAttribute(
        "aria-label",
        collapsed
            ? t("sidebarExpand")
            : t("sidebarCollapse"),
    );

    $("#sidebarToggle").setAttribute(
        "aria-expanded",
        String(!collapsed),
    );

    // Update status indicator based on online/offline mode
    const statusMode = $("#statusMode");
    if (statusMode) {
        statusMode.textContent = isSuperAdmin
            ? t("superAdminRole")
            : window.AERODENT_ONLINE ? t("savedOnline") : t("savedLocal");
    }
}

function renderNav() {
    const isSuperAdmin = state.auth?.user?.role === "super_admin";
    let navItems;

    if (isSuperAdmin) {
        navItems = SUPER_ADMIN_NAV;
    } else {
        navItems = NAV.filter(([id]) => {
            // Settings is shown to every clinic role: users without clinic-settings access still
            // get their own security section there (password, active sessions).
            // Inventory is an online, server-authoritative module; offline mode has no inventory store.
            if (id === "inventory" && (!window.AERODENT_ONLINE || !hasPermission("inventory.read"))) {
                return false;
            }
            return true;
        });
    }

    $("#nav").innerHTML =
        navItems.map(
            ([id, icon, key]) =>
                `<button class="nav-item ${(state.view === id || (id === "settings" && state.view === "audit_logs"))
                    ? "active"
                    : ""
                }" data-view="${id}">
                    <span class="nav-icon">
                        ${icon}
                    </span>
                    <span data-i18n="${key}">
                        ${t(key)}
                    </span>
                </button>`,
        ).join("");

    $$(".nav-item").forEach(
        (button) => {
            button.onclick = () => navigateTo(button.dataset.view);
        },
    );
}

// Single source of truth for "which data does this view need". Every navigation path
// (sidebar, dashboard shortcuts, command palette) goes through here so no view is shown stale.
async function loadViewData(view) {
    if (!window.AERODENT_ONLINE) return;
    if (state.auth?.user?.role === "super_admin") {
        if (view === "admin_overview") {
            await loadAdminMetrics();
            await loadAdminClinics();
        } else if (view === "admin_clinics") {
            await loadAdminClinics(state.adminSearch, state.adminStatusFilter);
        } else if (view === "admin_users") {
            await loadAdminClinics();
            await loadAdminUsers(
                state.adminUserClinicFilter !== "all" ? state.adminUserClinicFilter : null,
                state.adminUserRoleFilter,
                state.adminUserSearch,
            );
        } else if (view === "audit_logs" && typeof loadAuditLogs === "function") {
            await loadAuditLogs();
        }
        return;
    }
    if (view === "dashboard") {
        await Promise.all([
            loadOnlineDashboard(),
            typeof loadRecallList === "function" ? loadRecallList() : null,
        ]);
    } else if (view === "treatments" && state.selectedPatient) {
        state.treatmentPage = 1;
        state.treatmentError = "";
        state.invoicePage = 1;
        state.invoiceError = "";
        await loadOnlineTreatments();
        await loadOnlineInvoices();
    } else if (view === "treatmentPlan" && state.selectedPatient) {
        state.treatmentPlanPage = 1;
        state.treatmentPlanError = "";
        await loadOnlineTreatmentPlans();
    } else if (view === "appointments") {
        await loadOnlineAppointments();
    } else if (view === "prescriptions" && state.selectedPatient) {
        state.prescriptionPage = 1;
        state.prescriptionError = "";
        await loadOnlinePrescriptions();
    } else if (view === "xrays" && state.selectedPatient) {
        state.xrayPage = 1;
        state.xrayError = "";
        await loadOnlineXrays();
    } else if (view === "odontogram" && state.selectedPatient) {
        await loadOnlineOdontogram();
    } else if (view === "settings") {
        await ensureCountries();
        if (hasPermission("clinic_settings.read")) await loadOnlineSettings();
        if (hasPermission("staff.read") && !window.AERODENT_STANDALONE) await loadOnlineStaff();
        if (typeof loadActiveSessions === "function" && !window.AERODENT_STANDALONE) await loadActiveSessions();
    } else if (view === "hr") {
        if (typeof loadOnlineHRData === "function") await loadOnlineHRData();
    } else if (view === "inventory") {
        if (typeof loadInventoryView === "function") await loadInventoryView();
    } else if (view === "audit_logs") {
        if (typeof loadAuditLogs === "function") await loadAuditLogs();
    }
}

async function navigateTo(view) {
    state.view = view;
    await loadViewData(view);
    render();
}

function render() {
    setText();
    renderNav();
    const isSuperAdmin = state.auth?.user?.role === "super_admin";
    const activeNavList = isSuperAdmin ? SUPER_ADMIN_NAV : NAV;
    const section = activeNavList.find((item) => item[0] === state.view)
        || (state.view === "audit_logs" ? ["audit_logs", "📜", "auditLogs"] : null);
    $("#currentSection").textContent = section
        ? t(section[2]).toUpperCase()
        : isSuperAdmin ? "ADMIN" : "OVERVIEW";
    $("#selectedPatientLabel").textContent =
        (isSuperAdmin || state.view === "appointments" || state.view === "dashboard" || state.view === "settings" || state.view === "audit_logs" || state.view === "hr" || state.view === "inventory")
            ? ""
            : state.selectedPatient?.name || t("selectPatient");
    $(".page-heading h1").textContent = section ? t(section[2]) : isSuperAdmin ? t("adminOverview") : t("dashboard");
    const views = {
        dashboard: renderDashboard,
        odontogram: renderOdontogram,
        patients: renderPatients,
        treatments: renderTreatments,
        treatmentPlan: renderTreatmentPlans,
        appointments: renderAppointments,
        prescriptions: renderPrescriptions,
        xrays: renderXrays,
        settings: renderSettings,
        hr: typeof renderHR === "function" ? renderHR : () => "<div>HR</div>",
        inventory: typeof renderInventory === "function" ? renderInventory : () => `<div>${t("inventory")}</div>`,
        admin_overview: renderAdminOverview,
        admin_clinics: renderAdminClinics,
        admin_users: renderAdminUsers,
        audit_logs: typeof renderAuditLogs === "function" ? renderAuditLogs : () => `<div>${t("auditLogs")}</div>`,
    };
    const defaultView = isSuperAdmin ? renderAdminOverview : renderDashboard;
    $("#view").innerHTML = (views[state.view] || defaultView)();
    bindView();
}
function modal(title, body) {
    $("#modalContent").innerHTML = `<h2>${title}</h2>${body}`;
    $("#modal").classList.add("show");
}
function toast(message) {
    const node = document.createElement("div");
    node.className = "toast";
    node.textContent = message;
    document.body.append(node);
    setTimeout(() => node.remove(), 2400);
}
function showUndo(message, action) {
    clearTimeout(undoTimer);

    undoAction = action;

    const existingToast = document.querySelector(".undo-toast");

    if (existingToast) {
        existingToast.remove();
    }

    const node = document.createElement("div");

    node.className = "toast undo-toast";

    node.innerHTML = `
        <span>${esc(message)}</span>
        <button type="button" id="undoBtn">
            ${t("undo")}
        </button>
    `;

    document.body.append(node);

    $("#undoBtn").onclick = async () => {
        if (!undoAction) return;

        const actionToRun = undoAction;

        undoAction = null;

        clearTimeout(undoTimer);

        node.remove();

        try {
            await actionToRun();
        } catch (error) {
            console.error("Undo failed:", error);

            toast(
                t("unableUndo")
            );
        }
    };

    undoTimer = setTimeout(() => {
        undoAction = null;
        node.remove();
    }, 5000);
}

function getClinicPrintInfo(doctorId = null) {
    const rawClinic = state.settings?.clinicName || state.settings?.name || "";
    const isPlaceholderClinic = !rawClinic || rawClinic === "------ Dental Clinic" || /^Clinic #\d+$/.test(rawClinic);
    const clinicName = !isPlaceholderClinic
        ? rawClinic
        : (rawClinic && rawClinic !== "------ Dental Clinic"
            ? rawClinic
            : (state.auth?.user?.clinic_id ? `Clinic #${state.auth.user.clinic_id}` : t("appName")));

    let doctorName = "";
    if (doctorId) {
        const matched = (state.doctors || []).find((d) => d.id === doctorId)
            || (state.staff || []).find((d) => d.id === doctorId);
        if (matched?.name) doctorName = matched.name;
    }
    if (!doctorName) {
        if (state.auth?.user && (state.auth.user.role === "head_doctor" || state.auth.user.role === "doctor")) {
            doctorName = state.auth.user.name || "";
        } else if ((state.doctors || []).length) {
            doctorName = state.doctors[0].name || "";
        } else if (state.settings?.doctorName && state.settings.doctorName !== "Dr. ------") {
            doctorName = state.settings.doctorName;
        } else if (state.auth?.user?.name) {
            doctorName = state.auth.user.name;
        }
    }

    return {
        clinicName,
        doctorName,
        phone: state.settings?.phone || "",
        address: state.settings?.address || "",
    };
}

function renderPrintHeader({ docTitle, dateStr, doctorId = null, badgeText = "" } = {}) {
    const info = getClinicPrintInfo(doctorId);
    const contactParts = [info.phone, info.address].filter(Boolean).map(esc);
    return `
        <header class="print-doc-header">
            <div class="print-header-brand">
                <div class="print-brand-mark">
                    <img src="icons/icon-192.png" alt="AeroDent">
                </div>
                <div class="print-header-titles">
                    <span class="print-header-eyebrow">${esc(t("dentistryLabel"))}</span>
                    <h1 class="print-clinic-name">${esc(info.clinicName)}</h1>
                    ${info.doctorName ? `<p class="print-doctor-name"><span class="print-doctor-label">${esc(t("doctor"))}:</span> <strong>${esc(info.doctorName)}</strong></p>` : ""}
                    ${contactParts.length ? `<p class="print-clinic-contact">${contactParts.join(" · ")}</p>` : ""}
                </div>
            </div>
            <div class="print-header-meta">
                <div class="print-doc-badge">${esc(docTitle || t("invoice"))}</div>
                <div class="print-doc-date">${esc(t("date"))}: <strong>${esc(dateStr || today())}</strong></div>
                ${badgeText ? `<div class="print-doc-sub">${esc(badgeText)}</div>` : ""}
            </div>
        </header>
    `;
}

function renderPrintFooter(doctorId = null) {
    const info = getClinicPrintInfo(doctorId);
    return `
        <footer class="print-doc-footer">
            <div class="print-footer-sign">
                <div class="print-signature-box">
                    <span class="print-signature-line"></span>
                    <span class="print-signature-label">${esc(t("doctorSignature"))}${info.doctorName ? ` · ${esc(info.doctorName)}` : ""}</span>
                </div>
            </div>
            <div class="print-footer-brand">
                <div class="print-aerodent-mark">
                    <img src="icons/icon-192.png" alt="AeroDent">
                    <span>Made using <strong>AeroDent</strong></span>
                </div>
                <span class="print-aerodent-tagline">AeroDent · ${esc(t("tagline"))}</span>
            </div>
        </footer>
    `;
}









