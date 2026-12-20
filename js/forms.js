const API_BASE_URL = "/api";
const METRIKA_COUNTER_ID = 107214723;
const METRICS_CURRENCY = "RUB";

const SERVICE_NAMES = {
    polishing: "Полировка кузова",
    chemdry: "Химчистка салона",
    ceramic: "Керамика и защита",
    painting: "Покраска и локальный ремонт",
    restoration: "Реставрация кожи и салона",
    washing: "Перешив руля",
    ceiling: "Перетяжка потолка",
    glass: "Полировка фар и стёкол",
    other: "Консультация / другая услуга",
};

const FALLBACK_SLOTS = [
    "10:00", "11:00", "12:00", "13:00", "14:00",
    "15:00", "16:00", "17:00", "18:00", "19:00",
];

function getDataLayer() {
    window.dataLayer = window.dataLayer || [];
    return window.dataLayer;
}

function getAbContext() {
    if (window.LUX_AB && window.LUX_AB.variant) {
        return {
            ab_test: window.LUX_AB.experiment || "lux_redesign_v1",
            ab_variant: window.LUX_AB.variant,
        };
    }
    return {
        ab_test: "lux_redesign_v1",
        ab_variant: window.location.pathname.startsWith("/v-old") ? "old" : "new",
    };
}

function getPageType() {
    return window.location.pathname.includes("/appointment") ? "appointment" : "main";
}

function trackGoal(goal, params = {}) {
    const ab = getAbContext();
    const enriched = { ...ab, ...params };
    getDataLayer().push({
        event: goal,
        metrika: { goal, page: getPageType(), ...enriched },
    });

    if (typeof window.ym === "function") {
        window.ym(METRIKA_COUNTER_ID, "reachGoal", goal, enriched);
    }
}

function trackAbLead(leadType, params = {}) {
    const ab = getAbContext();
    trackGoal(`ab_${ab.ab_variant}_lead`, { lead_type: leadType, ...params });
}

function trackFormSubmission(formType, payload = {}) {
    const product = {
        id: payload.service ? `lead_${formType}_${payload.service}` : `lead_${formType}`,
        name: payload.service
            ? `Заявка: ${SERVICE_NAMES[payload.service] || payload.service}`
            : "Заявка на расчёт / обратный звонок",
        category: "Lead Form",
        brand: "LuxAutoSpa",
        quantity: 1,
    };

    const variant = [payload.date, payload.time].filter(Boolean).join(" ");
    if (variant) {
        product.variant = variant;
    }

    getDataLayer().push({
        ecommerce: {
            currencyCode: METRICS_CURRENCY,
            add: { products: [product] },
        },
    });
}

async function sendJson(url, data) {
    const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
        throw new Error(payload.detail || "Не удалось отправить заявку. Позвоните нам или напишите в Telegram.");
    }

    return payload;
}

function formatRussianPhone(rawValue) {
    const trimmed = (rawValue || "").trim();
    let digits = trimmed.replace(/\D/g, "");
    if (!digits) return "";

    if ((trimmed.startsWith("+") && !digits.startsWith("7")) || (digits.length > 10 && !digits.startsWith("7") && !digits.startsWith("8"))) {
        return "+" + digits.slice(0, 15);
    }

    if (digits.startsWith("8")) {
        digits = "7" + digits.slice(1);
    } else if (!digits.startsWith("7")) {
        digits = "7" + digits;
    }

    digits = digits.slice(0, 11);
    const num = digits.slice(1);

    let result = "+7";
    if (num.length > 0) result += " (" + num.slice(0, 3);
    if (num.length > 3) result += ") " + num.slice(3, 6);
    if (num.length > 6) result += "-" + num.slice(6, 8);
    if (num.length > 8) result += "-" + num.slice(8, 10);

    return result;
}

function isValidRussianPhone(value) {
    const trimmed = (value || "").trim();
    const digits = trimmed.replace(/\D/g, "");
    if (trimmed.startsWith("+") && !digits.startsWith("7")) {
        return digits.length >= 10 && digits.length <= 15;
    }
    return digits.length === 11 && (digits.startsWith("7") || digits.startsWith("8"));
}

function attachPhoneMask(input) {
    if (!input || input.dataset.maskAttached === "true") return;
    input.dataset.maskAttached = "true";

    input.addEventListener("input", () => {
        const prev = input.value;
        if (!prev.replace(/\D/g, "")) {
            input.value = "";
            return;
        }
        input.value = formatRussianPhone(prev);
    });
}

function setButtonLoading(button, isLoading, defaultHtml) {
    if (!button) return;
    if (!button.dataset.defaultHtml) {
        button.dataset.defaultHtml = defaultHtml || button.innerHTML;
    }
    button.disabled = isLoading;
    button.classList.toggle("is-loading", isLoading);
    button.innerHTML = isLoading
        ? '<i class="fas fa-spinner fa-spin"></i><span>Отправка...</span>'
        : button.dataset.defaultHtml;
}

function showFormStatus(el, type, html) {
    if (!el) return;
    el.className = `form-status is-visible is-${type}`;
    el.innerHTML = html;
}

function hideFormStatus(el) {
    if (!el) return;
    el.className = "form-status";
    el.innerHTML = "";
}

function getTrackingSource(element) {
    if (!element) return "unknown";
    if (element.dataset.trackSource) return element.dataset.trackSource;
    if (element.closest(".site-header")) return "header";
    if (element.closest(".hero")) return "hero";
    if (element.closest("#services")) return "services";
    if (element.closest("#works")) return "works";
    if (element.closest("#quick-form")) return "quick_form";
    if (element.closest("#reviews")) return "reviews";
    if (element.closest("#contacts")) return "contacts";
    if (element.closest(".mobile-bar")) return "mobile_bar";
    if (element.closest(".floating-cta")) return "floating_cta";
    if (element.closest(".site-footer")) return "footer";
    return "page";
}

function initGlobalClickTracking() {
    document.addEventListener("click", (event) => {
        const link = event.target.closest("a");
        if (!link) return;

        const href = link.getAttribute("href") || "";
        const source = getTrackingSource(link);

        if (href.startsWith("tel:")) {
            trackGoal("contact_phone_click", { source, page: getPageType() });
        } else if (href.includes("wa.me")) {
            trackGoal("contact_whatsapp_click", { source, page: getPageType() });
        } else if (href.includes("t.me")) {
            trackGoal("contact_telegram_click", { source, page: getPageType() });
        } else if (href.includes("yandex.ru/maps")) {
            trackGoal("contact_map_click", { source, page: getPageType() });
        }
    });
}

function initQuickCallbackForm(formId) {
    const form = document.getElementById(formId);
    if (!form) return;

    const nameInput = form.querySelector("[name='name']");
    const phoneInput = form.querySelector("[name='phone']");
    const serviceInput = form.querySelector("[name='service']");
    const carInput = form.querySelector("[name='car']");
    const button = form.querySelector("button[type='submit']");
    const statusEl = form.querySelector(".form-status");

    attachPhoneMask(phoneInput);

    let started = false;
    form.addEventListener("focusin", () => {
        if (started) return;
        started = true;
        trackGoal("callback_form_start", { page: getPageType(), form_id: formId });
    });

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        hideFormStatus(statusEl);

        const rawName = (nameInput?.value || "").trim();
        const phone = (phoneInput?.value || "").trim();
        const serviceKey = (serviceInput?.value || "").trim();
        const car = (carInput?.value || "").trim();

        if (!isValidRussianPhone(phone)) {
            showFormStatus(statusEl, "error", "Укажите корректный номер телефона в формате +7 (999) 123-45-67.");
            phoneInput?.focus();
            return;
        }

        const serviceLabel = SERVICE_NAMES[serviceKey] || serviceKey;
        const metaParts = [serviceLabel, car].filter(Boolean);
        const finalName = rawName
            ? (metaParts.length ? `${rawName} (${metaParts.join(", ")})` : rawName)
            : (metaParts.length ? `Клиент (${metaParts.join(", ")})` : "Клиент с сайта");

        try {
            setButtonLoading(button, true);
            await sendJson(`${API_BASE_URL}/callbacks`, { name: finalName, phone });
            trackGoal("callback_form_submit", {
                page: getPageType(),
                form_id: formId,
                service: serviceKey || "unspecified",
            });
            trackAbLead("callback", { service: serviceKey || "unspecified" });
            trackFormSubmission("callback", { service: serviceKey });
            form.reset();
            showFormStatus(
                statusEl,
                "success",
                '<i class="fas fa-check-circle"></i><span>Заявка отправлена! Мастер перезвонит в течение 5–10 минут в рабочее время (10:00–20:00).</span>'
            );
        } catch (error) {
            trackGoal("callback_form_error", { page: getPageType(), form_id: formId });
            showFormStatus(
                statusEl,
                "error",
                `${error.message} Также можно написать в <a href="https://t.me/luxautospa" target="_blank" rel="noopener noreferrer">Telegram</a> или позвонить <a href="tel:+79636941515">+7 (963) 694-15-15</a>.`
            );
        } finally {
            setButtonLoading(button, false);
        }
    });
}

async function loadAvailableSlots(dateInput, timeSelect) {
    if (!timeSelect) return;
    const dateValue = dateInput?.value;

    if (!dateValue) {
        timeSelect.innerHTML = '<option value="" selected disabled>Сначала выберите дату</option>';
        return;
    }

    timeSelect.innerHTML = '<option value="" selected disabled>Загрузка слотов...</option>';

    try {
        const response = await fetch(`${API_BASE_URL}/appointments/available-slots?date=${encodeURIComponent(dateValue)}`);
        if (!response.ok) throw new Error("slots_error");
        const payload = await response.json();
        const slots = Array.isArray(payload.available_slots) ? payload.available_slots : FALLBACK_SLOTS;

        if (!slots.length) {
            timeSelect.innerHTML = '<option value="" selected disabled>На эту дату всё занято — выберите другую</option>';
            return;
        }

        const options = slots.map((slot) => `<option value="${slot}">${slot}</option>`).join("");
        timeSelect.innerHTML = `<option value="" selected disabled>Выберите удобное время</option>${options}`;
    } catch (_) {
        const options = FALLBACK_SLOTS.map((slot) => `<option value="${slot}">${slot}</option>`).join("");
        timeSelect.innerHTML = `<option value="" selected disabled>Выберите удобное время</option>${options}`;
    }
}

function initAppointmentPageForm() {
    const form = document.getElementById("appointmentForm");
    if (!form) return;

    const params = new URLSearchParams(window.location.search);
    const nameInput = form.querySelector("#name");
    const phoneInput = form.querySelector("#phone");
    const carInput = form.querySelector("#car");
    const serviceSelect = form.querySelector("#service");
    const dateInput = form.querySelector("#date");
    const timeSelect = form.querySelector("#time");
    const commentInput = form.querySelector("#comment");
    const submitBtn = document.getElementById("submitBtn");
    const statusEl = form.querySelector(".form-status");
    const modeButtons = document.querySelectorAll("[data-booking-mode]");
    const scheduleFields = form.querySelectorAll("[data-schedule-field]");

    attachPhoneMask(phoneInput);

    if (dateInput) {
        const today = new Date().toISOString().split("T")[0];
        dateInput.min = today;
        dateInput.addEventListener("change", () => {
            if (dateInput.value) {
                trackGoal("appointment_date_select", { selected_date: dateInput.value });
            }
            loadAvailableSlots(dateInput, timeSelect);
        });
    }

    if (nameInput && params.get("name")) nameInput.value = params.get("name");
    if (phoneInput && params.get("phone")) phoneInput.value = formatRussianPhone(params.get("phone"));
    if (carInput && params.get("car")) carInput.value = params.get("car");
    if (serviceSelect && params.get("service")) {
        const svc = params.get("service");
        if (serviceSelect.querySelector(`option[value="${svc}"]`)) {
            serviceSelect.value = svc;
        }
    }

    let mode = params.get("mode") === "callback" ? "callback" : "slot";

    function applyMode(nextMode) {
        mode = nextMode;
        modeButtons.forEach((btn) => {
            const active = btn.dataset.bookingMode === mode;
            btn.classList.toggle("is-active", active);
            btn.setAttribute("aria-pressed", String(active));
        });
        scheduleFields.forEach((el) => {
            el.hidden = mode !== "slot";
        });
        if (dateInput) dateInput.required = mode === "slot";
        if (timeSelect) timeSelect.required = mode === "slot";
        if (submitBtn && !submitBtn.disabled) {
            const label = mode === "slot" ? "Записаться на выбранное время" : "Узнать стоимость и перезвонить";
            submitBtn.innerHTML = `<i class="fas fa-paper-plane"></i><span>${label}</span>`;
            submitBtn.dataset.defaultHtml = submitBtn.innerHTML;
        }
    }

    modeButtons.forEach((btn) => {
        btn.addEventListener("click", () => applyMode(btn.dataset.bookingMode));
    });
    applyMode(mode);

    let started = false;
    form.addEventListener("focusin", () => {
        if (started) return;
        started = true;
        trackGoal("appointment_form_start", { page: "appointment", mode });
    });

    serviceSelect?.addEventListener("change", () => {
        if (!serviceSelect.value) return;
        trackGoal("appointment_service_select", {
            service: serviceSelect.value,
            service_name: SERVICE_NAMES[serviceSelect.value] || serviceSelect.value,
        });
    });

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        hideFormStatus(statusEl);

        const name = (nameInput?.value || "").trim();
        const phone = (phoneInput?.value || "").trim();
        const car = (carInput?.value || "").trim();
        const service = (serviceSelect?.value || "").trim();
        const date = (dateInput?.value || "").trim();
        const time = (timeSelect?.value || "").trim();
        const comment = (commentInput?.value || "").trim();

        if (!isValidRussianPhone(phone)) {
            showFormStatus(statusEl, "error", "Укажите корректный номер телефона в формате +7 (999) 123-45-67.");
            phoneInput?.focus();
            return;
        }

        if (mode === "slot" && (!date || !time)) {
            showFormStatus(statusEl, "error", "Выберите дату и свободное время, либо переключитесь на «Быстрый расчёт без даты».");
            return;
        }

        try {
            setButtonLoading(submitBtn, true);

            if (mode === "slot") {
                const payload = {
                    name: name || "Клиент с сайта",
                    phone,
                    car: car || null,
                    service: service || "other",
                    date,
                    time,
                    comment: comment || null,
                };
                await sendJson(`${API_BASE_URL}/appointments`, payload);
                trackGoal("appointment_form_submit", {
                    page: "appointment",
                    service: payload.service,
                    selected_date: date,
                    selected_time: time,
                });
                trackAbLead("appointment", { service: payload.service });
                trackFormSubmission("appointment", payload);
                showFormStatus(
                    statusEl,
                    "success",
                    `<i class="fas fa-check-circle"></i><span>Вы записаны на <strong>${date} в ${time}</strong>! Мастер свяжется для подтверждения. <a href="https://yandex.ru/maps/?ll=37.743638%2C55.588394&rtd=0&rtext=~55.588394%2C37.743638&rtt=auto&ruri=~ymapsbm1%3A%2F%2Forg%3Foid%3D214010422076&start_navigation=true&z=14&from=mapframe" target="_blank" rel="noopener noreferrer">Открыть маршрут</a></span>`
                );
            } else {
                const serviceLabel = SERVICE_NAMES[service] || service;
                const extra = [serviceLabel, car, comment].filter(Boolean).join(", ");
                const finalName = name
                    ? (extra ? `${name} (${extra})` : name)
                    : (extra ? `Клиент (${extra})` : "Клиент с сайта");
                await sendJson(`${API_BASE_URL}/callbacks`, { name: finalName, phone });
                trackGoal("callback_form_submit", {
                    page: "appointment",
                    service: service || "unspecified",
                });
                trackAbLead("callback", { service: service || "unspecified" });
                trackFormSubmission("callback", { service });
                showFormStatus(
                    statusEl,
                    "success",
                    '<i class="fas fa-check-circle"></i><span>Заявка отправлена! Перезвоним в течение 5–10 минут и назовём точную стоимость.</span>'
                );
            }

            form.reset();
            if (timeSelect) {
                timeSelect.innerHTML = '<option value="" selected disabled>Сначала выберите дату</option>';
            }
        } catch (error) {
            trackGoal("appointment_form_error", { page: "appointment", mode });
            showFormStatus(
                statusEl,
                "error",
                `${error.message} Можно также написать в <a href="https://t.me/luxautospa" target="_blank" rel="noopener noreferrer">Telegram</a> или позвонить <a href="tel:+79636941515">+7 (963) 694-15-15</a>.`
            );
            if (mode === "slot" && dateInput?.value) {
                await loadAvailableSlots(dateInput, timeSelect);
            }
        } finally {
            setButtonLoading(submitBtn, false);
        }
    });
}

document.addEventListener("DOMContentLoaded", () => {
    initGlobalClickTracking();
    initQuickCallbackForm("quickLeadForm");
    initQuickCallbackForm("callbackForm");
    initAppointmentPageForm();
});
