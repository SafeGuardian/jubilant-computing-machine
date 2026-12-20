(function () {
    var EXPERIMENT_ID = "lux_redesign_v1";
    var STORAGE_KEY = "lux_ab_v1";
    var METRIKA_ID = 107214723;
    var COOKIE_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

    function isBot() {
        return /bot|crawl|spider|slurp|yandex|googlebot|bingbot|lighthouse|headless/i.test(navigator.userAgent || "");
    }

    function readCookie(name) {
        var match = document.cookie.match(new RegExp("(?:^|; )" + name + "=([^;]*)"));
        return match ? decodeURIComponent(match[1]) : null;
    }

    function saveVariant(v) {
        try { localStorage.setItem(STORAGE_KEY, v); } catch (_) {}
        try {
            document.cookie = STORAGE_KEY + "=" + encodeURIComponent(v) + "; path=/; max-age=" + COOKIE_MAX_AGE + "; SameSite=Lax";
        } catch (_) {}
    }

    function clearVariant() {
        try { localStorage.removeItem(STORAGE_KEY); } catch (_) {}
        try {
            document.cookie = STORAGE_KEY + "=; path=/; max-age=0; SameSite=Lax";
        } catch (_) {}
    }

    function getStoredVariant() {
        var v = null;
        try { v = localStorage.getItem(STORAGE_KEY); } catch (_) {}
        if (v !== "old" && v !== "new") {
            v = readCookie(STORAGE_KEY);
        }
        return (v === "old" || v === "new") ? v : null;
    }

    var params = new URLSearchParams(window.location.search);
    var forced = params.get("ab");
    var variant = null;

    if (forced === "reset") {
        clearVariant();
    } else if (forced === "old" || forced === "new") {
        variant = forced;
        saveVariant(variant);
    }

    if (!variant) {
        if (isBot()) {
            variant = window.location.pathname.indexOf("/v-old") === 0 ? "old" : "new";
        } else {
            variant = getStoredVariant();
            if (!variant) {
                variant = Math.random() < 0.5 ? "old" : "new";
                saveVariant(variant);
            }
        }
    }

    window.LUX_AB = {
        experiment: EXPERIMENT_ID,
        variant: variant
    };

    // Redirect to matching cohort page while preserving query params & hash
    if (!isBot()) {
        var path = window.location.pathname;
        var suffix = window.location.search + window.location.hash;

        var isNewHome = path === "/" || path === "/index.html";
        var isOldHome = path === "/v-old" || path === "/v-old/" || path === "/v-old/index.html";
        var isNewAppt = path === "/appointment" || path === "/appointment/" || path === "/appointment/index.html";
        var isOldAppt = path === "/v-old/appointment" || path === "/v-old/appointment/" || path === "/v-old/appointment/index.html";

        var newOnlyHashes = { "#works": true, "#reviews": true, "#faq": true, "#quick-form": true };
        var currentHash = (window.location.hash || "").toLowerCase();

        if (variant === "old" && isNewHome) {
            if (newOnlyHashes[currentHash]) {
                variant = "new";
                saveVariant("new");
                window.LUX_AB.variant = "new";
            } else {
                window.location.replace("/v-old/" + suffix);
                return;
            }
        }
        if (variant === "old" && isNewAppt) {
            window.location.replace("/v-old/appointment/" + suffix);
            return;
        }
        if (variant === "new" && isOldHome) {
            window.location.replace("/" + suffix);
            return;
        }
        if (variant === "new" && isOldAppt) {
            window.location.replace("/appointment/" + suffix);
            return;
        }
    }

    // Send A/B cohort to Yandex.Metrika visit & user params once ym is ready
    function sendMetrikaCohort(attempt) {
        if (typeof window.ym === "function") {
            var payload = { ab_test: EXPERIMENT_ID, ab_variant: variant };
            try {
                window.ym(METRIKA_ID, "params", payload);
                window.ym(METRIKA_ID, "userParams", payload);
                window.ym(METRIKA_ID, "reachGoal", "ab_view_" + variant, payload);
            } catch (_) {}
            return;
        }
        if (attempt < 25) {
            setTimeout(function () { sendMetrikaCohort(attempt + 1); }, 250);
        }
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", function () { sendMetrikaCohort(0); });
    } else {
        sendMetrikaCohort(0);
    }
})();
