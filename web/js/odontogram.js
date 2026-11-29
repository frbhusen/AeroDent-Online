const TOOTH_RANGES = {
    permanent: { min: 1, max: 32 },
    primary: { min: 1, max: 20 },
};

let onlineOdontogramRequest = 0;

function mapApiOdontogram(record, patientId) {
    return {
        ...record,
        patientId,
        toothNumber: record.tooth_number,
        toothMode: record.tooth_mode,
        createdBy: record.created_by,
        createdAt: record.created_at,
        updatedAt: record.updated_at,
    };
}

function selectedOdontogramPatient() {
    const patient = state.selectedPatient;
    return Number.isInteger(patient?.id) && patient.id > 0 ? patient : null;
}

function validTooth(mode, number) {
    const range = TOOTH_RANGES[mode];
    return Boolean(range && Number.isInteger(number) && number >= range.min && number <= range.max);
}

function currentToothIdentity() {
    const { toothMode, selectedTooth } = state;
    return validTooth(toothMode, selectedTooth)
        ? { toothMode, toothNumber: selectedTooth }
        : null;
}

function onlineOdontogramError(error) {
    if (error?.status === 0) return t("odontogramNetworkError");
    if (error?.status === 403) return t("readOnly");
    if (error?.status === 404) return t("odontogramUnavailable");
    if (error?.status === 400 || error?.status === 422) {
        return error.message || t("odontogramInvalid");
    }
    return error?.message || t("odontogramUnavailable");
}

function findOdontogramRecord(patientId, toothMode, toothNumber) {
    return state.odontograms.find(
        (item) => item.patientId === patientId
            && item.toothNumber === toothNumber
            && item.toothMode === toothMode,
    );
}

function removeOnlineOdontogram(patientId, toothMode, toothNumber) {
    state.odontograms = state.odontograms.filter(
        (item) => item.patientId !== patientId
            || item.toothNumber !== toothNumber
            || item.toothMode !== toothMode,
    );
}

function upsertOnlineOdontogram(record, patientId) {
    const mapped = mapApiOdontogram(record, patientId);
    const index = state.odontograms.findIndex(
        (item) => item.patientId === mapped.patientId
            && item.toothNumber === mapped.toothNumber
            && item.toothMode === mapped.toothMode,
    );
    if (index === -1) state.odontograms.push(mapped);
    else state.odontograms[index] = mapped;
}

function setOdontogramSaving(isSaving) {
    state.odontogramSaving = isSaving;
    $$("#toothActions .action-btn, #saveToothNote").forEach((element) => {
        element.disabled = isSaving;
    });
}

async function loadOnlineOdontogram() {
    if (!window.AERODENT_ONLINE) return;

    const requestId = ++onlineOdontogramRequest;
    const patient = selectedOdontogramPatient();
    if (!patient) {
        state.odontogramLoading = false;
        state.odontogramReadOnly = false;
        state.odontograms = [];
        state.odontogramError = "";
        render();
        return;
    }

    const patientId = patient.id;
    state.odontogramLoading = true;
    state.odontogramReadOnly = false;
    state.odontogramError = "";
    render();

    try {
        const response = await window.AERODENT_API.get(`/api/patients/${patientId}/odontogram`);
        if (requestId !== onlineOdontogramRequest || selectedOdontogramPatient()?.id !== patientId) return;
        state.odontograms = (response.data || []).map((record) => mapApiOdontogram(record, patientId));
        state.procedurePrices = response.meta?.procedure_prices || {};
        state.autoInvoice = response.meta?.auto_invoice !== false;
    } catch (error) {
        if (requestId !== onlineOdontogramRequest || selectedOdontogramPatient()?.id !== patientId) return;
        state.odontogramReadOnly = error.status === 403;
        state.odontogramError = onlineOdontogramError(error);
        if (error.status === 404) {
            state.odontograms = state.odontograms.filter((record) => record.patientId !== patientId);
        }
    } finally {
        if (requestId === onlineOdontogramRequest && selectedOdontogramPatient()?.id === patientId) {
            state.odontogramLoading = false;
            render();
        }
    }
}

const TOOTH_SHAPES = {
    incisor: `<svg class="tooth-shape" viewBox="0 0 40 56" xmlns="http://www.w3.org/2000/svg"><path d="M9 4 Q20 -1 31 4 L30 22 Q30 30 20 30 Q10 30 10 22 Z M14 30 Q13 42 17 52 Q20 55 23 52 Q27 42 26 30 Z"/></svg>`,
    canine: `<svg class="tooth-shape" viewBox="0 0 40 56" xmlns="http://www.w3.org/2000/svg"><path d="M20 1 L30 20 Q31 30 20 32 Q9 30 10 20 Z M14 32 Q12 44 17 53 Q20 56 23 53 Q28 44 26 32 Z"/></svg>`,
    premolar: `<svg class="tooth-shape" viewBox="0 0 40 56" xmlns="http://www.w3.org/2000/svg"><path d="M9 8 Q9 1 20 1 Q31 1 31 8 L30 18 Q26 24 20 22 Q14 24 10 18 Z M13 30 Q10 40 14 50 Q17 55 20 52 Q23 55 26 50 Q30 40 27 30 Z"/></svg>`,
    molar: `<svg class="tooth-shape" viewBox="0 0 40 56" xmlns="http://www.w3.org/2000/svg"><path d="M6 8 Q6 0 20 0 Q34 0 34 8 L33 20 Q30 26 24 24 Q20 27 16 24 Q10 26 7 20 Z M10 30 Q7 40 10 50 Q13 55 17 50 Q18 40 18 30 Z M22 30 Q22 40 23 50 Q27 55 30 50 Q33 40 30 30 Z"/></svg>`,
};

function toothShapeType(positionIndex, rowLength) {
    const distance = Math.abs(positionIndex - (rowLength / 2 - 0.5));
    if (rowLength >= 16) {
        if (distance < 2) return "incisor";
        if (distance < 3) return "canine";
        if (distance < 5) return "premolar";
        return "molar";
    }
    if (distance < 2) return "incisor";
    if (distance < 3) return "canine";
    return "molar";
}

function renderOdontogram() {
    const primary = state.toothMode === "primary";
    const patient = state.selectedPatient;
    const patientOptions = state.patients.map((item) => `<option value="${item.id}" ${item.id === patient?.id ? "selected" : ""}>${esc(item.name)} · ${esc(item.phone || "")}</option>`).join("");
    const status = !patient
        ? `<p class="muted">${t("noPatient")}</p>`
        : state.odontogramLoading
            ? `<p class="muted">${t("loading")}</p>`
            : state.odontogramError
                ? `<p class="login-error">${esc(state.odontogramError)}</p>`
                : "";
    return `<section class="card workspace-card"><div class="workspace-toolbar"><div><div class="eyebrow">${t("odontogram")}</div><h2>${patient ? esc(patient.name) : t("selectPatient")}</h2><div class="field odontogram-patient-picker"><label>${t("patient")}</label><select id="odontogramPatientSelect"><option value="">${t("selectPatient")}</option>${patientOptions}</select></div></div><div class="segmented"><button class="${!primary ? "active" : ""}" data-mode="permanent">${t("permanent")}</button><button class="${primary ? "active" : ""}" data-mode="primary">${t("primary")}</button></div></div><div class="odontogram-wrap ${primary ? "primary-odontogram" : ""}">${status}<div class="arch-title">${t("maxillary")}</div><div class="odontogram-direction-labels"><span class="right">${t("right")}</span><span class="left">${t("left")}</span></div>${archRow(upperNumbers(primary), t("right"), t("left"))}<div class="arch-title" style="margin-top:26px">${t("mandibular")}</div>${archRow(lowerNumbers(primary), t("right"), t("left"))}<div class="legend">${[["healthy", "healthy"], ["decay", "decay"], ["filling", "filling"], ["crown", "crown"], ["rct", "rct"], ["extract", "extract"], ["implant", "implant"]].map(([color, key]) => `<span><i style="background:var(--${color === "healthy" ? "surface" : color})"></i>${t(key)}</span>`).join("")}</div></div></section>`;
}

// International FDI (ISO 3950) tooth numbering and anatomical nomenclature.
// Internal tooth numbers remain 1..32 (permanent) and 1..20 (primary) for API & DB storage,
// while the UI displays FDI two-digit tooth numbers (11..48 permanent, 51..85 primary) and full anatomical names.
function toFdiTooth(mode, number) {
    const n = Number(number);
    if (!Number.isInteger(n)) return number;
    if (mode === "primary") {
        if (n >= 1 && n <= 5) return 56 - n;   // 1..5 (A..E) -> 55..51
        if (n >= 6 && n <= 10) return 55 + n;  // 6..10 (F..J) -> 61..65
        if (n >= 11 && n <= 15) return 86 - n; // 11..15 (K..O) -> 75..71
        if (n >= 16 && n <= 20) return 65 + n; // 16..20 (P..T) -> 81..85
        return n;
    }
    if (n >= 1 && n <= 8) return 19 - n;       // 1..8 -> 18..11 (Upper Right, Quadrant 1)
    if (n >= 9 && n <= 16) return 12 + n;      // 9..16 -> 21..28 (Upper Left, Quadrant 2)
    if (n >= 17 && n <= 24) return 55 - n;     // 17..24 -> 38..31 (Lower Left, Quadrant 3)
    if (n >= 25 && n <= 32) return 16 + n;     // 25..32 -> 41..48 (Lower Right, Quadrant 4)
    return n;
}

function primaryLetterToFdi(letter) {
    const code = String(letter || "").toUpperCase().charCodeAt(0) - 64;
    return code >= 1 && code <= 20 ? toFdiTooth("primary", code) : letter;
}

function toothAnatomyByFdi(fdiNumber) {
    const fdi = Number(fdiNumber);
    const quad = Math.floor(fdi / 10);
    const pos = fdi % 10;
    const isPrimary = quad >= 5 && quad <= 8;

    const permanentTypes = {
        1: ["toothTypeCentralIncisor", true],
        2: ["toothTypeLateralIncisor", true],
        3: ["toothTypeCanine", false],
        4: ["toothTypeFirstPremolar", false],
        5: ["toothTypeSecondPremolar", false],
        6: ["toothTypeFirstMolar", true],
        7: ["toothTypeSecondMolar", true],
        8: ["toothTypeThirdMolar", true],
    };
    const primaryTypes = {
        1: ["toothTypePrimaryCentralIncisor", true],
        2: ["toothTypePrimaryLateralIncisor", true],
        3: ["toothTypePrimaryCanine", false],
        4: ["toothTypePrimaryFirstMolar", true],
        5: ["toothTypePrimarySecondMolar", true],
    };

    const typeEntry = isPrimary ? primaryTypes[pos] : permanentTypes[pos];
    if (!typeEntry) return "";
    const [typeKey, isFem] = typeEntry;

    const quadMap = {
        1: isFem ? "quadMaxRightFem" : "quadMaxRight",
        2: isFem ? "quadMaxLeftFem" : "quadMaxLeft",
        3: isFem ? "quadMandLeftFem" : "quadMandLeft",
        4: isFem ? "quadMandRightFem" : "quadMandRight",
        5: isFem ? "quadMaxRightFem" : "quadMaxRight",
        6: isFem ? "quadMaxLeftFem" : "quadMaxLeft",
        7: isFem ? "quadMandLeftFem" : "quadMandLeft",
        8: isFem ? "quadMandRightFem" : "quadMandRight",
    };
    const quadKey = quadMap[quad];
    if (!quadKey) return t(typeKey);

    return currentLanguage === "ar"
        ? `${t(typeKey)} ${t(quadKey)}`
        : `${t(quadKey)} ${t(typeKey)}`;
}

function toothAnatomyName(mode, number) {
    const fdi = toFdiTooth(mode, number);
    return toothAnatomyByFdi(fdi);
}

function formatToothDisplay(number, mode = "permanent") {
    if (number === null || number === undefined || number === "") return "";
    return String(toFdiTooth(mode, number));
}

function fdiToothSelectOptions(selectedInternalNumber = null) {
    const selected = Number(selectedInternalNumber) || null;
    const order = [
        ...upperNumbers(false),
        ...lowerNumbers(false),
    ];
    return order.map((internalNum) => {
        const fdi = toFdiTooth("permanent", internalNum);
        const anatomy = toothAnatomyName("permanent", internalNum);
        const isSelected = selected === internalNum ? "selected" : "";
        return `<option value="${internalNum}" ${isSelected}>#${fdi} — ${esc(anatomy)}</option>`;
    }).join("");
}

// Viewed facing the patient: the patient's right is on the screen's left.
// Upper arch internal 1 -> 16 (FDI 18..11 | 21..28; primary 55..51 | 61..65);
// Lower arch internal 32 -> 17 (FDI 48..41 | 31..38; primary 85..81 | 71..75).
function upperNumbers(primary) {
    return Array.from({ length: primary ? 10 : 16 }, (_, index) => index + 1);
}

function lowerNumbers(primary) {
    return primary
        ? Array.from({ length: 10 }, (_, index) => 20 - index)
        : Array.from({ length: 16 }, (_, index) => 32 - index);
}

// One arch as two quadrants. Desktop shows them side by side; phones stack them.
function archRow(numbers, rightLabel, leftLabel) {
    const half = numbers.length / 2;
    const render = (slice, offset) => slice.map((number, index) => tooth(number, index + offset, numbers.length)).join("");
    return `<div class="teeth-row">
        <div class="teeth-quadrant" data-side="${esc(rightLabel)}">${render(numbers.slice(0, half), 0)}</div>
        <div class="teeth-quadrant" data-side="${esc(leftLabel)}">${render(numbers.slice(half), half)}</div>
    </div>`;
}

function tooth(number, positionIndex, rowLength) {
    const primary = state.toothMode === "primary";
    const patient = state.selectedPatient;
    const record = findOdontogramRecord(patient?.id, state.toothMode, number);
    const condition = record?.condition || "healthy";
    const fdi = toFdiTooth(state.toothMode, number);
    const anatomy = toothAnatomyName(state.toothMode, number);
    return `<button class="tooth ${primary ? "primary-tooth " : ""}${condition}" data-tooth="${number}" title="#${fdi} · ${esc(anatomy)}" ${patient ? "" : "disabled"}><span class="tooth-visual">${TOOTH_SHAPES[toothShapeType(positionIndex, rowLength)]}<span class="tooth-mark"></span></span><span class="tooth-label">${fdi}</span></button>`;
}

async function openTooth(number) {
    const patient = selectedOdontogramPatient();
    if (!patient || !validTooth(state.toothMode, number)) {
        toast(patient ? t("odontogramInvalid") : t("selectPatientFirst"));
        return;
    }
    state.selectedTooth = number;
    const record = findOdontogramRecord(patient.id, state.toothMode, number);
    const fdi = toFdiTooth(state.toothMode, number);
    $("#drawerTooth").textContent = `#${fdi}`;
    $("#drawerAnatomy").textContent = toothAnatomyName(state.toothMode, number);
    const readOnly = window.AERODENT_ONLINE
        && (!hasPermission("odontogram.update") || state.odontogramReadOnly);
    renderToothBilling(readOnly, record);
    if (readOnly) {
        $("#toothActions").innerHTML = `<p class="muted">${t("readOnly")}</p>`;
    } else {
        $("#toothActions").innerHTML = PROCEDURES.map(([key, label]) => `<button class="action-btn ${record?.condition === key ? "active" : ""}" data-procedure="${key}">${t(label)}</button>`).join("");
        $$(".action-btn").forEach((button) => (button.onclick = () => updateTooth(button.dataset.procedure)));
    }
    $("#toothNote").value = record?.notes || "";
    $("#toothNote").disabled = readOnly;
    $("#saveToothNote").hidden = readOnly;
    setOdontogramSaving(state.odontogramSaving);
    document.body.classList.add("drawer-open");
}

// Procedures that are billed automatically (online mode); mirrors BILLABLE_CONDITIONS in the backend.
const BILLABLE_PROCEDURES = ["filling", "crown", "rct", "extract", "implant"];

// Fee/invoice options for the next procedure. A blank fee means "use the clinic price list".
function renderToothBilling(readOnly, record) {
    const box = $("#toothBilling");
    if (!box) return;
    const canBill = window.AERODENT_ONLINE && !readOnly
        && hasPermission("treatments.create");
    if (!canBill) {
        box.hidden = true;
        box.innerHTML = "";
        return;
    }
    const prices = state.procedurePrices || {};
    const priceHint = BILLABLE_PROCEDURES
        .filter((key) => prices[key] !== undefined)
        .map((key) => `${t(key)}: ${money(prices[key])}`)
        .join(" · ");
    const canInvoice = hasPermission("invoices.create");
    const billing = BILLABLE_PROCEDURES.includes(record?.condition) ? record?.billing : null;
    const currentFee = billing
        ? `<div class="tooth-current-fee"><span>${t("toothCurrentFee")}: <b>${money(billing.fee)}</b></span>${billing.locked
            ? `<small class="muted">${t("toothFeeLocked")}</small>`
            : ""}</div>`
        : "";
    box.hidden = false;
    box.innerHTML = `
        ${currentFee}
        <div class="field">
            <label for="toothFee">${t("toothFeeLabel")}</label>
            <input type="number" id="toothFee" min="0" step="0.01" inputmode="decimal" placeholder="${t("toothFeePlaceholder")}">
            <small class="muted">${billing && !billing.locked ? `${t("toothFeeSaveHint")} · ` : ""}${priceHint ? esc(priceHint) : t("toothFeeNoPrices")}</small>
        </div>
        ${canInvoice ? `<label class="tooth-billing-check"><input type="checkbox" id="toothCreateInvoice" ${state.autoInvoice === false ? "" : "checked"}> ${t("toothCreateInvoice")}</label>` : ""}
    `;
}

function toothBillingPayload(condition) {
    if (!BILLABLE_PROCEDURES.includes(condition)) return {};
    const payload = {};
    const fee = $("#toothFee")?.value;
    if (fee !== undefined && fee !== "") payload.fee = fee;
    const invoice = $("#toothCreateInvoice");
    if (invoice) payload.create_invoice = invoice.checked;
    return payload;
}

// Returns true when a billing-specific message was shown (so the generic "saved" toast is skipped).
function announceToothBilling(billing, feeOnly = false) {
    if (!billing) return false;
    if (feeOnly && billing.action === "updated") {
        toast(t("toothFeeUpdated"));
        return true;
    }
    if (billing.action === "cancelled") {
        toast(t("toothBillingCancelled"));
        return true;
    }
    if (billing.action === "created" || billing.action === "updated") {
        toast(billing.invoice_id ? t("toothBillingAddedInvoice") : t("toothBillingAdded"));
        return true;
    }
    return false;
}

async function updateTooth(condition) {
    const patient = selectedOdontogramPatient();
    const identity = currentToothIdentity();
    if (!patient || !identity) {
        toast(patient ? t("odontogramInvalid") : t("selectPatientFirst"));
        return;
    }
    if (window.AERODENT_ONLINE) {
        if (!hasPermission("odontogram.update") || state.odontogramReadOnly || state.odontogramSaving) return;
        setOdontogramSaving(true);
        const existing = findOdontogramRecord(patient.id, identity.toothMode, identity.toothNumber);
        let saved = false;
        let forbidden = false;
        let billing = null;
        try {
            const url = `/api/patients/${patient.id}/odontogram/${identity.toothMode}/${identity.toothNumber}`;
            if (condition === "clear") {
                await window.AERODENT_API.delete(url);
                if (selectedOdontogramPatient()?.id === patient.id) {
                    removeOnlineOdontogram(patient.id, identity.toothMode, identity.toothNumber);
                }
            } else {
                const response = await window.AERODENT_API.put(url, { condition, procedure: t(condition), notes: existing?.notes || null, ...toothBillingPayload(condition) });
                if (selectedOdontogramPatient()?.id === patient.id) {
                    upsertOnlineOdontogram(response.data, patient.id);
                }
                billing = response.billing;
            }
            if (selectedOdontogramPatient()?.id === patient.id) state.odontogramError = "";
            saved = true;
            if (!announceToothBilling(billing, existing?.condition === condition)) toast(t("savedOnline"));
            // Treatments/Invoices lists are reloaded when their view opens; drop the stale copies.
            state.treatments = [];
            state.invoices = [];
        } catch (error) {
            if (error.status === 404 && error.payload?.error === "Odontogram record not found.") {
                if (selectedOdontogramPatient()?.id === patient.id) {
                    removeOnlineOdontogram(patient.id, identity.toothMode, identity.toothNumber);
                }
                saved = true;
            } else {
                if (selectedOdontogramPatient()?.id === patient.id) {
                    state.odontogramReadOnly = error.status === 403;
                    forbidden = error.status === 403;
                    state.odontogramError = onlineOdontogramError(error);
                    if (error.status === 404) {
                        state.odontograms = state.odontograms.filter((record) => record.patientId !== patient.id);
                    }
                    toast(state.odontogramError);
                }
            }
        } finally {
            setOdontogramSaving(false);
            if (saved && selectedOdontogramPatient()?.id === patient.id) {
                render();
                openTooth(identity.toothNumber);
            } else if (forbidden && selectedOdontogramPatient()?.id === patient.id) {
                render();
                openTooth(identity.toothNumber);
            }
        }
        return;
    }
    const existing = findOdontogramRecord(patient.id, identity.toothMode, identity.toothNumber);
    if (condition === "clear") {
        if (existing) await dbDelete("odontograms", existing.id);
    } else {
        await dbPut("odontograms", { ...(existing || {}), patientId: patient.id, toothNumber: identity.toothNumber, toothMode: identity.toothMode, condition, procedure: t(condition), timestamp: new Date().toISOString() });
    }
    await refresh();
    openTooth(state.selectedTooth);
}

async function saveCurrentToothNote() {
    const patient = selectedOdontogramPatient();
    const identity = currentToothIdentity();
    if (!patient || !identity) {
        toast(patient ? t("odontogramInvalid") : t("selectPatientFirst"));
        return;
    }
    const existing = findOdontogramRecord(patient.id, identity.toothMode, identity.toothNumber);
    if (window.AERODENT_ONLINE) {
        if (!hasPermission("odontogram.update") || state.odontogramReadOnly || state.odontogramSaving) return;
        setOdontogramSaving(true);
        let saved = false;
        let forbidden = false;
        const feeTyped = Boolean($("#toothFee")?.value);
        try {
            const response = await window.AERODENT_API.put(`/api/patients/${patient.id}/odontogram/${identity.toothMode}/${identity.toothNumber}`, { condition: existing?.condition || "healthy", procedure: existing?.procedure || null, notes: $("#toothNote").value, ...toothBillingPayload(existing?.condition) });
            if (selectedOdontogramPatient()?.id === patient.id) {
                upsertOnlineOdontogram(response.data, patient.id);
                state.odontogramError = "";
            }
            saved = true;
            if (feeTyped && existing?.billing?.locked) toast(t("toothFeeLocked"));
            else if (!announceToothBilling(response.billing, true)) toast(t("savedOnline"));
            if (feeTyped) {
                state.treatments = [];
                state.invoices = [];
            }
        } catch (error) {
            if (selectedOdontogramPatient()?.id === patient.id) {
                state.odontogramReadOnly = error.status === 403;
                forbidden = error.status === 403;
                state.odontogramError = onlineOdontogramError(error);
                if (error.status === 404) {
                    state.odontograms = state.odontograms.filter((record) => record.patientId !== patient.id);
                }
                toast(state.odontogramError);
            }
        } finally {
            setOdontogramSaving(false);
            if (saved && selectedOdontogramPatient()?.id === patient.id) {
                render();
                openTooth(identity.toothNumber);
            } else if (forbidden && selectedOdontogramPatient()?.id === patient.id) {
                render();
                openTooth(identity.toothNumber);
            }
        }
        return;
    }
    await dbPut("odontograms", { ...(existing || {}), patientId: patient.id, toothNumber: identity.toothNumber, toothMode: identity.toothMode, condition: existing?.condition || "healthy", notes: $("#toothNote").value, timestamp: new Date().toISOString() });
    toast(t("saved"));
    state.odontograms = await dbGetAll("odontograms");
}
