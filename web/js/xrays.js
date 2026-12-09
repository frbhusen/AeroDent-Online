let onlineXrayRequest = 0;

const XRAY_MAX_BYTES = 25 * 1024 * 1024; // mirrors AERODENT_XRAY_MAX_MB (server re-checks)
const XRAY_ACCEPT_ONLINE = "image/png,image/jpeg,image/webp,image/gif,image/bmp,image/tiff,.tif,.tiff,.bmp";
const XRAY_ACCEPT_OFFLINE = "image/png,image/jpeg,image/webp,image/gif,image/bmp,.bmp";

function formatBytes(bytes) {
    const value = Number(bytes) || 0;
    if (value >= 1024 * 1024) return `${(value / 1024 / 1024).toFixed(1)} MB`;
    return `${Math.max(1, Math.round(value / 1024))} KB`;
}

function xrayImageSummary(item) {
    const image = item.image;
    if (!image) return "";
    const parts = [
        image.format,
        `${image.width}×${image.height}`,
        formatBytes(image.size_bytes),
        image.lossless ? t("xrayLossless") : t("xrayLegacyImage"),
    ];
    return `<span class="badge ${image.lossless ? "badge-green" : "badge-amber"}" title="SHA-256 ${esc(image.sha256)}">${esc(parts.join(" · "))}</span>`;
}

function mapApiXray(item) {
    return {
        ...item,
        patientId: item.patient_id,
        toothTag: item.tooth_tag,
        imageUrl: `${API_BASE_URL}/api/x-rays/${item.id}/file`,
        // ?download=1 returns the stored original / lossless bytes (never the display preview).
        downloadUrl: `${API_BASE_URL}/api/x-rays/${item.id}/file?download=1`,
        createdAt: item.created_at,
        updatedAt: item.updated_at,
    };
}

function selectedXrayPatient() {
    const patient = state.selectedPatient;
    return Number.isInteger(patient?.id) && patient.id > 0 ? patient : null;
}

function canModifyXrays() {
    return !window.AERODENT_ONLINE || (
        hasPermission("xrays.create") &&
        hasPermission("xrays.update") &&
        hasPermission("xrays.delete")
    );
}

async function loadOnlineXrays() {
    if (!window.AERODENT_ONLINE) return;
    const requestId = ++onlineXrayRequest;
    const patient = selectedXrayPatient();
    if (!patient) {
        state.xrayLoading = false;
        state.xrayReadOnly = false;
        state.xrays = [];
        state.xrayError = "";
        render();
        return;
    }

    const patientId = patient.id;
    state.xrayLoading = true;
    state.xrayReadOnly = !hasPermission("xrays.update");
    state.xrayError = "";
    render();

    try {
        const response = await window.AERODENT_API.get(`/api/patients/${patientId}/x-rays`);
        if (requestId !== onlineXrayRequest || selectedXrayPatient()?.id !== patientId) return;
        state.xrays = (response.data || []).map(mapApiXray);
    } catch (error) {
        if (requestId !== onlineXrayRequest || selectedXrayPatient()?.id !== patientId) return;
        state.xrayReadOnly = error.status === 403;
        state.xrayError = error.message || t("errorOccurred");
        if (error.status === 404) state.xrays = [];
    } finally {
        if (requestId === onlineXrayRequest && selectedXrayPatient()?.id === patientId) {
            state.xrayLoading = false;
            render();
        }
    }
}

function renderBeforeAfterPane(kind, items, selectedId, editable, acceptAttr) {
    const isBefore = kind === "before";
    const badgeClass = isBefore ? "before-after-badge is-before" : "before-after-badge is-after";
    const badgeLabel = isBefore ? t("before") : t("after");
    const selectId = isBefore ? "compareBeforeSelect" : "compareAfterSelect";
    const uploadId = isBefore ? "beforePhotoUploadEmpty" : "afterPhotoUploadEmpty";
    const uploadLabel = isBefore ? t("uploadBefore") : t("uploadAfter");
    const emptyText = isBefore ? t("noBeforeImages") : t("noAfterImages");

    const active = items.find((item) => item.id === selectedId) || items[0] || null;
    const selectorHtml = items.length > 1
        ? `<select id="${selectId}" class="before-after-select" aria-label="${badgeLabel}">
            ${items.map((item, idx) => {
                const label = [item.filename || `${badgeLabel} #${idx + 1}`, item.date].filter(Boolean).join(" · ");
                return `<option value="${item.id}" ${active && item.id === active.id ? "selected" : ""}>${esc(label)}</option>`;
            }).join("")}
        </select>`
        : "";

    let bodyHtml = "";
    if (active) {
        const imgSrc = window.AERODENT_ONLINE ? active.imageUrl : active.base64Data;
        const thumbsHtml = items.length > 1
            ? `<div class="before-after-thumbs">
                ${items.map((item) => {
                    const thumbSrc = window.AERODENT_ONLINE ? item.imageUrl : item.base64Data;
                    const isSelected = item.id === active.id;
                    return `
                        <div class="before-after-thumb ${isSelected ? "is-active" : ""}" data-select-ba-kind="${kind}" data-select-ba-id="${item.id}" title="${esc(item.filename || badgeLabel)}">
                            <img src="${thumbSrc}" alt="${esc(item.filename || badgeLabel)}" loading="lazy">
                            ${editable ? `
                                <button type="button" class="before-after-thumb-del" data-delete-xray="${item.id}" title="${t("deleteXray")}" aria-label="${t("deleteXray")}">×</button>
                            ` : ""}
                        </div>
                    `;
                }).join("")}
            </div>`
            : "";

        bodyHtml = `
            <div class="before-after-stage xray-item-clickable" data-open-xray="${active.id}">
                <img src="${imgSrc}" alt="${esc(active.filename || badgeLabel)}" loading="lazy">
            </div>
            <div class="xray-info before-after-meta">
                <div>
                    <b>${esc(active.filename || badgeLabel)}</b>
                    <div class="xray-meta">
                        <span>${formatXrayTimestamp(active)}</span>
                    </div>
                    ${active.notes ? `<p class="xray-notes">${esc(active.notes)}</p>` : ""}
                </div>
                ${editable ? `
                    <button type="button" class="xray-delete-button" data-delete-xray="${active.id}" title="${t("deleteXray")}" aria-label="${t("deleteXray")}">×</button>
                ` : ""}
            </div>
            ${thumbsHtml}
        `;
    } else {
        bodyHtml = `
            <div class="before-after-empty">
                <p class="muted">${emptyText}</p>
                ${editable ? `
                    <label class="button button-ghost">
                        ＋ ${uploadLabel}
                        <input id="${uploadId}" data-ba-upload="${kind}" type="file" accept="${acceptAttr}" multiple hidden>
                    </label>
                ` : ""}
            </div>
        `;
    }

    return `
        <div class="before-after-pane">
            <div class="before-after-pane-head">
                <span class="${badgeClass}">${badgeLabel}${items.length ? ` (${items.length})` : ""}</span>
                ${selectorHtml}
            </div>
            ${bodyHtml}
        </div>
    `;
}

function renderBeforeAfterSlider(activeBefore, activeAfter, beforeImages, afterImages) {
    const beforeSrc = window.AERODENT_ONLINE ? activeBefore.imageUrl : activeBefore.base64Data;
    const afterSrc = window.AERODENT_ONLINE ? activeAfter.imageUrl : activeAfter.base64Data;
    const pos = Math.max(0, Math.min(100, Number(state.beforeAfterSliderPos ?? 50)));

    const pickersHtml = (beforeImages.length > 1 || afterImages.length > 1)
        ? `<div class="ba-slider-pickers">
            <div class="field">
                <label>${t("before")}</label>
                <select id="compareBeforeSelect" class="before-after-select">
                    ${beforeImages.map((item, idx) => {
                        const label = [item.filename || `${t("before")} #${idx + 1}`, item.date].filter(Boolean).join(" · ");
                        return `<option value="${item.id}" ${item.id === activeBefore.id ? "selected" : ""}>${esc(label)}</option>`;
                    }).join("")}
                </select>
            </div>
            <div class="field">
                <label>${t("after")}</label>
                <select id="compareAfterSelect" class="before-after-select">
                    ${afterImages.map((item, idx) => {
                        const label = [item.filename || `${t("after")} #${idx + 1}`, item.date].filter(Boolean).join(" · ");
                        return `<option value="${item.id}" ${item.id === activeAfter.id ? "selected" : ""}>${esc(label)}</option>`;
                    }).join("")}
                </select>
            </div>
        </div>`
        : "";

    return `
        ${pickersHtml}
        <div class="ba-slider-wrap" id="baSliderWrap" dir="ltr" style="--pos: ${pos}%;">
            <img class="ba-slider-img ba-slider-after" src="${afterSrc}" alt="${esc(activeAfter.filename || t("after"))}" draggable="false">
            <img class="ba-slider-img ba-slider-before" src="${beforeSrc}" alt="${esc(activeBefore.filename || t("before"))}" draggable="false">
            <span class="before-after-badge is-before ba-slider-tag ba-tag-left">${t("before")}</span>
            <span class="before-after-badge is-after ba-slider-tag ba-tag-right">${t("after")}</span>
            <div class="ba-slider-divider" aria-hidden="true">
                <span class="ba-slider-handle">↔</span>
            </div>
            <input id="baSliderRange" class="ba-slider-range" type="range" min="0" max="100" value="${pos}" aria-label="${t("dragToCompare")}">
        </div>
        <p class="muted ba-slider-hint">${t("dragToCompare")}</p>
    `;
}

function renderBeforeAfterPrintSheet(patient, activeBefore, activeAfter) {
    if (!patient || (!activeBefore && !activeAfter)) return "";
    const beforeSrc = activeBefore ? (window.AERODENT_ONLINE ? activeBefore.imageUrl : activeBefore.base64Data) : "";
    const afterSrc = activeAfter ? (window.AERODENT_ONLINE ? activeAfter.imageUrl : activeAfter.base64Data) : "";
    return `
        <section class="card ba-print-sheet print-only">
            ${typeof renderPrintHeader === "function" ? renderPrintHeader({ docTitle: t("beforeAfter"), dateStr: today(), badgeText: patient.name }) : ""}
            <div class="ba-print-patient">
                <div><strong>${t("patient")}:</strong> ${esc(patient.name || "")}</div>
                ${patient.phone ? `<div><strong>${t("phone")}:</strong> ${esc(patient.phone)}</div>` : ""}
            </div>
            <div class="ba-print-grid">
                <div class="ba-print-col">
                    <div class="ba-print-col-head">
                        <span class="before-after-badge is-before">${t("before")}</span>
                        ${activeBefore ? `<span class="muted">${formatXrayTimestamp(activeBefore)}</span>` : ""}
                    </div>
                    ${activeBefore ? `<img src="${beforeSrc}" alt="${esc(activeBefore.filename || t("before"))}">` : `<p class="muted">${t("noBeforeImages")}</p>`}
                    ${activeBefore?.notes ? `<p class="ba-print-note">${esc(activeBefore.notes)}</p>` : ""}
                </div>
                <div class="ba-print-col">
                    <div class="ba-print-col-head">
                        <span class="before-after-badge is-after">${t("after")}</span>
                        ${activeAfter ? `<span class="muted">${formatXrayTimestamp(activeAfter)}</span>` : ""}
                    </div>
                    ${activeAfter ? `<img src="${afterSrc}" alt="${esc(activeAfter.filename || t("after"))}">` : `<p class="muted">${t("noAfterImages")}</p>`}
                    ${activeAfter?.notes ? `<p class="ba-print-note">${esc(activeAfter.notes)}</p>` : ""}
                </div>
            </div>
            ${typeof renderPrintFooter === "function" ? renderPrintFooter() : ""}
        </section>
    `;
}

function printBeforeAfter() {
    state.printingBeforeAfter = true;
    document.body.classList.add("printing-before-after");
    render();
    const finish = () => {
        window.onafterprint = null;
        document.body.classList.remove("printing-before-after");
        state.printingBeforeAfter = false;
        render();
    };
    if (typeof NativeShell !== "undefined" && NativeShell.available && typeof printPage === "function") {
        setTimeout(() => printPage(t("beforeAfter")).then(finish), 80);
        return;
    }
    window.onafterprint = finish;
    setTimeout(() => window.print(), 80);
}

function renderXrays() {
    const patient = selectedXrayPatient();
    const images = window.AERODENT_ONLINE
        ? state.xrays
        : state.xrays.filter((item) => item.patientId === patient?.id);

    const beforeImages = images.filter((item) => item.type === "before");
    const afterImages = images.filter((item) => item.type === "after");
    const clinicalImages = images.filter((item) => item.type !== "before" && item.type !== "after");

    const editable = patient && canModifyXrays();
    const readOnly = window.AERODENT_ONLINE && patient && !editable ? `<p class="muted">${t("readOnly")}</p>` : "";
    const acceptAttr = window.AERODENT_ONLINE ? XRAY_ACCEPT_ONLINE : XRAY_ACCEPT_OFFLINE;

    let beforeAfterHtml = "";
    let printSheetHtml = "";
    if (patient) {
        const activeBefore = beforeImages.find((item) => item.id === state.beforeAfterBeforeId) || beforeImages[0] || null;
        const activeAfter = afterImages.find((item) => item.id === state.beforeAfterAfterId) || afterImages[0] || null;
        const canCompare = Boolean(activeBefore && activeAfter);
        const viewMode = canCompare && state.beforeAfterViewMode === "slider" ? "slider" : "side";

        const baHeadControls = canCompare ? `
            <div class="ba-head-controls">
                <div class="ba-mode-switch" role="group" aria-label="${t("beforeAfter")}">
                    <button type="button" class="button button-sm ${viewMode === "side" ? "button-primary" : "button-ghost"}" data-ba-mode="side">${t("sideBySide")}</button>
                    <button type="button" class="button button-sm ${viewMode === "slider" ? "button-primary" : "button-ghost"}" data-ba-mode="slider">${t("compareSlider")}</button>
                </div>
                <button type="button" class="button button-ghost button-sm" id="printBeforeAfterBtn">🖨️ ${t("printComparison")}</button>
            </div>
        ` : `<span class="badge">${beforeImages.length + afterImages.length}</span>`;

        const baToolbarHtml = editable ? `
            <div class="before-after-toolbar">
                <input id="beforeAfterNotes" type="text" class="before-after-note-input" placeholder="${t("beforeAfterNotesPlaceholder")}">
                <div class="before-after-upload-actions">
                    <label class="button button-ghost">
                        ＋ ${t("uploadBefore")}
                        <input id="beforePhotoUpload" data-ba-upload="before" type="file" accept="${acceptAttr}" multiple hidden>
                    </label>
                    <label class="button button-primary">
                        ＋ ${t("uploadAfter")}
                        <input id="afterPhotoUpload" data-ba-upload="after" type="file" accept="${acceptAttr}" multiple hidden>
                    </label>
                </div>
            </div>
        ` : readOnly;

        const baBodyHtml = viewMode === "slider"
            ? renderBeforeAfterSlider(activeBefore, activeAfter, beforeImages, afterImages)
            : `<div class="before-after-compare">
                ${renderBeforeAfterPane("before", beforeImages, state.beforeAfterBeforeId, editable, acceptAttr)}
                ${renderBeforeAfterPane("after", afterImages, state.beforeAfterAfterId, editable, acceptAttr)}
            </div>`;

        beforeAfterHtml = `
            <section class="card before-after-section">
                <div class="card-heading">
                    <div>
                        <h3>${t("beforeAfter")}</h3>
                        <p class="muted">${t("beforeAfterSubtitle")}</p>
                    </div>
                    ${baHeadControls}
                </div>
                ${baToolbarHtml}
                ${baBodyHtml}
            </section>
        `;

        if (canCompare) {
            printSheetHtml = renderBeforeAfterPrintSheet(patient, activeBefore, activeAfter);
        }
    }

    let uploadFormHtml = "";
    if (patient) {
        if (editable) {
            uploadFormHtml = `
                <div class="xray-upload-form">
                    <div class="field">
                        <label>${t("xrayType")}</label>
                        <select id="xrayType">
                            <option value="periapical">${t("periapical")}</option>
                            <option value="bitewing">${t("bitewing")}</option>
                            <option value="panoramic">${t("panoramic")}</option>
                            <option value="cephalometric">${t("cephalometric")}</option>
                            <option value="cbct">${t("cbct")}</option>
                            <option value="other">${t("other")}</option>
                        </select>
                    </div>
                    <div class="field">
                        <label>${t("toothNumber")}</label>
                        <input id="xrayToothNumber" type="number" min="1" max="85" placeholder="${t("toothNumber")}">
                    </div>
                    <div class="field full-span">
                        <label>${t("clinicalNotes")}</label>
                        <textarea id="xrayNotes" rows="2" placeholder="${t("clinicalNotes")}"></textarea>
                    </div>
                    <label class="button button-primary">
                        ＋ ${t("upload")}
                        <input id="xrayUpload" type="file" accept="${acceptAttr}" multiple hidden>
                    </label>
                </div>
            `;
        } else {
            uploadFormHtml = readOnly;
        }
    } else {
        uploadFormHtml = `<p class="muted">${t("selectPatient")}</p>`;
    }

    let gridHtml = "";
    if (state.xrayLoading) {
        gridHtml = `<p class="muted">${t("loading")}</p>`;
    } else if (state.xrayError) {
        gridHtml = `<p class="login-error">${esc(state.xrayError)}</p>`;
    } else if (clinicalImages.length) {
        gridHtml = clinicalImages.map((item) => {
            const imgSrc = window.AERODENT_ONLINE ? item.imageUrl : item.base64Data;
            return `
                <div class="xray-item xray-item-clickable" data-open-xray="${item.id}">
                    <img src="${imgSrc}" alt="${esc(item.filename)}" loading="lazy">
                    <div class="xray-info">
                        <div>
                            <b>${esc(item.filename)}</b>
                            <div class="xray-meta">
                                <span>${t(item.type || "other")}</span>
                                ${item.toothTag ? `<span>${t("toothNumber")} #${esc(item.toothTag)}</span>` : ""}
                                <span>${formatXrayTimestamp(item)}</span>
                            </div>
                            ${item.notes ? `<p class="xray-notes">${esc(item.notes)}</p>` : ""}
                        </div>
                        ${editable ? `
                            <button type="button" class="xray-delete-button" data-delete-xray="${item.id}" title="${t("deleteXray")}" aria-label="${t("deleteXray")}">×</button>
                        ` : ""}
                    </div>
                </div>
            `;
        }).join("");
    } else {
        gridHtml = `<p class="muted">${t("noImagesYet")}</p>`;
    }

    return `
        <div class="images-stack">
            <section class="card">
                <div class="card-heading">
                    <div>
                        <h2>${t("xrays")}</h2>
                        <p class="muted">${images.length} ${window.AERODENT_ONLINE ? t("savedOnline") : t("saved")}</p>
                    </div>
                </div>
                ${patientSelector("xrayPatientSelect", patient)}
                ${!patient ? `<p class="muted">${t("selectPatient")}</p>` : ""}
            </section>

            ${beforeAfterHtml}
            ${printSheetHtml}

            ${patient ? `
                <section class="card">
                    <div class="card-heading">
                        <div>
                            <h3>${t("clinicalXraysTitle")}</h3>
                        </div>
                        <span class="badge">${clinicalImages.length}</span>
                    </div>
                    ${uploadFormHtml}
                    <div class="xray-grid">
                        ${gridHtml}
                    </div>
                </section>
            ` : ""}
        </div>
    `;
}

function formatXrayTimestamp(xray) {
    return [xray.date, xray.time]
        .filter(Boolean)
        .map((value) => esc(value))
        .join(" · ");
}

async function editXray(xrayId) {
    let xray = (state.xrays || []).find((item) => item.id === xrayId);
    if (!xray && window.AERODENT_ONLINE) {
        try {
            const res = await window.AERODENT_API.get(`/api/x-rays/${xrayId}`);
            if (res && res.data) {
                xray = mapApiXray(res.data);
                if (!Array.isArray(state.xrays)) state.xrays = [];
                state.xrays.push(xray);
            }
        } catch (e) {
            // ignore
        }
    } else if (!xray && !window.AERODENT_ONLINE) {
        try {
            xray = await dbGet("xrays", xrayId);
        } catch (e) {
            // ignore
        }
    }
    if (!xray || !canModifyXrays()) return;

    modal(
        t("edit"),
        `<form id="xrayEditForm" class="form-grid">
            <div class="field full-span">
                <label>${t("xrayName")}</label>
                <input name="filename" value="${esc(xray.filename || "")}" required>
            </div>
            <div class="field">
                <label>${t("date")}</label>
                <input type="date" name="date" value="${esc(xray.date || today())}" required>
            </div>
            <div class="field">
                <label>${t("xrayType")}</label>
                <select name="type">
                    <option value="before" ${xray.type === "before" ? "selected" : ""}>${t("before")}</option>
                    <option value="after" ${xray.type === "after" ? "selected" : ""}>${t("after")}</option>
                    <option value="periapical" ${xray.type === "periapical" ? "selected" : ""}>${t("periapical")}</option>
                    <option value="bitewing" ${xray.type === "bitewing" ? "selected" : ""}>${t("bitewing")}</option>
                    <option value="panoramic" ${xray.type === "panoramic" ? "selected" : ""}>${t("panoramic")}</option>
                    <option value="cephalometric" ${xray.type === "cephalometric" ? "selected" : ""}>${t("cephalometric")}</option>
                    <option value="cbct" ${xray.type === "cbct" ? "selected" : ""}>${t("cbct")}</option>
                    <option value="other" ${!xray.type || xray.type === "other" ? "selected" : ""}>${t("other")}</option>
                </select>
            </div>
            <div class="field">
                <label>${t("time")}</label>
                <input type="time" name="time" value="${esc(xray.time || "")}">
            </div>
            <div class="form-actions full-span">
                <button type="button" class="button button-ghost" id="cancelXrayEdit">${t("cancel")}</button>
                <button class="button button-primary" type="submit">${t("save")}</button>
            </div>
        </form>`
    );

    $("#cancelXrayEdit").onclick = () => openXrayViewer(xrayId);

    $("#xrayEditForm").onsubmit = async (event) => {
        event.preventDefault();
        const data = Object.fromEntries(new FormData(event.target));

        if (window.AERODENT_ONLINE) {
            try {
                const payload = {
                    filename: data.filename.trim(),
                    date: data.date,
                    type: data.type || "other",
                    time: data.time || null,
                };
                const res = await window.AERODENT_API.patch(`/api/x-rays/${xray.id}`, payload);
                const updatedXray = mapApiXray(res.data);
                const index = state.xrays.findIndex((item) => item.id === xray.id);
                if (index !== -1) {
                    state.xrays[index] = updatedXray;
                } else {
                    state.xrays.push(updatedXray);
                }
                if (state.selectedPatient?.id && typeof loadOnlinePatientTimeline === "function") {
                    await loadOnlinePatientTimeline(state.selectedPatient.id);
                }
                render();
                await openXrayViewer(xrayId);
                toast(t("savedOnline"));
            } catch (error) {
                toast(error.message || t("errorOccurred"));
            }
            return;
        }

        await dbPut("xrays", {
            ...xray,
            filename: data.filename.trim(),
            date: data.date,
            type: data.type || "other",
            time: data.time,
        });

        await refresh();
        await openXrayViewer(xrayId);
    };
}

let openingXrayId = null;

async function openXrayViewer(xrayId) {
    if (!xrayId) return;
    if (openingXrayId === xrayId) return;

    let xray = (state.xrays || []).find((item) => item.id === xrayId);

    if (!xray) {
        openingXrayId = xrayId;
        try {
            if (window.AERODENT_ONLINE) {
                const response = await window.AERODENT_API.get(`/api/x-rays/${xrayId}`);
                if (response && response.data) {
                    xray = mapApiXray(response.data);
                    if (!Array.isArray(state.xrays)) state.xrays = [];
                    const existingIndex = state.xrays.findIndex((item) => item.id === xray.id);
                    if (existingIndex >= 0) {
                        state.xrays[existingIndex] = xray;
                    } else {
                        state.xrays.push(xray);
                    }
                }
            } else {
                xray = await dbGet("xrays", xrayId);
            }
        } catch (error) {
            console.error("Failed to load X-ray details:", error);
            toast(error.message || t("xrayNotFound") || "Failed to load X-ray.");
            return;
        } finally {
            openingXrayId = null;
        }
    }

    if (!xray) {
        toast(t("xrayNotFound") || "X-ray not found.");
        return;
    }

    const imgSrc = window.AERODENT_ONLINE ? xray.imageUrl : xray.base64Data;
    const downloadSrc = window.AERODENT_ONLINE ? xray.downloadUrl : xray.base64Data;
    const editable = canModifyXrays();

    modal(
        esc(xray.filename || t("xrays")),
        `<div class="xray-viewer">
            <div class="xray-viewer-toolbar">
                <div class="xray-viewer-info">
                    <span class="badge">${t(xray.type || "other")}</span>
                    ${xray.toothTag ? `<span class="badge">${t("toothNumber")} #${esc(xray.toothTag)}</span>` : ""}
                    <span class="muted">${formatXrayTimestamp(xray)}</span>
                    ${xrayImageSummary(xray)}
                </div>
                <div class="xray-viewer-actions">
                    ${editable ? `<button type="button" class="button button-ghost" id="xrayEdit">${t("edit")}</button>` : ""}
                    <button type="button" class="button button-ghost" id="xrayZoomOut">−</button>
                    <span id="xrayZoomLabel" class="xray-zoom-label">100%</span>
                    <button type="button" class="button button-ghost" id="xrayZoomIn">+</button>
                    <button type="button" class="button button-ghost" id="xrayReset">${t("reset")}</button>
                    <button type="button" class="button button-ghost" id="xrayRotate">↻</button>
                    <a class="button button-primary" id="xrayDownload" href="${downloadSrc}" ${window.AERODENT_ONLINE ? "download" : `download="${esc(xray.filename || "xray")}"`}>
                        ${t("download")}
                    </a>
                </div>
            </div>

            <div class="xray-viewer-stage" id="xrayViewerStage">
                <img id="xrayViewerImage" src="${imgSrc}" alt="${esc(xray.filename || "X-ray")}" draggable="false">
            </div>

            ${xray.notes ? `
                <div class="xray-viewer-notes">
                    <strong>${t("clinicalNotes")}</strong>
                    <p>${esc(xray.notes)}</p>
                </div>
            ` : ""}
        </div>`
    );

    const image = $("#xrayViewerImage");
    const stage = $("#xrayViewerStage");
    const download = $("#xrayDownload");
    const zoomLabel = $("#xrayZoomLabel");

    if (!image || !stage || !download || !zoomLabel) return;

    let zoom = 1;
    let rotation = 0;
    let panX = 0;
    let panY = 0;
    let isPanning = false;
    let activePointerId = null;
    let panStartX = 0;
    let panStartY = 0;

    function constrainPan() {
        const angle = (rotation * Math.PI) / 180;
        const cosine = Math.abs(Math.cos(angle));
        const sine = Math.abs(Math.sin(angle));
        const rotatedWidth = (image.offsetWidth * cosine + image.offsetHeight * sine) * zoom;
        const rotatedHeight = (image.offsetWidth * sine + image.offsetHeight * cosine) * zoom;
        const maxPanX = Math.max(0, (rotatedWidth - stage.clientWidth) / 2);
        const maxPanY = Math.max(0, (rotatedHeight - stage.clientHeight) / 2);
        panX = Math.max(-maxPanX, Math.min(maxPanX, panX));
        panY = Math.max(-maxPanY, Math.min(maxPanY, panY));
    }

    function updateViewer() {
        if (zoom <= 1) {
            panX = 0;
            panY = 0;
        } else {
            constrainPan();
        }
        image.style.transform = `translate(${panX}px, ${panY}px) scale(${zoom}) rotate(${rotation}deg)`;
        zoomLabel.textContent = `${Math.round(zoom * 100)}%`;
        stage.classList.toggle("is-pannable", zoom > 1);
    }

    function setZoom(nextZoom) {
        zoom = Math.max(0.5, Math.min(4, nextZoom));
        updateViewer();
    }

    function stopPanning() {
        if (activePointerId !== null && stage.hasPointerCapture(activePointerId)) {
            stage.releasePointerCapture(activePointerId);
        }
        isPanning = false;
        activePointerId = null;
    }

    stage.addEventListener("pointerdown", (event) => {
        if (zoom <= 1) return;
        isPanning = true;
        activePointerId = event.pointerId;
        panStartX = event.clientX - panX;
        panStartY = event.clientY - panY;
        stage.setPointerCapture(event.pointerId);
    });

    stage.addEventListener("pointermove", (event) => {
        if (!isPanning || event.pointerId !== activePointerId) return;
        panX = event.clientX - panStartX;
        panY = event.clientY - panStartY;
        constrainPan();
        image.style.transform = `translate(${panX}px, ${panY}px) scale(${zoom}) rotate(${rotation}deg)`;
    });

    stage.addEventListener("pointerup", stopPanning);
    stage.addEventListener("pointercancel", stopPanning);
    stage.addEventListener("lostpointercapture", stopPanning);

    stage.addEventListener("wheel", (event) => {
        event.preventDefault();
        if (event.deltaY === 0) return;
        setZoom(zoom + (event.deltaY < 0 ? 0.25 : -0.25));
    }, { passive: false });

    $("#xrayZoomIn").onclick = () => setZoom(zoom + 0.25);
    $("#xrayZoomOut").onclick = () => setZoom(zoom - 0.25);
    $("#xrayReset").onclick = () => {
        zoom = 1;
        rotation = 0;
        panX = 0;
        panY = 0;
        updateViewer();
    };
    $("#xrayRotate").onclick = () => {
        rotation = (rotation + 90) % 360;
        updateViewer();
    };

    if (editable && $("#xrayEdit")) {
        $("#xrayEdit").onclick = () => editXray(xrayId);
    }

    updateViewer();
}

async function handleXrayUploadFiles(fileList, overrideOptions = null) {
    const files = Array.from(fileList || []).filter(Boolean);
    if (!files.length) return;
    if (files.length === 1) {
        await handleXrayUploadFile(files[0], overrideOptions);
        return;
    }

    const patient = selectedXrayPatient();
    if (!patient) {
        toast(t("selectPatientFirst"));
        return;
    }
    if (!canModifyXrays()) return;

    const xrayType = overrideOptions?.type || $("#xrayType")?.value || "other";
    const toothNumber = overrideOptions && "toothNumber" in overrideOptions
        ? overrideOptions.toothNumber
        : (Number($("#xrayToothNumber")?.value) || null);
    const notes = overrideOptions && "notes" in overrideOptions
        ? (overrideOptions.notes || "")
        : ($("#xrayNotes")?.value.trim() || "");

    const validFiles = [];
    for (const file of files) {
        const extension = (file.name.split(".").pop() || "").toLowerCase();
        const looksLikeImage = file.type.startsWith("image/") || ["tif", "tiff", "bmp"].includes(extension);
        if (!looksLikeImage) {
            toast(t("unableProcessXray"));
            continue;
        }
        const isTiff = file.type === "image/tiff" || ["tif", "tiff"].includes(extension);
        if (!window.AERODENT_ONLINE && isTiff) {
            toast(t("xrayTiffOnlineOnly"));
            continue;
        }
        if (file.size > XRAY_MAX_BYTES) {
            toast(t("xrayTooLarge").replace("{mb}", String(Math.round(XRAY_MAX_BYTES / 1024 / 1024))));
            continue;
        }
        validFiles.push(file);
    }
    if (!validFiles.length) return;

    let uploadedCount = 0;
    if (window.AERODENT_ONLINE) {
        if (state.xraySaving) return;
        state.xraySaving = true;
        try {
            for (const file of validFiles) {
                const formData = new FormData();
                formData.append("file", file);
                formData.append("type", xrayType);
                if (toothNumber) formData.append("tooth_tag", String(toothNumber));
                if (notes) formData.append("notes", notes);
                formData.append("date", today());
                formData.append("time", new Date().toTimeString().slice(0, 5));

                const created = await window.AERODENT_API.post(`/api/patients/${patient.id}/x-rays`, formData);
                const createdId = created?.data?.id || null;
                if (xrayType === "before" && createdId) state.beforeAfterBeforeId = createdId;
                if (xrayType === "after" && createdId) state.beforeAfterAfterId = createdId;
                uploadedCount++;
            }
            if (uploadedCount) {
                await loadOnlineXrays();
                toast(`${t("xrayUploaded")} (${uploadedCount})`);
            }
        } catch (error) {
            if (uploadedCount) await loadOnlineXrays();
            toast(error.message || t("errorOccurred"));
        } finally {
            state.xraySaving = false;
        }
        return;
    }

    try {
        for (const file of validFiles) {
            const base64Data = await blobToBase64(file);
            const createdId = await dbPut("xrays", {
                patientId: patient.id,
                filename: file.name,
                base64Data,
                date: today(),
                time: new Date().toTimeString().slice(0, 5),
                type: xrayType,
                toothTag: toothNumber,
                notes,
            });
            if (xrayType === "before" && createdId) state.beforeAfterBeforeId = createdId;
            if (xrayType === "after" && createdId) state.beforeAfterAfterId = createdId;
            uploadedCount++;
        }
        if (uploadedCount) {
            await refresh();
            toast(`${t("xrayUploaded")} (${uploadedCount})`);
        }
    } catch (error) {
        console.error("Image upload failed:", error);
        if (uploadedCount) await refresh();
        toast(t("unableProcessXray"));
    }
}

async function handleXrayUploadFile(file, overrideOptions = null) {
    if (!file) return;

    const extension = (file.name.split(".").pop() || "").toLowerCase();
    const looksLikeImage = file.type.startsWith("image/") || ["tif", "tiff", "bmp"].includes(extension);
    if (!looksLikeImage) {
        toast(t("unableProcessXray"));
        return;
    }
    // Offline mode has no server to build a preview, so it only accepts formats browsers can show.
    const isTiff = file.type === "image/tiff" || ["tif", "tiff"].includes(extension);
    if (!window.AERODENT_ONLINE && isTiff) {
        toast(t("xrayTiffOnlineOnly"));
        return;
    }

    if (file.size > XRAY_MAX_BYTES) {
        toast(t("xrayTooLarge").replace("{mb}", String(Math.round(XRAY_MAX_BYTES / 1024 / 1024))));
        return;
    }

    const patient = selectedXrayPatient();
    if (!patient) {
        toast(t("selectPatientFirst"));
        return;
    }

    if (!canModifyXrays()) return;

    const xrayType = overrideOptions?.type || $("#xrayType")?.value || "other";
    const toothNumber = overrideOptions && "toothNumber" in overrideOptions
        ? overrideOptions.toothNumber
        : (Number($("#xrayToothNumber")?.value) || null);
    const notes = overrideOptions && "notes" in overrideOptions
        ? (overrideOptions.notes || "")
        : ($("#xrayNotes")?.value.trim() || "");

    if (window.AERODENT_ONLINE) {
        if (state.xraySaving) return;
        state.xraySaving = true;
        try {
            const formData = new FormData();
            formData.append("file", file);
            formData.append("type", xrayType);
            if (toothNumber) formData.append("tooth_tag", String(toothNumber));
            if (notes) formData.append("notes", notes);
            formData.append("date", today());
            formData.append("time", new Date().toTimeString().slice(0, 5));

            const created = await window.AERODENT_API.post(`/api/patients/${patient.id}/x-rays`, formData);
            const createdId = created?.data?.id || null;
            if (xrayType === "before" && createdId) state.beforeAfterBeforeId = createdId;
            if (xrayType === "after" && createdId) state.beforeAfterAfterId = createdId;
            await loadOnlineXrays();
            toast(t("xrayUploaded") || "Image uploaded successfully.");
        } catch (error) {
            toast(error.message || t("errorOccurred"));
        } finally {
            state.xraySaving = false;
        }
        return;
    }

    try {
        // Stored exactly as selected: no resizing or re-encoding (images must stay lossless).
        const base64Data = await blobToBase64(file);
        const createdId = await dbPut("xrays", {
            patientId: patient.id,
            filename: file.name,
            base64Data,
            date: today(),
            time: new Date().toTimeString().slice(0, 5),
            type: xrayType,
            toothTag: toothNumber,
            notes,
        });
        if (xrayType === "before" && createdId) state.beforeAfterBeforeId = createdId;
        if (xrayType === "after" && createdId) state.beforeAfterAfterId = createdId;
        await refresh();
        toast(t("xrayUploaded"));
    } catch (error) {
        console.error("Image upload failed:", error);
        toast(t("unableProcessXray"));
    }
}

async function deleteXrayRecord(xrayId) {
    if (!canModifyXrays()) return;
    if (!confirm(t("deleteXray") + "?")) return;

    if (window.AERODENT_ONLINE) {
        if (state.xraySaving) return;
        state.xraySaving = true;
        try {
            await window.AERODENT_API.delete(`/api/x-rays/${xrayId}`);
            state.xrays = state.xrays.filter((item) => item.id !== xrayId);
            if (state.selectedPatient?.id && typeof loadOnlinePatientTimeline === "function") {
                await loadOnlinePatientTimeline(state.selectedPatient.id);
            }
            render();
            toast(t("savedOnline"));
        } catch (error) {
            toast(error.message || t("errorOccurred"));
        } finally {
            state.xraySaving = false;
        }
        return;
    }

    try {
        const xray = await dbGet("xrays", xrayId);
        if (!xray) return;
        await dbDelete("xrays", xrayId);
        await refresh();
        showUndo(t("deleteXray"), async () => {
            await dbPut("xrays", xray);
            await refresh();
        });
    } catch (error) {
        console.error("X-ray deletion failed:", error);
        toast(t("unableDeleteXray") || "Unable to delete X-ray.");
    }
}

function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error(t("xrayReadFailed")));
        reader.readAsDataURL(blob);
    });
}
