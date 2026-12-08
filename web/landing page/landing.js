/* ============================================================================
 * AeroDent Landing Page — behaviour
 *   - Mobile nav toggle
 *   - FAQ accordion (accessible)
 *   - Language switcher (Arabic active; English prepared via i18n.js/config.js)
 *   - 14-day trial form: validation + Web3Forms submission
 * No external libraries.
 * ========================================================================== */

(function () {
  "use strict";

  var CFG = window.AERODENT_LANDING_CONFIG || {};
  var I18N = window.AeroDentI18n;

  document.addEventListener("DOMContentLoaded", function () {
    captureAttribution();
    initMetaPixel();
    setYear();
    initNav();
    initFaq();
    initLang();
    initWhatsAppWidget();
    initTrialForm();
    initAuthCta();
  });

  /* --------------------------------------------------
   * Campaign Attribution (UTM & Click IDs) + CSP-safe Meta Pixel
   * Persists ad source across navigation within the session so trial sign-ups
   * report which campaign/ad/placement generated the clinic.
   */
  var UTM_STORAGE_KEY = "aerodent_utm_attribution";
  var UTM_KEYS = [
    "utm_source",
    "utm_medium",
    "utm_campaign",
    "utm_content",
    "utm_term",
    "utm_placement",
    "fbclid",
    "ttclid",
    "gclid",
  ];

  function captureAttribution() {
    try {
      var params = new URLSearchParams(window.location.search || "");
      var found = {};
      var hasAny = false;
      UTM_KEYS.forEach(function (k) {
        var v = params.get(k);
        if (v) {
          found[k] = v.slice(0, 120);
          hasAny = true;
        }
      });
      if (hasAny) {
        if (document.referrer) found.referrer = document.referrer.slice(0, 200);
        sessionStorage.setItem(UTM_STORAGE_KEY, JSON.stringify(found));
      } else if (!sessionStorage.getItem(UTM_STORAGE_KEY) && document.referrer) {
        sessionStorage.setItem(
          UTM_STORAGE_KEY,
          JSON.stringify({ referrer: document.referrer.slice(0, 200) })
        );
      }
    } catch (e) {
      /* sessionStorage blocked — ignore */
    }
  }

  function getAttributionSummary() {
    try {
      var raw = sessionStorage.getItem(UTM_STORAGE_KEY);
      if (!raw) return "مباشر (Direct)";
      var data = JSON.parse(raw);
      var parts = [];
      UTM_KEYS.forEach(function (k) {
        if (data[k]) parts.push(k + "=" + data[k]);
      });
      if (data.referrer) parts.push("ref=" + data.referrer);
      return parts.length ? parts.join(" | ") : "مباشر (Direct)";
    } catch (e) {
      return "مباشر (Direct)";
    }
  }

  function initMetaPixel() {
    var pixelId = (CFG.metaPixelId || "").trim();
    if (!/^\d{8,20}$/.test(pixelId)) return;
    if (window.fbq) return;

    var n = (window.fbq = function () {
      if (n.callMethod) {
        n.callMethod.apply(n, arguments);
      } else {
        n.queue.push(arguments);
      }
    });
    if (!window._fbq) window._fbq = n;
    n.push = n;
    n.loaded = true;
    n.version = "2.0";
    n.queue = [];

    var s = document.createElement("script");
    s.async = true;
    s.src = "https://connect.facebook.net/en_US/fbevents.js";
    document.head.appendChild(s);

    window.fbq("init", pixelId);
    window.fbq("track", "PageView");
  }

  function trackPixelEvent(eventName, params) {
    if (typeof window.fbq === "function") {
      try {
        window.fbq("track", eventName, params || {});
      } catch (e) {
        /* adblocker / network error — never block UI */
      }
    }
  }

  function initWhatsAppWidget() {
    var rawPhone = (CFG.whatsappNumber || "").replace(/[^\d]/g, "");
    if (rawPhone.length < 7) return;

    var text = encodeURIComponent(
      CFG.whatsappDefaultMessage ||
        "السلام عليكم، أرغب بالاستفسار عن تجربة نظام AeroDent لإدارة عيادتي."
    );
    var url = "https://wa.me/" + rawPhone + "?text=" + text;

    var floatBtn = document.getElementById("whatsappFloat");
    if (floatBtn) {
      floatBtn.href = url;
      floatBtn.classList.remove("hidden");
      floatBtn.addEventListener("click", function () {
        trackPixelEvent("Contact", { content_name: "WhatsApp Floating CTA" });
      });
    }

    var footerItem = document.getElementById("footerWhatsappItem");
    var footerLink = document.getElementById("footerWhatsappLink");
    if (footerItem && footerLink) {
      footerLink.href = url;
      footerItem.classList.remove("hidden");
      footerLink.addEventListener("click", function () {
        trackPixelEvent("Contact", { content_name: "WhatsApp Footer Link" });
      });
    }
  }

  /* --------------------------------------------------
   * Auth-aware CTA: "تسجيل الدخول" (Login) by default; becomes
   * "لوحة التحكم" (Go to dashboard) when a signed-in session is detected.
   * Same-origin only — when the page is hosted standalone the request fails
   * (no API / cross-origin) and the button correctly stays "Login".
   */
  function initAuthCta() {
    var cta = document.getElementById("authCta");
    if (!cta) return;
    // session-status returns 200 with {active:true|false} whether or not signed in, so it
    // never logs a 401 in the console (unlike /api/auth/me).
    fetch("/api/auth/session-status", { credentials: "include", headers: { Accept: "application/json" } })
      .then(function (res) {
        return res.ok ? res.json() : null;
      })
      .then(function (data) {
        if (data && data.active) {
          cta.textContent = "لوحة التحكم";
          cta.setAttribute("aria-label", "الذهاب إلى لوحة التحكم");
          cta.classList.remove("btn-ghost");
          cta.classList.add("btn-primary");
          cta.href = "/login";
        }
      })
      .catch(function () {
        /* not signed in or cross-origin: keep the default "Login" button */
      });
  }

  /* -------------------------------------------------- footer year */
  function setYear() {
    var y = document.getElementById("year");
    if (y) y.textContent = String(new Date().getFullYear());
  }

  /* -------------------------------------------------- mobile nav */
  function initNav() {
    var toggle = document.getElementById("navToggle");
    var links = document.getElementById("navLinks");
    if (!toggle || !links) return;

    toggle.addEventListener("click", function () {
      var open = links.classList.toggle("open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });

    // Close the menu after choosing a link (mobile).
    links.addEventListener("click", function (e) {
      if (e.target.closest("a")) {
        links.classList.remove("open");
        toggle.setAttribute("aria-expanded", "false");
      }
    });
  }

  /* -------------------------------------------------- FAQ accordion */
  function initFaq() {
    var list = document.getElementById("faqList");
    if (!list) return;
    list.querySelectorAll(".faq-q").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var expanded = btn.getAttribute("aria-expanded") === "true";
        var panel = btn.nextElementSibling;
        btn.setAttribute("aria-expanded", expanded ? "false" : "true");
        if (expanded) {
          panel.style.maxHeight = null;
        } else {
          panel.style.maxHeight = panel.scrollHeight + "px";
        }
      });
    });
    // Recompute open panel heights on resize (text reflow).
    window.addEventListener("resize", function () {
      list.querySelectorAll('.faq-q[aria-expanded="true"]').forEach(function (btn) {
        var panel = btn.nextElementSibling;
        panel.style.maxHeight = panel.scrollHeight + "px";
      });
    });
  }

  /* -------------------------------------------------- language switch */
  function initLang() {
    var buttons = document.querySelectorAll(".lang-switch button");
    if (!buttons.length || !I18N) return;

    // Apply a stored preference on load (only if that language is available).
    var stored = I18N.getStored();
    if (stored && stored !== "ar" && I18N.isAvailable(stored)) {
      setActive(stored);
    } else {
      I18N.apply("ar");
      setActive("ar");
    }

    buttons.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var lang = btn.getAttribute("data-lang");
        if (lang === "ar") {
          I18N.apply("ar");
          I18N.setStored("ar");
          setActive("ar");
          return;
        }
        if (!I18N.isAvailable(lang)) {
          // English is prepared but not yet enabled — be honest about it.
          showToast(
            "النسخة الإنجليزية قيد الإعداد وستتوفر قريبًا · English version is coming soon"
          );
          return;
        }
        I18N.apply(lang);
        I18N.setStored(lang);
        setActive(lang);
      });
    });

    function setActive(lang) {
      buttons.forEach(function (b) {
        b.setAttribute("aria-pressed", b.getAttribute("data-lang") === lang ? "true" : "false");
      });
    }
  }

  var toastTimer = null;
  function showToast(msg) {
    var el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.classList.remove("show");
    }, 4000);
  }

  /* -------------------------------------------------- trial form */
  var MSG = {
    required: "هذا الحقل مطلوب",
    nameShort: "يرجى إدخال الاسم الكامل",
    phoneInvalid: "يرجى إدخال رقم هاتف صحيح",
    clinicShort: "يرجى إدخال اسم العيادة",
    usernameInvalid: "اسم المستخدم: 3–30 حرفًا إنجليزيًا أو رقمًا أو شرطة سفلية، يبدأ بحرف ودون مسافات",
    tooMany: "عدد الطلبات كبير. يرجى المحاولة لاحقًا.",
    locationShort: "يرجى إدخال موقع العيادة",
    generic: "تعذّر إرسال الطلب. يرجى المحاولة مرة أخرى.",
    network: "تعذّر الاتصال. تحقّق من الإنترنت وحاول مرة أخرى.",
    notConfigured:
      "نموذج الطلب غير مُهيّأ بعد. يرجى التواصل عبر husen_.rajb@outlook.com أو المحاولة لاحقًا.",
  };

  // Phone: 6–20 digits, optional leading +, spaces/()/- allowed. Mirrors backend PHONE_RE.
  var PHONE_RE = /^\+?[0-9 ()\-]{6,30}$/;
  // Mirrors backend/services/trial_accounts.py (the server lowercases it).
  var USERNAME_RE = /^[A-Za-z][A-Za-z0-9_]{2,29}$/;

  function initTrialForm() {
    var form = document.getElementById("trialForm");
    if (!form) return;

    var submitBtn = document.getElementById("trialSubmit");
    var label = submitBtn.querySelector(".btn-label");
    var formError = document.getElementById("formError");
    var successBox = document.getElementById("trialSuccess");
    var submitting = false;

    // Clear a field's error as the user corrects it.
    form.querySelectorAll("input, textarea").forEach(function (input) {
      input.addEventListener("input", function () {
        clearFieldError(input);
      });
    });

    // Focus the first form input when any #trial CTA link is clicked.
    document.querySelectorAll('a[href="#trial"]').forEach(function (link) {
      link.addEventListener("click", function () {
        setTimeout(function () {
          var firstInput = document.getElementById("fName");
          if (firstInput && !form.classList.contains("hidden")) {
            firstInput.focus({ preventScroll: true });
          }
        }, 350);
      });
    });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (submitting) return; // prevent duplicate submissions

      hide(formError);
      var errors = validate(form);
      if (Object.keys(errors).length) {
        showErrors(form, errors);
        focusFirstError(form, errors);
        return;
      }

      // Honeypot filled -> silently treat as success (do not tip off bots).
      if (form.elements.botcheck && form.elements.botcheck.value.trim()) {
        showSuccess();
        return;
      }

      createTrialAccount(form);
    });

    // Creates the trial clinic + head-doctor account and shows the generated credentials.
    function createTrialAccount(form) {
      setSubmitting(true);
      fetch("/api/trial/signup", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          name: val(form, "name"),
          clinic: val(form, "clinic"),
          username: val(form, "username"),
          phone: val(form, "phone"),
          location: val(form, "location"),
          message: val(form, "message"),
          language: document.documentElement.lang || "ar",
        }),
      })
        .then(function (res) {
          return res.json().catch(function () { return {}; }).then(function (data) {
            return { status: res.status, ok: res.ok, data: data };
          });
        })
        .then(function (r) {
          if (r.ok && r.data && r.data.data) {
            notifyOwner(form, r.data.data.email);
            showSuccess(r.data.data);
            return;
          }
          setSubmitting(false);
          if (r.status === 422 && r.data && form.elements[r.data.field]) {
            var map = {};
            map[r.data.field] = r.data.field === "username" ? MSG.usernameInvalid : (r.data.error || MSG.generic);
            showErrors(form, map);
            focusFirstError(form, map);
          } else if (r.status === 429) {
            showFormError(MSG.tooMany);
          } else {
            showFormError(MSG.generic);
          }
        })
        .catch(function () {
          setSubmitting(false);
          showFormError(MSG.network);
        });
    }

    // Best-effort email to the owner (Web3Forms). The account already exists, so failures are ignored.
    function notifyOwner(form, accountEmail) {
      if (!CFG.web3formsAccessKey || CFG.web3formsAccessKey === "WEB3FORMS_ACCESS_KEY_PLACEHOLDER") return;
      var fd = new FormData();
      fd.append("access_key", CFG.web3formsAccessKey);
      fd.append("subject", CFG.emailSubject || "AeroDent trial request");
      fd.append("from_name", "AeroDent Landing Page");
      fd.append("الاسم الكامل", val(form, "name"));
      fd.append("اسم العيادة", val(form, "clinic"));
      fd.append("رقم الهاتف", val(form, "phone"));
      fd.append("موقع العيادة", val(form, "location"));
      fd.append("رسالة", val(form, "message") || "—");
      fd.append("حساب التجربة", accountEmail);
      fd.append("المصدر الإعلاني", getAttributionSummary());
      fd.append("botcheck", "");
      fetch(CFG.web3formsEndpoint || "https://api.web3forms.com/submit", {
        method: "POST",
        headers: { Accept: "application/json" },
        body: fd,
      }).catch(function () {});
    }

    // Kept for reference/fallback: delivery-only submission through Web3Forms.
    function submitViaWeb3Forms(form) {
      setSubmitting(true);

      var lang = document.documentElement.lang || "ar";
      // Submit as multipart FormData (NOT JSON): a JSON content-type triggers a CORS
      // preflight that Web3Forms rejects, whereas FormData is a CORS "simple request"
      // (no preflight) and is Web3Forms' primary supported submission method.
      var fd = new FormData();
      fd.append("access_key", CFG.web3formsAccessKey);
      fd.append("subject", CFG.emailSubject || "AeroDent trial request");
      fd.append("from_name", "AeroDent Landing Page");
      // Fields (Arabic labels so the delivered email is readable):
      fd.append("الاسم الكامل", val(form, "name"));
      fd.append("اسم العيادة", val(form, "clinic"));
      fd.append("رقم الهاتف", val(form, "phone"));
      fd.append("موقع العيادة", val(form, "location"));
      fd.append("رسالة", val(form, "message") || "—");
      fd.append("اللغة", lang);
      fd.append("botcheck", ""); // Web3Forms native spam field, kept empty for real users

      // No explicit Content-Type header: the browser sets multipart/form-data with the
      // correct boundary, and keeps the request preflight-free.
      fetch(CFG.web3formsEndpoint || "https://api.web3forms.com/submit", {
        method: "POST",
        headers: { Accept: "application/json" },
        body: fd,
      })
        .then(function (res) {
          return res.json().then(function (data) {
            return { ok: res.ok, data: data };
          });
        })
        .then(function (r) {
          if (r.ok && r.data && r.data.success) {
            showSuccess();
          } else {
            setSubmitting(false);
            showFormError((r.data && r.data.message) ? r.data.message : MSG.generic);
          }
        })
        .catch(function () {
          setSubmitting(false);
          showFormError(MSG.network);
        });
    }

    function setSubmitting(on) {
      submitting = on;
      submitBtn.disabled = on;
      if (on) {
        label.dataset.prev = label.textContent;
        label.innerHTML = '<span class="spinner" aria-hidden="true"></span> ' + "جارٍ الإرسال…";
      } else if (label.dataset.prev) {
        label.textContent = label.dataset.prev;
      }
    }

    var copyBtn = document.getElementById("copyCredsBtn");
    if (copyBtn) {
      copyBtn.addEventListener("click", function () {
        var em = (document.getElementById("credEmail") || {}).textContent || "";
        var pw = (document.getElementById("credPassword") || {}).textContent || "";
        if (!em) return;
        var textToCopy = "AeroDent Login\nEmail: " + em + "\nPassword: " + pw;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(textToCopy).then(function () {
            showToast("تم نسخ بيانات الدخول بنجاح ✓");
          }).catch(function () {
            showToast("يرجى نسخ البيانات يدويًا من المربع أعلاه");
          });
        } else {
          showToast("يرجى نسخ البيانات يدويًا من المربع أعلاه");
        }
      });
    }

    function showSuccess(creds) {
      var credsBox = document.getElementById("trialCreds");
      if (credsBox) credsBox.classList.toggle("hidden", !creds);
      if (creds) {
        document.getElementById("credEmail").textContent = creds.email;
        document.getElementById("credPassword").textContent = creds.password;
        trackPixelEvent("Lead", { content_name: "AeroDent 14-Day Trial" });
        trackPixelEvent("StartTrial", { value: 0, currency: "USD", predicted_ltv: 120 });
      }
      if (copyBtn) copyBtn.classList.toggle("hidden", !creds);
      form.classList.add("hidden");
      successBox.classList.remove("hidden");
      successBox.focus();
      successBox.scrollIntoView({ behavior: "smooth", block: "center" });
    }

    function showFormError(msg) {
      formError.textContent = msg;
      formError.classList.remove("hidden");
      formError.focus();
    }
  }

  /* ---- validation helpers ---- */
  function validate(form) {
    var errors = {};
    var name = val(form, "name");
    var clinic = val(form, "clinic");
    var username = val(form, "username");
    var phone = val(form, "phone");
    var location = val(form, "location");

    if (!name) errors.name = MSG.required;
    else if (name.length < 2) errors.name = MSG.nameShort;

    if (!clinic) errors.clinic = MSG.required;
    else if (clinic.length < 2) errors.clinic = MSG.clinicShort;

    if (!username) errors.username = MSG.required;
    else if (!USERNAME_RE.test(username)) errors.username = MSG.usernameInvalid;

    if (!phone) errors.phone = MSG.required;
    else if (!PHONE_RE.test(phone) || digits(phone) < 6) errors.phone = MSG.phoneInvalid;

    if (!location) errors.location = MSG.required;
    else if (location.length < 2) errors.location = MSG.locationShort;

    return errors;
  }

  function showErrors(form, errors) {
    Object.keys(errors).forEach(function (field) {
      var input = form.elements[field];
      var msg = form.querySelector('[data-error-for="' + field + '"]');
      if (input) input.setAttribute("aria-invalid", "true");
      if (msg) msg.textContent = errors[field];
    });
  }

  function focusFirstError(form, errors) {
    var first = Object.keys(errors)[0];
    if (first && form.elements[first]) form.elements[first].focus();
  }

  function clearFieldError(input) {
    input.removeAttribute("aria-invalid");
    var msg = input.form && input.form.querySelector('[data-error-for="' + input.name + '"]');
    if (msg) msg.textContent = "";
  }

  function val(form, name) {
    var el = form.elements[name];
    return el ? el.value.trim() : "";
  }
  function digits(s) {
    return (s.match(/\d/g) || []).length;
  }
  function hide(el) {
    if (el) el.classList.add("hidden");
  }
})();
