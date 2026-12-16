let loading;

function loadTurnstile() {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src =
        "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      const fail = () => {
        clearTimeout(timer);
        script.remove();
        loading = undefined;
        reject(new Error("Could not load verification"));
      };
      const timer = setTimeout(fail, 12000);
      script.onerror = fail;
      script.onload = () => {
        clearTimeout(timer);
        if (window.turnstile) resolve(window.turnstile); else fail();
      };
      document.head.appendChild(script);
    });
  }
  return loading;
}

export async function verifiedFetch(path, options) {
  const api = await loadTurnstile();
  const container = document.createElement("div");
  document.body.appendChild(container);
  let widget, timer;
  try {
    const token = await new Promise((resolve, reject) => {
      const fail = () => reject(new Error("Verification failed"));
      timer = setTimeout(fail, 30000);
      widget = api.render(container, {
        sitekey: import.meta.env.VITE_TURNSTILE_SITE_KEY,
        action: path.slice(1),
        retry: "never",
        callback: resolve,
        "error-callback": fail,
        "expired-callback": fail,
      });
    });
    return fetch(path, {
      ...options,
      headers: { ...options.headers, "X-Turnstile-Token": token },
    });
  } finally {
    clearTimeout(timer);
    if (widget) api.remove(widget);
    container.remove();
  }
}
